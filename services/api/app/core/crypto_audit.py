import hashlib
import json
import uuid
from decimal import Decimal
from typing import Any

from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import MetaAiGuardrailAudit, utcnow

GENESIS_HASH = "0" * 64


def compute_entry_hash(
    prev_state_hash: str,
    agent_id: str,
    tenant_name: str,
    proposed_payload: dict[str, Any],
    verdict: str,
) -> str:
    """Compute deterministic SHA-256 hash chaining prior state and current entry."""
    canonical = json.dumps(
        {
            "prev_state_hash": prev_state_hash,
            "agent_id": agent_id,
            "tenant_name": tenant_name,
            "proposed_payload": proposed_payload,
            "verdict": verdict,
        },
        sort_keys=True,
        separators=(",", ":"),
    )
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


async def get_latest_chain_hash(session: AsyncSession) -> str:
    stmt = (
        select(MetaAiGuardrailAudit.entry_hash)
        .order_by(desc(MetaAiGuardrailAudit.created_at), desc(MetaAiGuardrailAudit.ai_action_id))
        .limit(1)
    )
    result = await session.execute(stmt)
    latest = result.scalar_one_or_none()
    return latest or GENESIS_HASH


async def append_audit_entry(
    session: AsyncSession,
    *,
    agent_id: str,
    agent_name: str,
    tenant_name: str,
    proposed_payload: dict[str, Any],
    invariant_check_sql: str,
    confidence_score: Decimal,
    verdict: str,
    rollback_executed_at=None,
) -> MetaAiGuardrailAudit:
    prev_hash = await get_latest_chain_hash(session)
    entry_hash = compute_entry_hash(
        prev_hash, agent_id, tenant_name, proposed_payload, verdict
    )
    entry = MetaAiGuardrailAudit(
        ai_action_id=uuid.uuid4(),
        agent_id=agent_id,
        agent_name=agent_name,
        tenant_name=tenant_name,
        proposed_payload=proposed_payload,
        invariant_check_sql=invariant_check_sql,
        confidence_score=confidence_score,
        verdict=verdict,
        prev_state_hash=prev_hash,
        entry_hash=entry_hash,
        rollback_executed_at=rollback_executed_at,
        created_at=utcnow(),
    )
    session.add(entry)
    await session.flush()
    return entry


async def verify_hash_chain(session: AsyncSession) -> tuple[bool, int]:
    """Verify the entire Meta-AI audit vault hash chain from genesis."""
    stmt = select(MetaAiGuardrailAudit).order_by(
        MetaAiGuardrailAudit.created_at.asc(), MetaAiGuardrailAudit.ai_action_id.asc()
    )
    rows = (await session.execute(stmt)).scalars().all()
    expected_prev = GENESIS_HASH
    for row in rows:
        if row.prev_state_hash != expected_prev:
            return False, len(rows)
        recomputed = compute_entry_hash(
            row.prev_state_hash,
            row.agent_id,
            row.tenant_name,
            row.proposed_payload,
            row.verdict,
        )
        if row.entry_hash != recomputed:
            return False, len(rows)
        expected_prev = row.entry_hash
    return True, len(rows)
