import uuid

import pytest
from httpx import ASGITransport, AsyncClient

from app.core.idempotency import idempotency_guard
from app.db.seed import seed_database
from app.db.session import create_engine_and_session, get_db, init_db
from app.main import create_app


@pytest.fixture
async def api_client(tmp_path):
    idempotency_guard.clear_memory()
    db_url = f"sqlite+aiosqlite:///{tmp_path / 'test_api.db'}"
    engine, factory = create_engine_and_session(db_url)
    await init_db(engine)
    async with factory() as seed_session:
        await seed_database(seed_session)

    app = create_app()

    async def override_get_db():
        async with factory() as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        yield client

    app.dependency_overrides.clear()
    await engine.dispose()


async def test_health_and_telemetry_snapshot(api_client: AsyncClient):
    health = await api_client.get("/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"

    resp = await api_client.get("/api/v1/telemetry")
    assert resp.status_code == 200
    data = resp.json()
    assert data["kpis"]["ledger_drift_usd"] == 0.0
    assert data["kpis"]["hallucination_leakage_pct"] == 0.0
    assert data["kpis"]["open_incidents_count"] == 4
    assert data["kpis"]["hash_chain_valid"] is True
    assert len(data["layers"]) == 4
    assert len(data["partners"]) == 12
    assert len(data["incidents"]) == 4
    assert len(data["meta_ai_agents"]) == 4


async def test_partner_probe_all_and_single(api_client: AsyncClient):
    resp_all = await api_client.post("/api/v1/partners/probe", json={"partner_id": "all"})
    assert resp_all.status_code == 200
    assert resp_all.json()["probed_count"] == 12

    resp_one = await api_client.post("/api/v1/partners/probe", json={"partner_id": "fednow-core"})
    assert resp_one.status_code == 200
    assert resp_one.json()["probed_count"] == 1
    assert resp_one.json()["results"][0]["mtls_verified"] is True


async def test_remediate_requires_idempotency_and_is_atomic(api_client: AsyncClient):
    missing_hdr = await api_client.post("/api/v1/incidents/INC-9041/remediate")
    assert missing_hdr.status_code == 400

    idem_key = str(uuid.uuid4())
    r1 = await api_client.post(
        "/api/v1/incidents/INC-9041/remediate",
        headers={"Idempotency-Key": idem_key},
    )
    assert r1.status_code == 200
    body1 = r1.json()
    assert body1["status"] == "RESOLVED"
    assert body1["partner_id"] == "swift-gpi"
    assert body1["idempotent_replay"] is False
    assert len(body1["audit_entry_hash"]) == 64

    # Replay with identical Idempotency-Key
    r2 = await api_client.post(
        "/api/v1/incidents/INC-9041/remediate",
        headers={"Idempotency-Key": idem_key},
    )
    assert r2.status_code == 200
    assert r2.json()["idempotent_replay"] is True
    assert r2.json()["audit_entry_hash"] == body1["audit_entry_hash"]

    # Confirm telemetry reflects healed partner and 3 open incidents
    snap = (await api_client.get("/api/v1/telemetry")).json()
    assert snap["kpis"]["open_incidents_count"] == 3
    swift = next(p for p in snap["partners"] if p["id"] == "swift-gpi")
    assert swift["status"] == "healthy"
    assert swift["circuit_state"] == "CLOSED"


async def test_chaos_inject_reopens_resolved_incident(api_client: AsyncClient):
    idem_key = str(uuid.uuid4())
    await api_client.post(
        "/api/v1/incidents/INC-9041/remediate",
        headers={"Idempotency-Key": idem_key},
    )

    chaos = await api_client.post("/api/v1/chaos/inject", json={"incident_id": "INC-9041"})
    assert chaos.status_code == 200
    assert chaos.json()["incident_id"] == "INC-9041"
    assert chaos.json()["circuit_state"] == "HALF-OPEN"

    snap = (await api_client.get("/api/v1/telemetry")).json()
    assert snap["kpis"]["open_incidents_count"] == 4
    swift = next(p for p in snap["partners"] if p["id"] == "swift-gpi")
    assert swift["status"] == "degraded"


async def test_meta_ai_rollback_and_hash_chain(api_client: AsyncClient):
    idem_key = str(uuid.uuid4())
    rb = await api_client.post(
        "/api/v1/meta-ai/rollback/agent-gl-classifier",
        headers={"Idempotency-Key": idem_key},
    )
    assert rb.status_code == 200
    data = rb.json()
    assert data["verdict"] == "ROLLED_BACK"
    assert data["rollback_latency_ms"] < 500
    assert data["resolved_incident_id"] == "INC-9044"
    assert "1800-CapEx" in data["message"]

    snap = (await api_client.get("/api/v1/telemetry")).json()
    assert snap["kpis"]["hash_chain_valid"] is True
    gl_agent = next(a for a in snap["meta_ai_agents"] if a["agent_id"] == "agent-gl-classifier")
    assert gl_agent["verdict"] == "ROLLED_BACK"
    inc9044 = next(i for i in snap["incidents"] if i["id"] == "INC-9044")
    assert inc9044["status"] == "RESOLVED"


async def test_deflect_and_sql_execution(api_client: AsyncClient):
    for scenario in ("settlement", "webhook", "access"):
        res = await api_client.post("/api/v1/deflect", json={"scenario": scenario})
        assert res.status_code == 200
        body = res.json()
        assert body["deflected"] is True
        assert body["hallucination_risk"] == 0.0
        assert len(body["trace_steps"]) == 3

    sql_res = await api_client.post("/api/v1/incidents/INC-9041/execute-sql")
    assert sql_res.status_code == 200
    assert sql_res.json()["row_count"] >= 1
