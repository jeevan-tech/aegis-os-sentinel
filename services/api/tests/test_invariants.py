import pytest
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from app.core.crypto_audit import append_audit_entry, verify_hash_chain
from app.core.idempotency import ingest_webhook_idempotent
from app.core.neuro_symbolic import (
    assert_readonly_sql,
    run_deterministic_deflection,
    verify_staging_batch_invariant,
)
from app.db.models import EcosystemPartner, ProductionIncident
from app.db.seed import seed_database
from app.db.session import create_engine_and_session, init_db


@pytest.fixture
async def db_session(tmp_path):
    db_url = f"sqlite+aiosqlite:///{tmp_path / 'test_invariants.db'}"
    engine, factory = create_engine_and_session(db_url)
    await init_db(engine)
    async with factory() as session:
        await seed_database(session)
        yield session
    await engine.dispose()


async def test_idempotent_seed_counts(db_session):
    # Re-run seed to confirm idempotency
    await seed_database(db_session)

    partner_count = (
        await db_session.execute(select(func.count()).select_from(EcosystemPartner))
    ).scalar_one()
    incident_count = (
        await db_session.execute(select(func.count()).select_from(ProductionIncident))
    ).scalar_one()

    assert partner_count == 12
    assert incident_count == 4


async def test_staging_batch_checksum_blocks_partial_commit(db_session):
    bad_batch = await verify_staging_batch_invariant(db_session, "BATCH-SW-9921")
    assert bad_batch["can_commit"] is False
    assert bad_batch["missing_rows"] == 18
    assert bad_batch["checksum_status"] == "MISMATCH"

    good_batch = await verify_staging_batch_invariant(db_session, "BATCH-ACH-7710")
    assert good_batch["can_commit"] is True
    assert good_batch["missing_rows"] == 0


async def test_webhook_idempotency_shield(db_session):
    payload = {"event_id": "evt_100", "amount_cents": 250000, "currency": "USD"}
    action1, _ = await ingest_webhook_idempotent(
        db_session,
        source_partner="fednow-core",
        idempotency_key="idem-test-001",
        payload=payload,
    )
    assert action1 == "COMMITTED"

    action2, _ = await ingest_webhook_idempotent(
        db_session,
        source_partner="fednow-core",
        idempotency_key="idem-test-001",
        payload=payload,
    )
    assert action2 == "DEDUPED"

    tampered_payload = {"event_id": "evt_100", "amount_cents": 999999, "currency": "USD"}
    action3, _ = await ingest_webhook_idempotent(
        db_session,
        source_partner="fednow-core",
        idempotency_key="idem-test-001",
        payload=tampered_payload,
    )
    assert action3 == "QUARANTINED"


async def test_crypto_hash_chain_integrity(db_session):
    valid, count = await verify_hash_chain(db_session)
    assert valid is True
    assert count == 4

    from decimal import Decimal

    await append_audit_entry(
        db_session,
        agent_id="agent-gl-classifier",
        agent_name="Autonomous GL Coding Agent",
        tenant_name="Nordic Logistics Holdings",
        proposed_payload={"remediated_account": "1800-CapEx", "status": "COMPENSATED"},
        invariant_check_sql="SELECT 1",
        confidence_score=Decimal("1.000"),
        verdict="ROLLED_BACK",
    )
    await db_session.commit()

    valid_after, count_after = await verify_hash_chain(db_session)
    assert valid_after is True
    assert count_after == 5


async def test_readonly_sql_policy_and_deflection(db_session):
    with pytest.raises(ValueError):
        assert_readonly_sql("DELETE FROM production_incidents")
    with pytest.raises(ValueError):
        assert_readonly_sql("SELECT * FROM ecosystem_partners; DROP TABLE ecosystem_partners;")

    for scenario in ("settlement", "webhook", "access"):
        res = await run_deterministic_deflection(db_session, scenario)
        assert res["deflected"] is True
        assert res["hallucination_risk"] == 0.0
        assert len(res["trace_steps"]) == 3
        assert len(res["customer_resolution"]) > 20


async def test_partner_check_constraint_enforced(db_session):
    invalid = EcosystemPartner(
        id="bad-partner",
        name="Invalid",
        category="unknown",
        protocol="REST",
        latency_ms=10,
        uptime_pct=99.9,
        annual_volume="$1M",
        status="healthy",
        circuit_state="CLOSED",
    )
    db_session.add(invalid)
    with pytest.raises(IntegrityError):
        await db_session.commit()
    await db_session.rollback()
