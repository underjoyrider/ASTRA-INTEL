import sys
from pathlib import Path

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from main import app
from preprocessor import preprocess_logs
from token_counter import measure_token_savings

client = TestClient(app)


def test_samples_endpoint_returns_three_scenarios():
    res = client.get("/api/samples")
    assert res.status_code == 200
    data = res.json()
    assert len(data) == 3
    ids = {item["id"] for item in data}
    assert ids == {"db-pool-exhaustion", "python-missing-env", "nginx-backend-502-504"}


def test_scenario_1_db_pool_exhaustion_preprocessing():
    res = client.get("/api/samples")
    scenario = next(s for s in res.json() if s["id"] == "db-pool-exhaustion")
    prep = preprocess_logs(scenario["content"], service_type="auto", top_n=10)
    tokens = measure_token_savings(scenario["content"], prep.compressed_summary)

    assert prep.total_errors >= 40
    assert prep.unique_error_patterns < 10
    assert prep.top_patterns[0].category == "Database & Connection Pool"
    assert tokens.token_reduction_percentage > 40.0
    assert "QueuePool" in prep.compressed_summary or "pool" in prep.compressed_summary.lower()


def test_scenario_2_python_missing_env_preprocessing():
    res = client.get("/api/samples")
    scenario = next(s for s in res.json() if s["id"] == "python-missing-env")
    prep = preprocess_logs(scenario["content"], service_type="auto", top_n=10)
    tokens = measure_token_savings(scenario["content"], prep.compressed_summary)

    assert prep.detected_service == "python"
    assert len(prep.stack_traces) == 1
    assert prep.stack_traces[0].exception_type == "KeyError"
    assert "PAYMENT_WEBHOOK_SECRET" in prep.stack_traces[0].exception_message
    assert prep.stack_traces[0].occurrence_count == 9
    assert tokens.token_reduction_percentage > 30.0


def test_scenario_3_nginx_backend_502_504_preprocessing():
    res = client.get("/api/samples")
    scenario = next(s for s in res.json() if s["id"] == "nginx-backend-502-504")
    prep = preprocess_logs(scenario["content"], service_type="auto", top_n=10)
    tokens = measure_token_savings(scenario["content"], prep.compressed_summary)

    assert prep.detected_service == "nginx"
    statuses = {p.http_status for p in prep.top_patterns if p.http_status}
    assert 502 in statuses
    assert 504 in statuses
    assert tokens.token_reduction_percentage > 30.0
