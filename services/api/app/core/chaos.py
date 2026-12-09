import asyncio
import json
from collections.abc import AsyncIterator
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.crypto_audit import append_audit_entry
from app.db.models import (
    EcosystemPartner,
    ProductionIncident,
    StagingSettlementBatch,
    utcnow,
)


class TelemetryBroadcaster:
    """In-memory async pub/sub fan-out for real-time Server-Sent Events (SSE)."""

    def __init__(self) -> None:
        self._subscribers: set[asyncio.Queue[dict[str, Any]]] = set()

    def subscribe(self) -> asyncio.Queue[dict[str, Any]]:
        queue: asyncio.Queue[dict[str, Any]] = asyncio.Queue(maxsize=128)
        self._subscribers.add(queue)
        return queue

    def unsubscribe(self, queue: asyncio.Queue[dict[str, Any]]) -> None:
        self._subscribers.discard(queue)

    async def publish(self, event_type: str, data: dict[str, Any]) -> None:
        payload = {
            "type": event_type,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "data": data,
        }
        stale: list[asyncio.Queue[dict[str, Any]]] = []
        for queue in list(self._subscribers):
            try:
                queue.put_nowait(payload)
            except asyncio.QueueFull:
                stale.append(queue)
        for q in stale:
            self._subscribers.discard(q)

    async def stream(self, queue: asyncio.Queue[dict[str, Any]]) -> AsyncIterator[str]:
        try:
            yield f"event: CONNECTED\ndata: {json.dumps({'type': 'CONNECTED', 'timestamp': datetime.now(timezone.utc).isoformat()})}\n\n"
            while True:
                try:
                    event = await asyncio.wait_for(queue.get(), timeout=12.0)
                except asyncio.TimeoutError:
                    event = {
                        "type": "HEARTBEAT",
                        "timestamp": datetime.now(timezone.utc).isoformat(),
                        "data": {"status": "alive", "subscribers": len(self._subscribers)},
                    }
                yield f"event: {event['type']}\ndata: {json.dumps(event)}\n\n"
        finally:
            self.unsubscribe(queue)


broadcaster = TelemetryBroadcaster()


async def inject_chaos_fault(
    session: AsyncSession, target_incident_id: str | None = None
) -> dict[str, Any]:
    """
    Inject or re-open a high-stakes multi-layer fault so operators can observe
    live Layer-3 Amber/Crimson alerting, circuit-breaker HALF-OPEN transitions,
    and deterministic remediation/rollback.
    """
    candidates_order = (
        [target_incident_id]
        if target_incident_id
        else ["INC-9041", "INC-9042", "INC-9044", "INC-9043"]
    )

    chosen: ProductionIncident | None = None
    for inc_id in candidates_order:
        row = (
            await session.execute(
                select(ProductionIncident).where(ProductionIncident.id == inc_id)
            )
        ).scalar_one_or_none()
        if row is not None and row.status == "RESOLVED":
            chosen = row
            break

    # If all are already OPEN, escalate INC-9041 or the first existing incident cleanly
    if chosen is None:
        chosen = (
            await session.execute(
                select(ProductionIncident).where(
                    ProductionIncident.id == (target_incident_id or "INC-9041")
                )
            )
        ).scalar_one_or_none()

    if chosen is None:
        raise ValueError("No incident template available for chaos injection.")

    chosen.status = "OPEN"
    chosen.resolved_at = None

    partner_id = chosen.partner_id or "swift-gpi"
    partner = (
        await session.execute(
            select(EcosystemPartner).where(EcosystemPartner.id == partner_id)
        )
    ).scalar_one_or_none()
    if partner is not None:
        partner.status = "degraded"
        partner.circuit_state = "HALF-OPEN"
        partner.latency_ms = max(partner.latency_ms, 185)
        partner.active_alert = f"Chaos Fault Active ({chosen.id}): {chosen.title}"
        partner.updated_at = utcnow()

    if chosen.id == "INC-9041":
        batch = (
            await session.execute(
                select(StagingSettlementBatch).where(
                    StagingSettlementBatch.batch_id == "BATCH-SW-9921"
                )
            )
        ).scalar_one_or_none()
        if batch is not None:
            batch.checksum_status = "MISMATCH"
            batch.ingested_rows = 14200

    if chosen.id == "INC-9044":
        await append_audit_entry(
            session,
            agent_id="agent-gl-classifier",
            agent_name="Autonomous GL Coding Agent",
            tenant_name="Nordic Logistics Holdings",
            proposed_payload={
                "invoice_id": "INV-88412",
                "proposed_account": "6100-OpEx",
                "safe_account": "1800-CapEx",
                "amount_usd": 892400.00,
                "policy_violation": "ASC-842 Capital Lease threshold exceeded (> $50,000)",
            },
            invariant_check_sql=(
                "SELECT account_code, lease_term_months, amount_usd "
                "FROM staging_gl_postings WHERE amount_usd > 50000 AND account_code = '6100-OpEx'"
            ),
            confidence_score=Decimal("0.612"),
            verdict="QUARANTINED",
        )

    await session.commit()

    event_data = {
        "incident_id": chosen.id,
        "severity": chosen.severity,
        "title": chosen.title,
        "partner_id": partner_id,
        "circuit_state": partner.circuit_state if partner else "HALF-OPEN",
    }
    await broadcaster.publish("FAULT_INJECTED", event_data)
    return event_data
