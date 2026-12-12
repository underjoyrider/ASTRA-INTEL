from pathlib import Path
from schemas import SampleScenario

_SAMPLE_DIR = Path(__file__).resolve().parent / "sample_logs"

_SCENARIO_META = [
    {
        "id": "db-pool-exhaustion",
        "title": "Database Connection Pool Exhaustion",
        "service_type": "database",
        "filename": "db_pool_exhaustion.log",
        "description": "Checkout API experiencing slow queries followed by SQLAlchemy QueuePool exhaustion, connection checkout timeouts, and PostgreSQL FATAL slot errors.",
        "planted_root_cause": "Database connection pool exhaustion",
    },
    {
        "id": "python-missing-env",
        "title": "Python Application Traceback (Missing Env Var)",
        "service_type": "python",
        "filename": "python_missing_env.log",
        "description": "Billing API returning HTTP 500s after deployment v3.8.1 due to repeated KeyError tracebacks on PAYMENT_WEBHOOK_SECRET.",
        "planted_root_cause": "Missing configuration/environment variable",
    },
    {
        "id": "nginx-backend-502-504",
        "title": "Nginx HTTP 502 / 504 Upstream Failure",
        "service_type": "nginx",
        "filename": "nginx_backend_502_504.log",
        "description": "Nginx reverse proxy reporting upstream timeouts (504) escalating to connection refused and no live upstreams (502) as the backend crashes.",
        "planted_root_cause": "Backend service unavailable",
    },
]


def load_sample_scenarios() -> list[SampleScenario]:
    scenarios: list[SampleScenario] = []
    for meta in _SCENARIO_META:
        path = _SAMPLE_DIR / meta["filename"]
        if not path.exists():
            continue
        content = path.read_text(encoding="utf-8")
        line_count = len([ln for ln in content.splitlines() if ln.strip()])
        scenarios.append(
            SampleScenario(
                id=meta["id"],
                title=meta["title"],
                service_type=meta["service_type"],  # type: ignore[arg-type]
                description=meta["description"],
                planted_root_cause=meta["planted_root_cause"],
                line_count=line_count,
                content=content,
            )
        )
    return scenarios
