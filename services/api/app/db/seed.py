from decimal import Decimal
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.crypto_audit import append_audit_entry
from app.db.models import (
    EcosystemPartner,
    MetaAiGuardrailAudit,
    ProductionIncident,
    StagingSettlementBatch,
    WebhookIngestionAudit,
    utcnow,
)


SEED_PARTNERS = [
    {
        "id": "fednow-core",
        "name": "FedNow Instant Rail",
        "category": "banking",
        "protocol": "ISO 20022 / RTP",
        "latency_ms": 18,
        "uptime_pct": Decimal("99.99"),
        "annual_volume": "$48.2B",
        "status": "healthy",
        "circuit_state": "CLOSED",
        "active_alert": None,
    },
    {
        "id": "swift-gpi",
        "name": "SWIFT gpi Cross-Border",
        "category": "banking",
        "protocol": "ISO 20022 / MT103",
        "latency_ms": 184,
        "uptime_pct": Decimal("99.95"),
        "annual_volume": "$112.4B",
        "status": "degraded",
        "circuit_state": "HALF-OPEN",
        "active_alert": "Batch #BATCH-SW-9921 trailer checksum mismatch (14,200/14,218 rows)",
    },
    {
        "id": "ach-clearing",
        "name": "NACHA ACH Clearinghouse",
        "category": "banking",
        "protocol": "NACHA Batch / SFTP",
        "latency_ms": 96,
        "uptime_pct": Decimal("99.92"),
        "annual_volume": "$64.8B",
        "status": "healthy",
        "circuit_state": "CLOSED",
        "active_alert": None,
    },
    {
        "id": "sepa-instant",
        "name": "SEPA Instant Credit",
        "category": "banking",
        "protocol": "ISO 20022 / SCT Inst",
        "latency_ms": 29,
        "uptime_pct": Decimal("99.97"),
        "annual_volume": "$39.1B",
        "status": "healthy",
        "circuit_state": "CLOSED",
        "active_alert": None,
    },
    {
        "id": "card-gateway-mesh",
        "name": "Global Card Acquiring Mesh",
        "category": "banking",
        "protocol": "ISO 8583 / Signed Webhook",
        "latency_ms": 142,
        "uptime_pct": Decimal("99.94"),
        "annual_volume": "$28.6B",
        "status": "degraded",
        "circuit_state": "HALF-OPEN",
        "active_alert": "Retry storm detected (+340 webhooks/sec); Idempotency Shield absorbing duplicates",
    },
    {
        "id": "fx-liquidity-pool",
        "name": "FX Liquidity & Treasury Rail",
        "category": "banking",
        "protocol": "FIX 4.4 / gRPC mTLS",
        "latency_ms": 22,
        "uptime_pct": Decimal("99.99"),
        "annual_volume": "$19.4B",
        "status": "healthy",
        "circuit_state": "CLOSED",
        "active_alert": None,
    },
    {
        "id": "cloud-erp-ledger",
        "name": "Cloud ERP General Ledger",
        "category": "software",
        "protocol": "GraphQL / OAuth2 mTLS",
        "latency_ms": 64,
        "uptime_pct": Decimal("99.96"),
        "annual_volume": "1,420 Tenants",
        "status": "healthy",
        "circuit_state": "CLOSED",
        "active_alert": None,
    },
    {
        "id": "ap-ocr-engine",
        "name": "AP Invoice OCR Pipeline",
        "category": "software",
        "protocol": "gRPC / Async Webhook",
        "latency_ms": 78,
        "uptime_pct": Decimal("99.89"),
        "annual_volume": "4.8M Docs/yr",
        "status": "healthy",
        "circuit_state": "CLOSED",
        "active_alert": None,
    },
    {
        "id": "saml-oidc-idp",
        "name": "Enterprise SAML/OIDC SSO",
        "category": "software",
        "protocol": "SAML 2.0 / OIDC",
        "latency_ms": 24,
        "uptime_pct": Decimal("99.99"),
        "annual_volume": "840K Auth/day",
        "status": "healthy",
        "circuit_state": "CLOSED",
        "active_alert": None,
    },
    {
        "id": "global-tax-nexus",
        "name": "Multi-Jurisdiction Tax Engine",
        "category": "software",
        "protocol": "REST / JSON-Schema",
        "latency_ms": 51,
        "uptime_pct": Decimal("99.95"),
        "annual_volume": "$14.2B Taxed",
        "status": "healthy",
        "circuit_state": "CLOSED",
        "active_alert": None,
    },
    {
        "id": "kyb-sanctions-core",
        "name": "KYB & Sanctions Screening",
        "category": "software",
        "protocol": "mTLS REST / Watchlist",
        "latency_ms": 118,
        "uptime_pct": Decimal("99.93"),
        "annual_volume": "2.1M Checks",
        "status": "degraded",
        "circuit_state": "HALF-OPEN",
        "active_alert": "Sanctions watchlist delta sync latency elevated (>100ms)",
    },
    {
        "id": "payroll-disbursement",
        "name": "Global Payroll Connector",
        "category": "software",
        "protocol": "REST / Signed Webhook",
        "latency_ms": 47,
        "uptime_pct": Decimal("99.98"),
        "annual_volume": "$9.7B",
        "status": "healthy",
        "circuit_state": "CLOSED",
        "active_alert": None,
    },
]

SEED_BATCHES = [
    {
        "batch_id": "BATCH-SW-9921",
        "rail_provider": "swift-gpi",
        "expected_rows": 14218,
        "ingested_rows": 14200,
        "trailer_sha256": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
        "checksum_status": "MISMATCH",
    },
    {
        "batch_id": "BATCH-FN-4408",
        "rail_provider": "fednow-core",
        "expected_rows": 9840,
        "ingested_rows": 9840,
        "trailer_sha256": "8f434346648f6b96df89dda901c5176b10a6d83961dd3c1ac88b59b2dc327aa4",
        "checksum_status": "COMMITTED",
    },
    {
        "batch_id": "BATCH-ACH-7710",
        "rail_provider": "ach-clearing",
        "expected_rows": 8420,
        "ingested_rows": 8420,
        "trailer_sha256": "2c26b46b68ffc68ff99b453c1d30413413422d706483bfa0f98a5e886266e7ae",
        "checksum_status": "VERIFIED",
    },
]

SEED_WEBHOOKS = [
    {
        "source_partner": "card-gateway-mesh",
        "idempotency_key": "cgm-evt-998101-auth",
        "payload_sha256": "4b227777d4dd1fc61c6f884f48641d02b4d121d3fd328cb08b5531fcacdabf8a",
        "guard_action": "COMMITTED",
    },
    {
        "source_partner": "card-gateway-mesh",
        "idempotency_key": "cgm-evt-998101-retry-1",
        "payload_sha256": "4b227777d4dd1fc61c6f884f48641d02b4d121d3fd328cb08b5531fcacdabf8a",
        "guard_action": "DEDUPED",
    },
    {
        "source_partner": "card-gateway-mesh",
        "idempotency_key": "cgm-evt-998101-retry-2",
        "payload_sha256": "4b227777d4dd1fc61c6f884f48641d02b4d121d3fd328cb08b5531fcacdabf8a",
        "guard_action": "DEDUPED",
    },
    {
        "source_partner": "fednow-core",
        "idempotency_key": "fn-iso20022-77412",
        "payload_sha256": "ef2d127de37b942baad06145e54b0c619a1f22327b2ebbcfbec78f5564afe39d",
        "guard_action": "COMMITTED",
    },
    {
        "source_partner": "payroll-disbursement",
        "idempotency_key": "pay-batch-33019-sig",
        "payload_sha256": "e7f6c011776e8db7cd330b54174fd76f7d0216b612387a5ffcfb81e6f0919683",
        "guard_action": "QUARANTINED",
    },
]

SEED_INCIDENTS = [
    {
        "id": "INC-9041",
        "severity": "CRITICAL",
        "title": "Partial Settlement Batch Commit Blocked by Trailer Checksum",
        "layer_path": "L3 Rail Mesh -> L4 SQL Vault",
        "partner_id": "swift-gpi",
        "affected_tenants": 14,
        "financial_exposure": "$4,820,000.00",
        "status": "OPEN",
        "root_cause": (
            "Upstream SWIFT gpi SFTP relay truncated batch #BATCH-SW-9921 at 14,200 of 14,218 "
            "expected rows prior to trailer EOF marker. Atomic Staging Gate quarantined the batch "
            "to prevent unbalanced ledger posting."
        ),
        "diagnostic_sql": (
            "SELECT batch_id, rail_provider, expected_rows, ingested_rows,\n"
            "       (expected_rows - ingested_rows) AS missing_rows, checksum_status\n"
            "FROM staging_settlement_batches\n"
            "WHERE checksum_status = 'MISMATCH';"
        ),
        "sql_result_json": [
            {
                "batch_id": "BATCH-SW-9921",
                "rail_provider": "swift-gpi",
                "expected_rows": 14218,
                "ingested_rows": 14200,
                "missing_rows": 18,
                "checksum_status": "MISMATCH",
            }
        ],
        "remediation_plan": (
            "Re-fetch missing 18 trailer records from SWIFT gpi SFTP mirror, re-verify "
            "SHA-256 trailer digest, promote staging batch to COMMITTED, and reset swift-gpi "
            "circuit breaker to CLOSED."
        ),
    },
    {
        "id": "INC-9042",
        "severity": "HIGH",
        "title": "Acquiring Gateway Webhook Storm - Duplicate Replay Shielded",
        "layer_path": "L1 Edge -> L2 Engine -> L3 Mesh",
        "partner_id": "card-gateway-mesh",
        "affected_tenants": 38,
        "financial_exposure": "$1,245,500.00",
        "status": "OPEN",
        "root_cause": (
            "Card acquiring edge node emitted 340/sec duplicate settlement webhooks due to TLS "
            "keep-alive reset. Redis + Postgres Idempotency Guard deduplicated 100% of replays."
        ),
        "diagnostic_sql": (
            "SELECT source_partner, guard_action, COUNT(*) AS total_events\n"
            "FROM webhook_ingestion_audit\n"
            "WHERE source_partner = 'card-gateway-mesh'\n"
            "GROUP BY source_partner, guard_action;"
        ),
        "sql_result_json": [
            {"source_partner": "card-gateway-mesh", "guard_action": "COMMITTED", "total_events": 1},
            {"source_partner": "card-gateway-mesh", "guard_action": "DEDUPED", "total_events": 2},
        ],
        "remediation_plan": (
            "Flush stale TLS connection pool, drain dead-letter replay queue, verify zero duplicate "
            "journal entries, and restore card-gateway-mesh circuit breaker to CLOSED."
        ),
    },
    {
        "id": "INC-9043",
        "severity": "HIGH",
        "title": "KYB Watchlist Delta Sync Stale Signature Window",
        "layer_path": "L3 External SaaS Mesh",
        "partner_id": "kyb-sanctions-core",
        "affected_tenants": 6,
        "financial_exposure": "$380,000.00",
        "status": "OPEN",
        "root_cause": (
            "Sanctions delta feed exceeded 80ms SLA during hourly Merkle snapshot rotation, causing "
            "automatic HALF-OPEN circuit throttling on high-risk entity approvals."
        ),
        "diagnostic_sql": (
            "SELECT id, name, latency_ms, status, circuit_state\n"
            "FROM ecosystem_partners\n"
            "WHERE status != 'healthy';"
        ),
        "sql_result_json": [
            {
                "id": "kyb-sanctions-core",
                "name": "KYB & Sanctions Screening",
                "latency_ms": 118,
                "status": "degraded",
                "circuit_state": "HALF-OPEN",
            }
        ],
        "remediation_plan": (
            "Switch KYB screening to warm standby regional mirror, validate watchlist Merkle root, "
            "and restore kyb-sanctions-core to healthy/CLOSED."
        ),
    },
    {
        "id": "INC-9044",
        "severity": "CRITICAL",
        "title": "Autonomous GL Coding Agent Misclassified CapEx Lease as OpEx",
        "layer_path": "L2 Meta-AI Core -> L4 SQL Vault",
        "partner_id": "cloud-erp-ledger",
        "affected_tenants": 1,
        "financial_exposure": "$892,400.00",
        "status": "OPEN",
        "root_cause": (
            "Autonomous GL Coding Agent proposed posting a 48-month fleet hardware lease ($892.4K) "
            "to 6100-OpEx instead of 1800-CapEx. Meta-AI Neuro-Symbolic Supervisor quarantined the "
            "payload before General Ledger commit."
        ),
        "diagnostic_sql": (
            "SELECT agent_id, tenant_name, verdict, confidence_score, proposed_payload\n"
            "FROM meta_ai_guardrail_audit\n"
            "WHERE verdict = 'QUARANTINED';"
        ),
        "sql_result_json": [
            {
                "agent_id": "agent-gl-classifier",
                "tenant_name": "Nordic Logistics Holdings",
                "verdict": "QUARANTINED",
                "confidence_score": 0.612,
                "proposed_account": "6100-OpEx",
                "safe_account": "1800-CapEx",
            }
        ],
        "remediation_plan": (
            "Execute 1-Click Cryptographic Rollback via Meta-AI Supervisor to remap posting from "
            "6100-OpEx to 1800-CapEx and seal the SHA-256 audit chain."
        ),
    },
]

SEED_META_AI = [
    {
        "agent_id": "agent-gl-classifier",
        "agent_name": "Autonomous GL Coding Agent",
        "tenant_name": "Nordic Logistics Holdings",
        "proposed_payload": {
            "invoice_id": "INV-88412",
            "proposed_account": "6100-OpEx",
            "safe_account": "1800-CapEx",
            "amount_usd": 892400.0,
            "policy_violation": "ASC-842 Capital Lease threshold exceeded (> $50,000)",
        },
        "invariant_check_sql": (
            "SELECT account_code, lease_term_months, amount_usd "
            "FROM staging_gl_postings WHERE amount_usd > 50000 AND account_code = '6100-OpEx'"
        ),
        "confidence_score": Decimal("0.612"),
        "verdict": "QUARANTINED",
    },
    {
        "agent_id": "agent-fx-hedger",
        "agent_name": "Treasury FX Rebalance Copilot",
        "tenant_name": "Meridian Manufacturing Group",
        "proposed_payload": {
            "pair": "EUR/USD",
            "notional_usd": 2500000.0,
            "hedge_ratio": 0.85,
            "counterparty": "fx-liquidity-pool",
        },
        "invariant_check_sql": (
            "SELECT pair, notional_usd, hedge_ratio "
            "FROM treasury_fx_orders WHERE hedge_ratio BETWEEN 0.70 AND 0.95"
        ),
        "confidence_score": Decimal("0.987"),
        "verdict": "APPROVED",
    },
    {
        "agent_id": "agent-kyb-triage",
        "agent_name": "KYB Entity Verification Agent",
        "tenant_name": "Apex Cloud Infrastructure",
        "proposed_payload": {
            "entity_id": "ENT-4019",
            "action": "AUTO_APPROVE_KYB",
            "proposed_account": "KYB-TIER-1",
            "safe_account": "KYB-MANUAL-HOLD",
            "policy_violation": "AML-KYB-04 requires 100% UBO verification before tier elevation",
        },
        "invariant_check_sql": (
            "SELECT entity_id, ubo_verified_pct "
            "FROM kyb_verifications WHERE entity_id = 'ENT-4019' AND ubo_verified_pct < 100"
        ),
        "confidence_score": Decimal("0.548"),
        "verdict": "QUARANTINED",
    },
    {
        "agent_id": "agent-recon-matcher",
        "agent_name": "Settlement Exception Matcher",
        "tenant_name": "Vanguard Retail Treasury",
        "proposed_payload": {
            "batch_id": "BATCH-ACH-7710",
            "matched_rows": 8420,
            "drift_usd": 0.0,
        },
        "invariant_check_sql": (
            "SELECT batch_id, expected_rows, ingested_rows "
            "FROM staging_settlement_batches WHERE batch_id = 'BATCH-ACH-7710'"
        ),
        "confidence_score": Decimal("0.994"),
        "verdict": "APPROVED",
    },
]


async def seed_database(session: AsyncSession) -> None:
    """Idempotently populate AegisOS Sentinel enterprise telemetry tables."""
    existing_partners = (await session.execute(select(EcosystemPartner.id).limit(1))).first()
    if existing_partners is None:
        for p in SEED_PARTNERS:
            session.add(EcosystemPartner(**p, updated_at=utcnow()))

    existing_batches = (
        await session.execute(select(StagingSettlementBatch.batch_id).limit(1))
    ).first()
    if existing_batches is None:
        for b in SEED_BATCHES:
            session.add(StagingSettlementBatch(**b, created_at=utcnow()))

    existing_webhooks = (
        await session.execute(select(WebhookIngestionAudit.id).limit(1))
    ).first()
    if existing_webhooks is None:
        for w in SEED_WEBHOOKS:
            session.add(WebhookIngestionAudit(**w, received_at=utcnow()))

    existing_incidents = (
        await session.execute(select(ProductionIncident.id).limit(1))
    ).first()
    if existing_incidents is None:
        for inc in SEED_INCIDENTS:
            session.add(ProductionIncident(**inc, created_at=utcnow()))

    existing_meta = (
        await session.execute(select(MetaAiGuardrailAudit.ai_action_id).limit(1))
    ).first()
    if existing_meta is None:
        for entry in SEED_META_AI:
            await append_audit_entry(session, **entry)

    await session.commit()
