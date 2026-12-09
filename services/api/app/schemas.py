from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class PartnerOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    category: Literal["banking", "software"]
    protocol: str
    latency_ms: int
    uptime_pct: float
    annual_volume: str
    status: Literal["healthy", "degraded", "down"]
    circuit_state: Literal["CLOSED", "HALF-OPEN", "OPEN"]
    active_alert: str | None = None
    updated_at: datetime


class IncidentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    severity: Literal["CRITICAL", "HIGH", "MEDIUM"]
    title: str
    layer_path: str
    partner_id: str | None = None
    affected_tenants: int
    financial_exposure: str
    status: Literal["OPEN", "RESOLVED"]
    root_cause: str
    diagnostic_sql: str
    sql_result_json: list[dict[str, Any]]
    remediation_plan: str
    resolved_at: datetime | None = None
    created_at: datetime


class MetaAiAgentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    ai_action_id: UUID
    agent_id: str
    agent_name: str
    tenant_name: str
    proposed_payload: dict[str, Any]
    invariant_check_sql: str
    confidence_score: float
    verdict: Literal["APPROVED", "QUARANTINED", "ROLLED_BACK"]
    prev_state_hash: str
    entry_hash: str
    rollback_executed_at: datetime | None = None
    created_at: datetime


class ArchitectureLayerOut(BaseModel):
    id: str
    tier: str
    name: str
    subtitle: str
    status: Literal["healthy", "degraded", "critical"]
    color_hex: str
    components: list[str]
    invariants: list[str]
    metrics: dict[str, str]


class KpiSummaryOut(BaseModel):
    protected_annual_flow: str
    ledger_drift_usd: float
    autonomous_mttr_sec: float
    hallucination_leakage_pct: float
    open_incidents_count: int
    degraded_partners_count: int
    quarantined_agents_count: int
    hash_chain_valid: bool
    audit_entries_count: int


class TelemetryResponse(BaseModel):
    kpis: KpiSummaryOut
    layers: list[ArchitectureLayerOut]
    partners: list[PartnerOut]
    incidents: list[IncidentOut]
    meta_ai_agents: list[MetaAiAgentOut]


class ProbeRequest(BaseModel):
    partner_id: str = Field(default="all", min_length=1, max_length=64)


class ProbeCheckResult(BaseModel):
    partner_id: str
    name: str
    latency_ms: int
    mtls_verified: bool
    checksum_ok: bool
    status: str
    circuit_state: str


class ProbeResponse(BaseModel):
    probed_count: int
    results: list[ProbeCheckResult]
    executed_at: datetime


class ChaosInjectRequest(BaseModel):
    incident_id: str | None = None


class ChaosInjectResponse(BaseModel):
    incident_id: str
    severity: str
    title: str
    partner_id: str
    circuit_state: str


class RemediateResponse(BaseModel):
    incident_id: str
    status: str
    partner_id: str | None
    audit_entry_hash: str
    idempotent_replay: bool = False
    message: str


class RollbackResponse(BaseModel):
    agent_id: str
    verdict: str
    rollback_latency_ms: float
    audit_entry_hash: str
    prev_state_hash: str
    resolved_incident_id: str | None = None
    idempotent_replay: bool = False
    message: str


class DeflectRequest(BaseModel):
    scenario: Literal["settlement", "webhook", "access"]


class DeflectResponse(BaseModel):
    scenario: Literal["settlement", "webhook", "access"]
    deflected: bool
    hallucination_risk: float
    latency_ms: float
    trace_steps: list[dict[str, Any]]
    customer_resolution: str


class SqlRunResponse(BaseModel):
    incident_id: str
    sql: str
    rows: list[dict[str, Any]]
    row_count: int
    execution_ms: float
