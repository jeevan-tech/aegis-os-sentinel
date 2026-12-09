"""Initial AegisOS Sentinel schema

Revision ID: 001_initial
Revises:
Create Date: 2026-12-09
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "001_initial"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

json_variant = sa.JSON().with_variant(postgresql.JSONB(astext_type=sa.Text()), "postgresql")


def upgrade() -> None:
    op.create_table(
        "ecosystem_partners",
        sa.Column("id", sa.String(length=64), primary_key=True),
        sa.Column("name", sa.String(length=128), nullable=False),
        sa.Column("category", sa.String(length=24), nullable=False),
        sa.Column("protocol", sa.String(length=64), nullable=False),
        sa.Column("latency_ms", sa.Integer(), nullable=False),
        sa.Column("uptime_pct", sa.Numeric(precision=5, scale=2), nullable=False),
        sa.Column("annual_volume", sa.String(length=32), nullable=False),
        sa.Column("status", sa.String(length=24), nullable=False),
        sa.Column("circuit_state", sa.String(length=24), nullable=False),
        sa.Column("active_alert", sa.Text(), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("category IN ('banking', 'software')", name="ck_partner_category"),
        sa.CheckConstraint("status IN ('healthy', 'degraded', 'down')", name="ck_partner_status"),
        sa.CheckConstraint("circuit_state IN ('CLOSED', 'HALF-OPEN', 'OPEN')", name="ck_partner_circuit_state"),
    )

    op.create_table(
        "webhook_ingestion_audit",
        sa.Column("id", sa.BigInteger().with_variant(sa.Integer(), "sqlite"), primary_key=True, autoincrement=True),
        sa.Column("source_partner", sa.String(length=64), nullable=False),
        sa.Column("idempotency_key", sa.String(length=128), nullable=False, unique=True),
        sa.Column("payload_sha256", sa.String(length=64), nullable=False),
        sa.Column("guard_action", sa.String(length=32), nullable=False),
        sa.Column("received_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("guard_action IN ('COMMITTED', 'DEDUPED', 'QUARANTINED')", name="ck_webhook_guard_action"),
    )

    op.create_table(
        "staging_settlement_batches",
        sa.Column("batch_id", sa.String(length=64), primary_key=True),
        sa.Column("rail_provider", sa.String(length=64), nullable=False),
        sa.Column("expected_rows", sa.Integer(), nullable=False),
        sa.Column("ingested_rows", sa.Integer(), nullable=False),
        sa.Column("trailer_sha256", sa.String(length=64), nullable=False),
        sa.Column("checksum_status", sa.String(length=24), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("checksum_status IN ('VERIFIED', 'MISMATCH', 'COMMITTED')", name="ck_staging_checksum_status"),
    )

    op.create_table(
        "production_incidents",
        sa.Column("id", sa.String(length=32), primary_key=True),
        sa.Column("severity", sa.String(length=16), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("layer_path", sa.String(length=128), nullable=False),
        sa.Column("partner_id", sa.String(length=64), nullable=True),
        sa.Column("affected_tenants", sa.Integer(), nullable=False),
        sa.Column("financial_exposure", sa.String(length=64), nullable=False),
        sa.Column("status", sa.String(length=16), nullable=False),
        sa.Column("root_cause", sa.Text(), nullable=False),
        sa.Column("diagnostic_sql", sa.Text(), nullable=False),
        sa.Column("sql_result_json", json_variant, nullable=False),
        sa.Column("remediation_plan", sa.Text(), nullable=False),
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("severity IN ('CRITICAL', 'HIGH', 'MEDIUM')", name="ck_incident_severity"),
        sa.CheckConstraint("status IN ('OPEN', 'RESOLVED')", name="ck_incident_status"),
    )

    op.create_table(
        "meta_ai_guardrail_audit",
        sa.Column("ai_action_id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column("agent_id", sa.String(length=64), nullable=False),
        sa.Column("agent_name", sa.String(length=128), nullable=False),
        sa.Column("tenant_name", sa.String(length=128), nullable=False),
        sa.Column("proposed_payload", json_variant, nullable=False),
        sa.Column("invariant_check_sql", sa.Text(), nullable=False),
        sa.Column("confidence_score", sa.Numeric(precision=4, scale=3), nullable=False),
        sa.Column("verdict", sa.String(length=24), nullable=False),
        sa.Column("prev_state_hash", sa.String(length=64), nullable=False),
        sa.Column("entry_hash", sa.String(length=64), nullable=False),
        sa.Column("rollback_executed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("verdict IN ('APPROVED', 'QUARANTINED', 'ROLLED_BACK')", name="ck_meta_ai_verdict"),
    )


def downgrade() -> None:
    op.drop_table("meta_ai_guardrail_audit")
    op.drop_table("production_incidents")
    op.drop_table("staging_settlement_batches")
    op.drop_table("webhook_ingestion_audit")
    op.drop_table("ecosystem_partners")
