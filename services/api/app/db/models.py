import uuid
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    DateTime,
    Integer,
    JSON,
    Numeric,
    String,
    Text,
    Uuid,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


JSONVariant = JSON().with_variant(JSONB(), "postgresql")


class Base(DeclarativeBase):
    pass


class EcosystemPartner(Base):
    """External Financial Rails & SaaS Partner Mesh."""

    __tablename__ = "ecosystem_partners"
    __table_args__ = (
        CheckConstraint("category IN ('banking', 'software')", name="ck_partner_category"),
        CheckConstraint("status IN ('healthy', 'degraded', 'down')", name="ck_partner_status"),
        CheckConstraint(
            "circuit_state IN ('CLOSED', 'HALF-OPEN', 'OPEN')",
            name="ck_partner_circuit_state",
        ),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(128), nullable=False)
    category: Mapped[str] = mapped_column(String(24), nullable=False)
    protocol: Mapped[str] = mapped_column(String(64), nullable=False)
    latency_ms: Mapped[int] = mapped_column(Integer, nullable=False)
    uptime_pct: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False)
    annual_volume: Mapped[str] = mapped_column(String(32), nullable=False)
    status: Mapped[str] = mapped_column(String(24), nullable=False)
    circuit_state: Mapped[str] = mapped_column(String(24), nullable=False)
    active_alert: Mapped[str | None] = mapped_column(Text, nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now()
    )


class WebhookIngestionAudit(Base):
    """Idempotency & Webhook Storm Shield."""

    __tablename__ = "webhook_ingestion_audit"
    __table_args__ = (
        CheckConstraint(
            "guard_action IN ('COMMITTED', 'DEDUPED', 'QUARANTINED')",
            name="ck_webhook_guard_action",
        ),
    )

    id: Mapped[int] = mapped_column(
        BigInteger().with_variant(Integer, "sqlite"),
        primary_key=True,
        autoincrement=True,
    )
    source_partner: Mapped[str] = mapped_column(String(64), nullable=False)
    idempotency_key: Mapped[str] = mapped_column(String(128), nullable=False, unique=True)
    payload_sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    guard_action: Mapped[str] = mapped_column(String(32), nullable=False)
    received_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now()
    )


class StagingSettlementBatch(Base):
    """Atomic Settlement Batch Staging (Blocks Partial File Commits)."""

    __tablename__ = "staging_settlement_batches"
    __table_args__ = (
        CheckConstraint(
            "checksum_status IN ('VERIFIED', 'MISMATCH', 'COMMITTED')",
            name="ck_staging_checksum_status",
        ),
    )

    batch_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    rail_provider: Mapped[str] = mapped_column(String(64), nullable=False)
    expected_rows: Mapped[int] = mapped_column(Integer, nullable=False)
    ingested_rows: Mapped[int] = mapped_column(Integer, nullable=False)
    trailer_sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    checksum_status: Mapped[str] = mapped_column(String(24), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now()
    )


class ProductionIncident(Base):
    """High-Stakes Production Incidents & Diagnostic SQL Traces."""

    __tablename__ = "production_incidents"
    __table_args__ = (
        CheckConstraint("severity IN ('CRITICAL', 'HIGH', 'MEDIUM')", name="ck_incident_severity"),
        CheckConstraint("status IN ('OPEN', 'RESOLVED')", name="ck_incident_status"),
    )

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    severity: Mapped[str] = mapped_column(String(16), nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    layer_path: Mapped[str] = mapped_column(String(128), nullable=False)
    partner_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    affected_tenants: Mapped[int] = mapped_column(Integer, nullable=False)
    financial_exposure: Mapped[str] = mapped_column(String(64), nullable=False)
    status: Mapped[str] = mapped_column(String(16), nullable=False)
    root_cause: Mapped[str] = mapped_column(Text, nullable=False)
    diagnostic_sql: Mapped[str] = mapped_column(Text, nullable=False)
    sql_result_json: Mapped[list[dict[str, Any]]] = mapped_column(JSONVariant, nullable=False)
    remediation_plan: Mapped[str] = mapped_column(Text, nullable=False)
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now()
    )


class MetaAiGuardrailAudit(Base):
    """Meta-AI Supervisor & Hash-Chained Cryptographic Rollback Vault."""

    __tablename__ = "meta_ai_guardrail_audit"
    __table_args__ = (
        CheckConstraint(
            "verdict IN ('APPROVED', 'QUARANTINED', 'ROLLED_BACK')",
            name="ck_meta_ai_verdict",
        ),
    )

    ai_action_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    agent_id: Mapped[str] = mapped_column(String(64), nullable=False)
    agent_name: Mapped[str] = mapped_column(String(128), nullable=False)
    tenant_name: Mapped[str] = mapped_column(String(128), nullable=False)
    proposed_payload: Mapped[dict[str, Any]] = mapped_column(JSONVariant, nullable=False)
    invariant_check_sql: Mapped[str] = mapped_column(Text, nullable=False)
    confidence_score: Mapped[Decimal] = mapped_column(Numeric(4, 3), nullable=False)
    verdict: Mapped[str] = mapped_column(String(24), nullable=False)
    prev_state_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    entry_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    rollback_executed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, server_default=func.now()
    )
