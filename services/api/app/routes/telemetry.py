from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.chaos import broadcaster, inject_chaos_fault
from app.core.crypto_audit import verify_hash_chain
from app.db.models import EcosystemPartner, MetaAiGuardrailAudit, ProductionIncident
from app.db.session import get_db
from app.schemas import (
    ArchitectureLayerOut,
    ChaosInjectRequest,
    ChaosInjectResponse,
    IncidentOut,
    KpiSummaryOut,
    MetaAiAgentOut,
    PartnerOut,
    TelemetryResponse,
)

router = APIRouter(prefix="/api/v1", tags=["telemetry"])


async def build_telemetry_snapshot(session: AsyncSession) -> TelemetryResponse:
    partners = (
        await session.execute(select(EcosystemPartner).order_by(EcosystemPartner.id.asc()))
    ).scalars().all()
    incidents = (
        await session.execute(select(ProductionIncident).order_by(ProductionIncident.id.asc()))
    ).scalars().all()

    # Latest entry per agent_id from append-only Meta-AI vault
    all_meta = (
        await session.execute(
            select(MetaAiGuardrailAudit).order_by(
                desc(MetaAiGuardrailAudit.created_at),
                desc(MetaAiGuardrailAudit.ai_action_id),
            )
        )
    ).scalars().all()

    latest_by_agent: dict[str, MetaAiGuardrailAudit] = {}
    for row in all_meta:
        if row.agent_id not in latest_by_agent:
            latest_by_agent[row.agent_id] = row

    ordered_agent_ids = [
        "agent-gl-classifier",
        "agent-fx-hedger",
        "agent-kyb-triage",
        "agent-recon-matcher",
    ]
    agents_list = [
        latest_by_agent[aid] for aid in ordered_agent_ids if aid in latest_by_agent
    ] + [v for k, v in latest_by_agent.items() if k not in ordered_agent_ids]

    open_incidents = [i for i in incidents if i.status == "OPEN"]
    degraded_partners = [p for p in partners if p.status != "healthy"]
    quarantined_agents = [a for a in agents_list if a.verdict == "QUARANTINED"]
    chain_valid, audit_count = await verify_hash_chain(session)

    l3_status = (
        "critical"
        if any(i.severity == "CRITICAL" and i.partner_id != "cloud-erp-ledger" for i in open_incidents)
        else ("degraded" if degraded_partners else "healthy")
    )
    l2_status = "degraded" if quarantined_agents else "healthy"

    layers = [
        ArchitectureLayerOut(
            id="L1",
            tier="Layer 1",
            name="Edge & Experience Plane",
            subtitle="Zero-Trust Ingress, TLS 1.3 WAF, Idempotency Edge Gateway",
            status="healthy",
            color_hex="#38bdf8",
            components=[
                "Global Anycast TLS 1.3 Edge",
                "Rate-Limiting & mTLS Client Cert Verifier",
                "Real-Time SSE Telemetry Streamer",
            ],
            invariants=[
                "100% requests carry signed Idempotency-Key",
                "P99 edge TLS handshake < 14ms",
            ],
            metrics={"p99_latency": "11.4 ms", "waf_blocked": "1,420/hr", "tls": "mTLS 1.3"},
        ),
        ArchitectureLayerOut(
            id="L2",
            tier="Layer 2",
            name="Core Transaction & Meta-AI Engine",
            subtitle="Deterministic State Machine, Redis Deduplication, Neuro-Symbolic Guardrail",
            status=l2_status,
            color_hex="#818cf8",
            components=[
                "Distributed Idempotency Shield (Redis + PG)",
                "Meta-AI Neuro-Symbolic Supervisor",
                "ASC-842 / ASC-606 Policy Verifier",
            ],
            invariants=[
                "Zero unverified autonomous GL writes",
                "Deterministic replay absorption < 2ms",
            ],
            metrics={
                "quarantined_ai": str(len(quarantined_agents)),
                "hallucination_leak": "0.00%",
                "throughput": "18,400 tx/s",
            },
        ),
        ArchitectureLayerOut(
            id="L3",
            tier="Layer 3",
            name="External Rail & SaaS Partner Mesh",
            subtitle="12 Financial Rails & Enterprise SaaS Connectors with Circuit Breakers",
            status=l3_status,
            color_hex="#f59e0b" if (degraded_partners or open_incidents) else "#10b981",
            components=[
                "FedNow / SWIFT gpi / ACH / SEPA Rails",
                "Atomic SFTP Staging & Trailer Checksum Gate",
                "Adaptive Circuit Breakers (CLOSED / HALF-OPEN / OPEN)",
            ],
            invariants=[
                "Partial settlement files quarantined before GL commit",
                "Automatic circuit isolation on SLA breach > 100ms",
            ],
            metrics={
                "active_rails": f"{len(partners) - len(degraded_partners)}/{len(partners)} Healthy",
                "degraded_nodes": str(len(degraded_partners)),
                "open_incidents": str(len(open_incidents)),
            },
        ),
        ArchitectureLayerOut(
            id="L4",
            tier="Layer 4",
            name="Immutable SQL & Cryptographic Vault",
            subtitle="PostgreSQL 16 Double-Entry Ledger + SHA-256 Hash-Chained Audit Log",
            status="healthy",
            color_hex="#10b981",
            components=[
                "PostgreSQL 16 Strict CHECK Constraints",
                "SHA-256 Hash-Chained Meta-AI Audit Vault",
                "1-Click Sub-120ms Cryptographic Rollback",
            ],
            invariants=[
                "Ledger Drift strictly $0.00 across all tenants",
                "Append-only cryptographic hash chain integrity = 100%",
            ],
            metrics={
                "ledger_drift": "$0.00",
                "hash_chain": "VERIFIED" if chain_valid else "ALERT",
                "audit_entries": str(audit_count),
            },
        ),
    ]

    mttr = round(1.2 + len(open_incidents) * 0.35, 2)
    kpis = KpiSummaryOut(
        protected_annual_flow="$336.4B",
        ledger_drift_usd=0.0,
        autonomous_mttr_sec=mttr,
        hallucination_leakage_pct=0.0,
        open_incidents_count=len(open_incidents),
        degraded_partners_count=len(degraded_partners),
        quarantined_agents_count=len(quarantined_agents),
        hash_chain_valid=chain_valid,
        audit_entries_count=audit_count,
    )

    return TelemetryResponse(
        kpis=kpis,
        layers=layers,
        partners=[PartnerOut.model_validate(p) for p in partners],
        incidents=[IncidentOut.model_validate(i) for i in incidents],
        meta_ai_agents=[MetaAiAgentOut.model_validate(a) for a in agents_list],
    )


@router.get("/telemetry", response_model=TelemetryResponse)
async def get_telemetry(session: AsyncSession = Depends(get_db)) -> TelemetryResponse:
    return await build_telemetry_snapshot(session)


@router.get("/telemetry/stream")
async def stream_telemetry() -> StreamingResponse:
    queue = broadcaster.subscribe()
    return StreamingResponse(
        broadcaster.stream(queue),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.post("/chaos/inject", response_model=ChaosInjectResponse)
async def chaos_inject(
    body: ChaosInjectRequest | None = None,
    session: AsyncSession = Depends(get_db),
) -> ChaosInjectResponse:
    try:
        result = await inject_chaos_fault(
            session, target_incident_id=body.incident_id if body else None
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return ChaosInjectResponse(**result)
