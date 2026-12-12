"""
End-to-end evaluation harness for the three planted root-cause incident scenarios.
Runs:
1. Full preprocessing pipeline
2. Token usage & compression measurement
3. Live LLM root-cause analysis (if GEMINI_API_KEY / OPENAI_API_KEY is configured)
4. Verifies whether the leading root-cause hypothesis matches the planted cause
"""
import asyncio
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from analyzer import analyze_with_llm
from config import get_settings
from preprocessor import preprocess_logs
from samples import load_sample_scenarios
from token_counter import measure_token_savings

EXPECTED_KEYWORDS = {
    "db-pool-exhaustion": ["pool", "connection", "exhaust", "timeout", "database"],
    "python-missing-env": ["environment variable", "payment_webhook_secret", "keyerror", "config", "missing"],
    "nginx-backend-502-504": ["backend", "upstream", "unavailable", "refused", "timeout", "502"],
}


async def run_evaluation() -> None:
    settings = get_settings()
    scenarios = load_sample_scenarios()
    results = []

    print(f"LLM Provider: {settings.llm_provider} | Model: {settings.active_model} | Key configured: {settings.is_llm_configured}")
    print("-" * 80)

    for sc in scenarios:
        prep = preprocess_logs(sc.content, service_type="auto", top_n=10)
        tokens = measure_token_savings(sc.content, prep.compressed_summary, provider=settings.llm_provider)
        ai_analysis, ai_status = await analyze_with_llm(prep, settings)

        leading_cause = None
        matched = None
        if ai_analysis and ai_analysis.root_cause_hypotheses:
            leading_cause = ai_analysis.root_cause_hypotheses[0].cause
            cause_lower = leading_cause.lower()
            matched = any(kw in cause_lower for kw in EXPECTED_KEYWORDS[sc.id])

        entry = {
            "scenario_id": sc.id,
            "planted_root_cause": sc.planted_root_cause,
            "detected_service": prep.detected_service,
            "total_lines": prep.total_lines,
            "total_errors": prep.total_errors,
            "unique_error_patterns": prep.unique_error_patterns,
            "raw_tokens": tokens.raw_tokens,
            "compressed_tokens": tokens.compressed_tokens,
            "token_reduction_pct": tokens.token_reduction_percentage,
            "ai_status": ai_status.status,
            "ai_latency_ms": ai_status.latency_ms,
            "ai_error": ai_status.error_message,
            "leading_hypothesis": leading_cause,
            "leading_confidence": ai_analysis.root_cause_hypotheses[0].confidence if (ai_analysis and ai_analysis.root_cause_hypotheses) else None,
            "matches_planted_cause": matched,
        }
        results.append(entry)
        print(json.dumps(entry, indent=2))

    print("-" * 80)


if __name__ == "__main__":
    asyncio.run(run_evaluation())
