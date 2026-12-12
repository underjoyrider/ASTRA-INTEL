import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from log_parser import parse_logs
from main import app
from preprocessor import categorize_error, normalize_error_message, preprocess_logs
from token_counter import measure_token_savings

client = TestClient(app)


def test_deduplication_preserves_semantic_values_and_counts():
    logs = "\n".join(
        [
            "2026-10-12 10:14:03,100 ERROR [order-service] Database timeout waiting for connection from pool after 3001ms request_id=req-abc123",
            "2026-10-12 10:14:10,250 ERROR [order-service] Database timeout waiting for connection from pool after 3015ms request_id=req-def456",
            "2026-10-12 10:14:18,400 ERROR [order-service] Database timeout waiting for connection from pool after 3002ms request_id=req-ghi789",
            "2026-10-12 10:14:25,900 ERROR [order-service] Database timeout waiting for connection from pool after 3040ms request_id=req-jkl012",
        ]
    )
    res = preprocess_logs(logs, service_type="python", top_n=5)
    assert res.total_lines == 4
    assert res.total_errors == 4
    assert res.unique_error_patterns == 1
    pat = res.top_patterns[0]
    assert pat.count == 4
    assert pat.first_occurrence == "2026-10-12 10:14:03"
    assert pat.last_occurrence == "2026-10-12 10:14:25"
    assert pat.service == "order-service"


def test_distinct_errors_are_not_over_merged():
    logs = "\n".join(
        [
            "2026-10-12 10:14:03 ERROR [api] Connection failed to database primary 10.0.1.5:5432",
            "2026-10-12 10:14:04 ERROR [api] Connection failed to redis cache 10.0.1.8:6379",
            "2026-10-12 10:14:05 ERROR [auth] Connection failed to oauth provider accounts.google.com",
        ]
    )
    res = preprocess_logs(logs)
    assert res.unique_error_patterns == 3
    assert len(res.top_patterns) == 3


def test_python_traceback_extraction_and_preservation():
    logs = "\n".join(
        [
            "2026-10-12 11:00:01,100 INFO [billing-api] Starting invoice generation worker",
            "2026-10-12 11:00:02,210 ERROR [billing-api] Unhandled exception in /api/v1/invoices",
            "Traceback (most recent call last):",
            '  File "/app/services/stripe_client.py", line 42, in get_client',
            "    api_key = os.environ['STRIPE_SECRET_KEY']",
            "KeyError: 'STRIPE_SECRET_KEY'",
            "2026-10-12 11:00:05,300 ERROR [billing-api] Unhandled exception in /api/v1/invoices",
            "Traceback (most recent call last):",
            '  File "/app/services/stripe_client.py", line 42, in get_client',
            "    api_key = os.environ['STRIPE_SECRET_KEY']",
            "KeyError: 'STRIPE_SECRET_KEY'",
        ]
    )
    res = preprocess_logs(logs, service_type="auto")
    assert res.detected_service == "python"
    assert res.total_errors == 2
    assert res.unique_error_patterns == 1
    assert len(res.stack_traces) == 1
    st = res.stack_traces[0]
    assert st.exception_type == "KeyError"
    assert "STRIPE_SECRET_KEY" in st.exception_message
    assert st.occurrence_count == 2
    assert len(st.frames) == 1
    assert res.top_patterns[0].sample_stack_trace is not None
    assert "KeyError" in res.compressed_summary


def test_nginx_error_and_access_log_parsing():
    logs = "\n".join(
        [
            '2026/10/12 14:01:02 [error] 1024#0: *512 connect() failed (111: Connection refused) while connecting to upstream, client: 10.2.0.5, server: api.prod.local, request: "GET /v1/orders HTTP/1.1", upstream: "http://10.0.3.20:8000/v1/orders"',
            '10.2.0.5 - - [12/Oct/2026:14:01:02 +0000] "GET /v1/orders HTTP/1.1" 502 552 "-" "curl/8.4.0"',
            '10.2.0.6 - - [12/Oct/2026:14:01:04 +0000] "GET /v1/health HTTP/1.1" 200 18 "-" "kube-probe/1.29"',
            '10.2.0.7 - - [12/Oct/2026:14:01:06 +0000] "POST /v1/checkout HTTP/1.1" 504 569 "-" "Mozilla/5.0"',
        ]
    )
    res = preprocess_logs(logs, service_type="auto")
    assert res.detected_service == "nginx"
    assert res.total_errors == 3
    assert res.total_info == 1
    statuses = {p.http_status for p in res.top_patterns if p.http_status is not None}
    assert 502 in statuses
    assert 504 in statuses


def test_malformed_lines_and_missing_timestamps_do_not_crash():
    logs = "\n".join(
        [
            "completely unstructured random line without timestamp",
            "ERROR: Something went wrong without a timestamp",
            "not-a-valid-date [ERROR] Broken line 12345",
            "2026-10-12 09:00:00 WARN High memory usage detected at 88%",
        ]
    )
    entries = parse_logs(logs)
    assert len(entries) == 4
    res = preprocess_logs(logs)
    assert res.total_lines == 4
    assert res.total_errors == 2
    assert res.total_warnings == 1
    assert res.unparsed_lines >= 1


def test_time_window_filtering_and_top_n():
    logs = "\n".join(
        [
            "2026-10-12 08:00:00 ERROR [svc] Old error A",
            "2026-10-12 10:00:00 ERROR [svc] Recent error B",
            "2026-10-12 10:15:00 ERROR [svc] Recent error B",
            "2026-10-12 10:20:00 ERROR [svc] Recent error C",
        ]
    )
    res = preprocess_logs(logs, time_window="1h", top_n=1)
    assert res.filtered_out_lines == 1
    assert res.total_errors == 3
    assert res.unique_error_patterns == 2
    assert len(res.top_patterns) == 1
    assert "Recent error B" in res.top_patterns[0].pattern


def test_token_reduction_on_repetitive_logs():
    repeated = [
        f"2026-10-12 12:00:{i % 60:02d},100 ERROR [checkout-api] SQLAlchemy TimeoutError: QueuePool limit of size 20 overflow 10 reached, connection timed out after 30000ms request_id=req-{1000+i}"
        for i in range(60)
    ]
    raw = "\n".join(repeated)
    res = preprocess_logs(raw)
    metrics = measure_token_savings(raw, res.compressed_summary)
    assert metrics.raw_tokens > metrics.compressed_tokens
    assert metrics.token_reduction_percentage > 60.0


def test_preprocess_api_json_and_upload_validation():
    # Empty logs -> 400
    r_empty = client.post("/api/preprocess", json={"raw_logs": "   "})
    assert r_empty.status_code == 400

    # Unsupported file extension -> 400
    r_bad_ext = client.post(
        "/api/preprocess",
        files={"file": ("malware.exe", b"hello", "application/octet-stream")},
        data={"service_type": "auto", "time_window": "all", "top_n": "5"},
    )
    assert r_bad_ext.status_code == 400

    # Valid .log upload -> 200
    sample_log = b"2026-10-12 10:00:00 ERROR [db] Connection pool exhausted\n2026-10-12 10:00:02 ERROR [db] Connection pool exhausted\n"
    r_ok = client.post(
        "/api/preprocess",
        files={"file": ("incident.log", sample_log, "text/plain")},
        data={"service_type": "database", "time_window": "all", "top_n": "5"},
    )
    assert r_ok.status_code == 200
    payload = r_ok.json()
    assert payload["preprocessing"]["total_errors"] == 2
    assert payload["preprocessing"]["unique_error_patterns"] == 1
    assert payload["token_metrics"]["raw_tokens"] > 0
