from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.neuro_symbolic import run_deterministic_deflection
from app.db.session import get_db
from app.schemas import DeflectRequest, DeflectResponse

router = APIRouter(prefix="/api/v1", tags=["deflection"])


@router.post("/deflect", response_model=DeflectResponse)
async def deflect_escalation(
    body: DeflectRequest,
    session: AsyncSession = Depends(get_db),
) -> DeflectResponse:
    result = await run_deterministic_deflection(session, body.scenario)
    return DeflectResponse(**result)
