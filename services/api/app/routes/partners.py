import hashlib
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.chaos import broadcaster
from app.db.models import EcosystemPartner, utcnow
from app.db.session import get_db
from app.schemas import PartnerOut, ProbeCheckResult, ProbeRequest, ProbeResponse

router = APIRouter(prefix="/api/v1/partners", tags=["partners"])


@router.get("", response_model=list[PartnerOut])
async def list_partners(session: AsyncSession = Depends(get_db)) -> list[PartnerOut]:
    rows = (
        await session.execute(select(EcosystemPartner).order_by(EcosystemPartner.id.asc()))
    ).scalars().all()
    return [PartnerOut.model_validate(r) for r in rows]


@router.post("/probe", response_model=ProbeResponse)
async def probe_partners(
    body: ProbeRequest,
    session: AsyncSession = Depends(get_db),
) -> ProbeResponse:
    if body.partner_id == "all":
        partners = (
            await session.execute(select(EcosystemPartner).order_by(EcosystemPartner.id.asc()))
        ).scalars().all()
    else:
        partner = (
            await session.execute(
                select(EcosystemPartner).where(EcosystemPartner.id == body.partner_id)
            )
        ).scalar_one_or_none()
        if partner is None:
            raise HTTPException(status_code=404, detail=f"Partner '{body.partner_id}' not found")
        partners = [partner]

    results: list[ProbeCheckResult] = []
    for p in partners:
        # Deterministic synthetic jitter derived from partner id + current second
        digest = hashlib.sha256(f"{p.id}:{int(datetime.now(timezone.utc).timestamp())}".encode()).digest()
        delta = (digest[0] % 7) - 3
        if p.status == "healthy":
            p.latency_ms = max(12, min(110, p.latency_ms + delta))
        else:
            p.latency_ms = max(95, min(220, p.latency_ms + delta))
        p.updated_at = utcnow()

        results.append(
            ProbeCheckResult(
                partner_id=p.id,
                name=p.name,
                latency_ms=p.latency_ms,
                mtls_verified=True,
                checksum_ok=(p.status == "healthy"),
                status=p.status,
                circuit_state=p.circuit_state,
            )
        )

    await session.commit()

    payload = {
        "partner_id": body.partner_id,
        "probed_count": len(results),
        "degraded_count": sum(1 for r in results if r.status != "healthy"),
    }
    await broadcaster.publish("PROBE_COMPLETED", payload)

    return ProbeResponse(
        probed_count=len(results),
        results=results,
        executed_at=utcnow(),
    )
