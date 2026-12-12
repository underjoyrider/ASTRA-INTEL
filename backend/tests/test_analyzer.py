import json
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from analyzer import (
    BaseLLMProvider,
    LLMProviderError,
    _extract_json_object,
    analyze_with_llm,
)
from config import Settings
from main import app
from preprocessor import preprocess_logs

client = TestClient(app)


class MockSuccessProvider(BaseLLMProvider):
    provider_name = "gemini"
    model_name = "mock-gemini"

    async def generate_json(self, system_prompt: str, user_prompt: str) -> str:
        assert "PREPROCESSED LOG SUMMARY" in user_prompt
        payload = {
            "incident_summary": "Database connection pool exhaustion in checkout-api.",
            "severity": "critical",
            "affected_services": ["checkout-api", "postgres/orders_db"],
            "timeline": [
                {
                    "timestamp": "2026-10-12 10:12:51",
                    "event": "First connection timeout waiting for pool",
                    "severity": "ERROR",
                    "related_error": "Database connection timeout",
                }
            ],
            "root_cause_hypotheses": [
                {
                    "rank": 1,
                    "cause": "Database connection pool exhaustion",
                    "confidence": "high",
                    "evidence": ["QueuePool limit of size 20 overflow 10 reached"],
                    "explanation": "Slow queries saturated all 30 connections.",
                }
            ],
            "suggested_next_steps": [
                {
                    "step": "Inspect active queries in pg_stat_activity",
                    "reason": "Identify slow or blocked queries holding pool slots",
                    "priority": "high",
                }
            ],
            "missing_information": ["PostgreSQL max_connections configuration"],
        }
        return f"```json\n{json.dumps(payload)}\n```"


class MockBadJsonProvider(BaseLLMProvider):
    provider_name = "gemini"
    model_name = "mock-gemini"

    async def generate_json(self, system_prompt: str, user_prompt: str) -> str:
        return "Not JSON at all!"


class MockRateLimitProvider(BaseLLMProvider):
    provider_name = "gemini"
    model_name = "mock-gemini"

    async def generate_json(self, system_prompt: str, user_prompt: str) -> str:
        raise LLMProviderError("Gemini API rate limit exceeded (HTTP 429). Please retry shortly.")


def test_extract_json_object_handles_fences():
    raw = '```json\n{"incident_summary": "ok"}\n```'
    assert _extract_json_object(raw) == {"incident_summary": "ok"}


@pytest.mark.asyncio
async def test_analyze_with_llm_unconfigured_returns_honest_status(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "")
    monkeypatch.setenv("OPENAI_API_KEY", "")
    s = Settings()
    prep = preprocess_logs("2026-10-12 10:00:00 ERROR [api] Something failed")
    analysis, status = await analyze_with_llm(prep, s)
    assert analysis is None
    assert status.status == "unconfigured"
    assert "not configured" in (status.error_message or "").lower()


@pytest.mark.asyncio
async def test_analyze_with_llm_validates_structured_json():
    s = Settings()
    prep = preprocess_logs("2026-10-12 10:00:00 ERROR [checkout-api] QueuePool limit reached")
    analysis, status = await analyze_with_llm(prep, s, provider_override=MockSuccessProvider())
    assert status.status == "completed"
    assert analysis is not None
    assert analysis.severity == "Critical"
    assert analysis.root_cause_hypotheses[0].confidence == "High"


@pytest.mark.asyncio
async def test_analyze_with_llm_handles_bad_json_and_rate_limit():
    s = Settings()
    prep = preprocess_logs("2026-10-12 10:00:00 ERROR [checkout-api] QueuePool limit reached")

    analysis1, status1 = await analyze_with_llm(prep, s, provider_override=MockBadJsonProvider())
    assert analysis1 is None
    assert status1.status == "error"

    analysis2, status2 = await analyze_with_llm(prep, s, provider_override=MockRateLimitProvider())
    assert analysis2 is None
    assert status2.status == "error"
    assert "429" in (status2.error_message or "")


def test_analyze_endpoint_without_key_returns_preprocessing_and_unconfigured(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "")
    monkeypatch.setenv("OPENAI_API_KEY", "")
    res = client.post(
        "/api/analyze",
        json={
            "raw_logs": "2026-10-12 10:00:00 ERROR [db] Connection timeout\n2026-10-12 10:00:02 ERROR [db] Connection timeout",
            "service_type": "database",
            "time_window": "all",
            "top_n": 5,
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["preprocessing"]["total_errors"] == 2
    assert body["token_metrics"]["raw_tokens"] > 0
    assert body["ai_analysis"] is None
    assert body["ai_status"]["status"] == "unconfigured"
