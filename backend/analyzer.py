from __future__ import annotations

import json
import re
import time
from abc import ABC, abstractmethod
from typing import Any, Optional, Tuple

import httpx
from pydantic import ValidationError

from config import Settings
from prompt import SRE_SYSTEM_PROMPT, build_user_prompt
from schemas import AIIncidentAnalysis, AIStatus, PreprocessingResult


class LLMProviderError(Exception):
    """Raised when an upstream LLM API call fails or returns unusable output."""


class BaseLLMProvider(ABC):
    provider_name: str
    model_name: str

    @abstractmethod
    async def generate_json(self, system_prompt: str, user_prompt: str) -> str:
        """Send prompts to the configured LLM API and return the raw text response."""


class GeminiProvider(BaseLLMProvider):
    _RESPONSE_SCHEMA: dict[str, Any] = {
        "type": "OBJECT",
        "required": [
            "incident_summary",
            "severity",
            "affected_services",
            "timeline",
            "root_cause_hypotheses",
            "suggested_next_steps",
            "missing_information",
        ],
        "properties": {
            "incident_summary": {"type": "STRING"},
            "severity": {"type": "STRING", "enum": ["Critical", "High", "Medium", "Low"]},
            "affected_services": {"type": "ARRAY", "items": {"type": "STRING"}},
            "timeline": {
                "type": "ARRAY",
                "items": {
                    "type": "OBJECT",
                    "required": ["timestamp", "event", "severity", "related_error"],
                    "properties": {
                        "timestamp": {"type": "STRING"},
                        "event": {"type": "STRING"},
                        "severity": {"type": "STRING"},
                        "related_error": {"type": "STRING"},
                    },
                },
            },
            "root_cause_hypotheses": {
                "type": "ARRAY",
                "items": {
                    "type": "OBJECT",
                    "required": ["rank", "cause", "confidence", "evidence", "explanation"],
                    "properties": {
                        "rank": {"type": "INTEGER"},
                        "cause": {"type": "STRING"},
                        "confidence": {"type": "STRING", "enum": ["High", "Medium", "Low"]},
                        "evidence": {"type": "ARRAY", "items": {"type": "STRING"}},
                        "explanation": {"type": "STRING"},
                    },
                },
            },
            "suggested_next_steps": {
                "type": "ARRAY",
                "items": {
                    "type": "OBJECT",
                    "required": ["step", "reason", "priority"],
                    "properties": {
                        "step": {"type": "STRING"},
                        "reason": {"type": "STRING"},
                        "priority": {"type": "STRING", "enum": ["High", "Medium", "Low"]},
                    },
                },
            },
            "missing_information": {"type": "ARRAY", "items": {"type": "STRING"}},
        },
    }

    def __init__(self, api_key: str, model: str = "gemini-3.5-flash-lite", timeout_s: float = 45.0) -> None:
        self.provider_name = "gemini"
        self.model_name = model
        self._api_key = api_key
        self._timeout_s = timeout_s

    async def generate_json(self, system_prompt: str, user_prompt: str) -> str:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{self.model_name}:generateContent"
        payload = {
            "systemInstruction": {"parts": [{"text": system_prompt}]},
            "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
            "generationConfig": {
                "temperature": 0.1,
                "responseMimeType": "application/json",
                "responseSchema": self._RESPONSE_SCHEMA,
            },
        }
        headers = {
            "Content-Type": "application/json",
            "x-goog-api-key": self._api_key,
        }

        try:
            async with httpx.AsyncClient(timeout=self._timeout_s) as client:
                resp = await client.post(url, json=payload, headers=headers)
        except httpx.TimeoutException as exc:
            raise LLMProviderError(f"Gemini API request timed out after {self._timeout_s}s.") from exc
        except httpx.RequestError as exc:
            raise LLMProviderError(f"Network error contacting Gemini API: {exc.__class__.__name__}") from exc

        if resp.status_code == 429:
            raise LLMProviderError("Gemini API rate limit exceeded (HTTP 429). Please retry shortly.")
        if resp.status_code in {401, 403}:
            raise LLMProviderError("Gemini API authentication failed (HTTP 401/403). Verify GEMINI_API_KEY.")
        if resp.status_code >= 400:
            detail = _safe_extract_api_error(resp)
            raise LLMProviderError(f"Gemini API returned HTTP {resp.status_code}: {detail}")

        try:
            data = resp.json()
            candidates = data.get("candidates") or []
            if not candidates:
                raise LLMProviderError("Gemini API returned no candidates.")
            parts = candidates[0].get("content", {}).get("parts", [])
            text = "".join(p.get("text", "") for p in parts if isinstance(p, dict)).strip()
            if not text:
                raise LLMProviderError("Gemini API returned an empty response body.")
            return text
        except LLMProviderError:
            raise
        except Exception as exc:
            raise LLMProviderError("Failed to parse Gemini API response envelope.") from exc


class OpenAIProvider(BaseLLMProvider):
    def __init__(self, api_key: str, model: str = "gpt-4o-mini", timeout_s: float = 45.0) -> None:
        self.provider_name = "openai"
        self.model_name = model
        self._api_key = api_key
        self._timeout_s = timeout_s

    async def generate_json(self, system_prompt: str, user_prompt: str) -> str:
        url = "https://api.openai.com/v1/chat/completions"
        payload = {
            "model": self.model_name,
            "temperature": 0.1,
            "response_format": {"type": "json_object"},
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
        }
        headers = {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {self._api_key}",
        }

        try:
            async with httpx.AsyncClient(timeout=self._timeout_s) as client:
                resp = await client.post(url, json=payload, headers=headers)
        except httpx.TimeoutException as exc:
            raise LLMProviderError(f"OpenAI API request timed out after {self._timeout_s}s.") from exc
        except httpx.RequestError as exc:
            raise LLMProviderError(f"Network error contacting OpenAI API: {exc.__class__.__name__}") from exc

        if resp.status_code == 429:
            raise LLMProviderError("OpenAI API rate limit exceeded (HTTP 429). Please retry shortly.")
        if resp.status_code in {401, 403}:
            raise LLMProviderError("OpenAI API authentication failed (HTTP 401/403). Verify OPENAI_API_KEY.")
        if resp.status_code >= 400:
            detail = _safe_extract_api_error(resp)
            raise LLMProviderError(f"OpenAI API returned HTTP {resp.status_code}: {detail}")

        try:
            data = resp.json()
            choices = data.get("choices") or []
            if not choices:
                raise LLMProviderError("OpenAI API returned no choices.")
            text = (choices[0].get("message", {}).get("content") or "").strip()
            if not text:
                raise LLMProviderError("OpenAI API returned an empty message.")
            return text
        except LLMProviderError:
            raise
        except Exception as exc:
            raise LLMProviderError("Failed to parse OpenAI API response envelope.") from exc


def _safe_extract_api_error(resp: httpx.Response) -> str:
    try:
        body = resp.json()
        err = body.get("error")
        if isinstance(err, dict):
            return str(err.get("message") or err.get("status") or "Upstream error")[:200]
        return str(body)[:200]
    except Exception:
        return (resp.text or "Upstream error")[:200]


def _extract_json_object(raw_text: str) -> dict[str, Any]:
    cleaned = raw_text.strip()
    # Strip optional ```json ... ``` markdown fences
    fence_match = re.search(r"```(?:json)?\s*([\s\S]*?)```", cleaned, re.IGNORECASE)
    if fence_match:
        cleaned = fence_match.group(1).strip()

    try:
        parsed = json.loads(cleaned)
        if isinstance(parsed, dict):
            return parsed
    except json.JSONDecodeError:
        pass

    # Attempt brace extraction if text precedes/follows JSON
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start != -1 and end > start:
        try:
            parsed = json.loads(cleaned[start : end + 1])
            if isinstance(parsed, dict):
                return parsed
        except json.JSONDecodeError as exc:
            raise LLMProviderError("LLM returned invalid JSON that could not be parsed.") from exc

    raise LLMProviderError("LLM response did not contain a valid JSON object.")


def _normalize_ai_payload(data: dict[str, Any]) -> dict[str, Any]:
    """Normalize minor casing differences and null optional strings before Pydantic validation."""
    out = dict(data)
    if isinstance(out.get("severity"), str):
        sev_map = {"critical": "Critical", "high": "High", "medium": "Medium", "low": "Low"}
        out["severity"] = sev_map.get(out["severity"].strip().lower(), out["severity"])

    if isinstance(out.get("timeline"), list):
        for ev in out["timeline"]:
            if isinstance(ev, dict):
                if ev.get("timestamp") is None:
                    ev["timestamp"] = ""
                if ev.get("related_error") is None:
                    ev["related_error"] = ""
                if ev.get("severity") is None:
                    ev["severity"] = "INFO"

    conf_map = {"high": "High", "medium": "Medium", "low": "Low"}
    if isinstance(out.get("root_cause_hypotheses"), list):
        for idx, hyp in enumerate(out["root_cause_hypotheses"], start=1):
            if isinstance(hyp, dict):
                hyp.setdefault("rank", idx)
                if isinstance(hyp.get("confidence"), str):
                    hyp["confidence"] = conf_map.get(hyp["confidence"].strip().lower(), hyp["confidence"])
                if isinstance(hyp.get("evidence"), list):
                    hyp["evidence"] = [str(x) for x in hyp["evidence"] if x is not None]

    if isinstance(out.get("suggested_next_steps"), list):
        for step in out["suggested_next_steps"]:
            if isinstance(step, dict) and isinstance(step.get("priority"), str):
                step["priority"] = conf_map.get(step["priority"].strip().lower(), step["priority"])
    return out


def get_llm_provider(settings: Settings) -> Optional[BaseLLMProvider]:
    if not settings.is_llm_configured:
        return None
    if settings.llm_provider == "openai":
        return OpenAIProvider(api_key=settings.openai_api_key, model=settings.openai_model)
    return GeminiProvider(api_key=settings.gemini_api_key, model=settings.gemini_model)


async def analyze_with_llm(
    preprocessing: PreprocessingResult,
    settings: Settings,
    provider_override: Optional[BaseLLMProvider] = None,
) -> Tuple[Optional[AIIncidentAnalysis], AIStatus]:
    provider = provider_override or get_llm_provider(settings)
    if provider is None:
        return None, AIStatus(
            status="unconfigured",
            provider=settings.llm_provider,
            model=settings.active_model,
            error_message=(
                f"LLM API key is not configured for provider '{settings.llm_provider}'. "
                "Set GEMINI_API_KEY (or OPENAI_API_KEY with LLM_PROVIDER=openai) in backend/.env to enable AI root cause analysis."
            ),
        )

    user_prompt = build_user_prompt(preprocessing)
    t0 = time.perf_counter()
    try:
        raw_output = await provider.generate_json(SRE_SYSTEM_PROMPT, user_prompt)
        parsed_dict = _normalize_ai_payload(_extract_json_object(raw_output))
        validated = AIIncidentAnalysis.model_validate(parsed_dict)
        elapsed_ms = int((time.perf_counter() - t0) * 1000)
        return validated, AIStatus(
            status="completed",
            provider=provider.provider_name,
            model=provider.model_name,
            latency_ms=elapsed_ms,
        )
    except ValidationError as exc:
        elapsed_ms = int((time.perf_counter() - t0) * 1000)
        return None, AIStatus(
            status="error",
            provider=provider.provider_name,
            model=provider.model_name,
            latency_ms=elapsed_ms,
            error_message=f"LLM output failed schema validation: {exc.errors()[0].get('msg', 'invalid schema')}",
        )
    except LLMProviderError as exc:
        elapsed_ms = int((time.perf_counter() - t0) * 1000)
        return None, AIStatus(
            status="error",
            provider=provider.provider_name,
            model=provider.model_name,
            latency_ms=elapsed_ms,
            error_message=str(exc),
        )
    except Exception as exc:
        elapsed_ms = int((time.perf_counter() - t0) * 1000)
        return None, AIStatus(
            status="error",
            provider=provider.provider_name,
            model=provider.model_name,
            latency_ms=elapsed_ms,
            error_message=f"Unexpected AI analysis failure: {exc.__class__.__name__}",
        )
