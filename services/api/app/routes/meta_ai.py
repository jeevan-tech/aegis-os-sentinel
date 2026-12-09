import time
from decimal import Decimal

from fastapi import APIRouter, Depends, Header, HTTPException
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.chaos import broadcaster
from app.core.crypto_audit import append_audit_entry
from app.core.idempotency import idempotency_guard
from app.db.models import EcosystemPartner, MetaAiGuardrailAudit, ProductionIncident, utcnow
from app.db.session import get_db
from app.schemas import MetaAiAgentOut, RollbackResponse

router = APIRouter(prefix="/api/v1/meta-ai", tags=["meta-ai"])


@router.get("/agents", response_model=list[MetaAiAgentOut])
async def list_meta_ai_agents(session: AsyncSession = Depends(get_db)) -> list[MetaAiAgentOut]:
    rows = (
        await session.execute(
            select(MetaAiGuardrailAudit).order_by(
                desc(MetaAiGuardrailAudit.created_at),
                desc(MetaAiGuardrailAudit.ai_action_id),
            )
        )
    ).scalars().all()
    latest: dict[str, MetaAiGuardrailAudit] = {}
    for r in rows:
        if r.agent_id not in latest:
            latest[r.agent_id] = r
    return [MetaAiAgentOut.model_validate(v) for v in latest.values()]


@router.post("/rollback/{agent_id}", response_model=RollbackResponse)
async def rollback_meta_ai_agent(
    agent_id: str,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    session: AsyncSession = Depends(get_db),
) -> RollbackResponse:
    if not idempotency_key:
        raise HTTPException(
            status_code=400,
            detail="Missing required Idempotency-Key header for cryptographic rollback.",
        )

    namespace = f"rollback:{agent_id}"
    cached = await idempotency_guard.get_cached_response(namespace, idempotency_key)
    if cached is not None:
        return RollbackResponse(**{**cached, "idempotent_replay": True})

    start = time.perf_counter()
    latest_entry = (
        await session.execute(
            select(MetaAiGuardrailAudit)
            .where(MetaAiGuardrailAudit.agent_id == agent_id)
            .order_by(
                desc(MetaAiGuardrailAudit.created_at),
                desc(MetaAiGuardrailAudit.ai_action_id),
            )
            .limit(1)
        )
    ).scalar_one_or_none()

    if latest_entry is None:
        raise HTTPException(status_code=404, detail=f"Meta-AI agent '{agent_id}' not found")

    if latest_entry.verdict == "ROLLED_BACK":
        elapsed_ms = round((time.perf_counter() - start) * 1000, 2)
        return RollbackResponse(
            agent_id=agent_id,
            verdict="ROLLED_BACK",
            rollback_latency_ms=elapsed_ms,
            audit_entry_hash=latest_entry.entry_hash,
            prev_state_hash=latest_entry.prev_state_hash,
            resolved_incident_id=None,
            idempotent_replay=False,
            message=f"Agent {agent_id} state is already cryptographically rolled back.",
        )

    orig_payload = dict(latest_entry.proposed_payload)
    safe_account = orig_payload.get("safe_account", "1800-CapEx")
    proposed_account = orig_payload.get("proposed_account", "6100-OpEx")

    rollback_payload = {
        **orig_payload,
        "rollback_from_action_id": str(latest_entry.ai_action_id),
        "remediated_from": proposed_account,
        "remediated_to": safe_account,
        "compensation_status": "CRYPTOGRAPHICALLY_SEALED",
        "idempotency_key": idempotency_key,
    }

    now = utcnow()
    new_entry = await append_audit_entry(
        session,
        agent_id=latest_entry.agent_id,
        agent_name=latest_entry.agent_name,
        tenant_name=latest_entry.tenant_name,
        proposed_payload=rollback_payload,
        invariant_check_sql=latest_entry.invariant_check_sql,
        confidence_score=Decimal("1.000"),
        verdict="ROLLED_BACK",
        rollback_executed_at=now,
    )

    # Resolve linked incident if applicable
    incident_map = {
        "agent-gl-classifier": "INC-9044",
        "agent-kyb-triage": "INC-9043",
    }
    resolved_incident_id: str | None = None
    linked_inc_id = incident_map.get(agent_id)
    if linked_inc_id:
        inc = (
            await session.execute(
                select(ProductionIncident).where(ProductionIncident.id == linked_inc_id)
            )
        ).scalar_one_or_none()
        if inc is not None and inc.status != "RESOLVED":
            inc.status = "RESOLVED"
            inc.resolved_at = now
            resolved_incident_id = inc.id
            if inc.partner_id:
                partner = (
                    await session.execute(
                        select(EcosystemPartner).where(EcosystemPartner.id == inc.partner_id)
                    )
                ).scalar_one_or_none()
                if partner is not None:
                    partner.status = "healthy"
                    partner.circuit_state = "CLOSED"
                    partner.active_alert = None
                    partner.updated_at = now

    await session.commit()
    elapsed_ms = round((time.perf_counter() - start) * 1000, 2)

    response_payload = {
        "agent_id": agent_id,
        "verdict": "ROLLED_BACK",
        "rollback_latency_ms": elapsed_ms,
        "audit_entry_hash": new_entry.entry_hash,
        "prev_state_hash": new_entry.prev_state_hash,
        "resolved_incident_id": resolved_incident_id,
        "idempotent_replay": False,
        "message": (
            f"Cryptographic rollback sealed in {elapsed_ms}ms: remapped {proposed_account} "
            f"to {safe_account} for {latest_entry.tenant_name}."
        ),
    }
    await idempotency_guard.store_response(namespace, idempotency_key, response_payload)
    await broadcaster.publish("ROLLBACK_EXECUTED", response_payload)

    return RollbackResponse(**response_payload)
