from typing import Tuple

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware

from analyzer import analyze_with_llm
from config import get_settings
from preprocessor import preprocess_logs
from samples import load_sample_scenarios
from schemas import (
    AnalyzeJsonRequest,
    AnalyzeResponse,
    HealthResponse,
    PreprocessResponse,
    SampleScenario,
    ServiceType,
    TimeWindow,
)
from token_counter import measure_token_savings

settings = get_settings()

app = FastAPI(
    title="Incident Log Analyzer API",
    description="AI-Powered Root Cause Detection and Log Compression for On-Call Engineers",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

ALLOWED_EXTENSIONS = {".log", ".txt"}


async def _extract_input_payload(request: Request) -> Tuple[str, ServiceType, TimeWindow, int]:
    """Safely parse either application/json or multipart/form-data (.log/.txt upload)."""
    current = get_settings()
    content_type = (request.headers.get("content-type") or "").lower()

    if "multipart/form-data" in content_type:
        form = await request.form()
        service_type = str(form.get("service_type") or "auto")
        time_window = str(form.get("time_window") or "all")
        try:
            top_n = int(form.get("top_n") or 10)
        except ValueError as exc:
            raise HTTPException(status_code=422, detail="top_n must be an integer between 1 and 50.") from exc

        upload = form.get("file")
        raw_logs = ""
        if upload is not None and hasattr(upload, "read"):
            filename = (getattr(upload, "filename", "") or "").lower()
            if not any(filename.endswith(ext) for ext in ALLOWED_EXTENSIONS):
                raise HTTPException(
                    status_code=400,
                    detail="Unsupported file type. Only .log and .txt files are allowed.",
                )
            content_bytes = await upload.read()
            if len(content_bytes) > current.max_log_bytes:
                raise HTTPException(
                    status_code=413,
                    detail=f"Uploaded file exceeds maximum allowed size of {current.max_log_bytes} bytes.",
                )
            raw_logs = content_bytes.decode("utf-8", errors="replace")
        else:
            raw_logs = str(form.get("raw_logs") or "")
    else:
        try:
            body = await request.json()
        except Exception as exc:
            raise HTTPException(status_code=400, detail="Invalid JSON request body.") from exc
        parsed = AnalyzeJsonRequest(**body)
        raw_logs = parsed.raw_logs
        service_type = parsed.service_type
        time_window = parsed.time_window
        top_n = parsed.top_n

    if not raw_logs or not raw_logs.strip():
        raise HTTPException(status_code=400, detail="Log input is empty. Paste logs or upload a .log/.txt file.")

    if len(raw_logs.encode("utf-8")) > current.max_log_bytes:
        raise HTTPException(
            status_code=413,
            detail=f"Log payload exceeds maximum allowed size of {current.max_log_bytes} bytes.",
        )

    if service_type not in {"auto", "nginx", "python", "database", "nodejs", "generic"}:
        raise HTTPException(status_code=422, detail=f"Invalid service_type: {service_type}")
    if time_window not in {"1h", "6h", "24h", "all"}:
        raise HTTPException(status_code=422, detail=f"Invalid time_window: {time_window}")
    if not (1 <= top_n <= 50):
        raise HTTPException(status_code=422, detail="top_n must be between 1 and 50.")

    return raw_logs, service_type, time_window, top_n  # type: ignore[return-value]


@app.get("/api/health", response_model=HealthResponse)
async def health_check() -> HealthResponse:
    current = get_settings()
    return HealthResponse(
        status="ok",
        service="incident-log-analyzer",
        llm_configured=current.is_llm_configured,
        llm_provider=current.llm_provider,
        llm_model=current.active_model,
        max_log_bytes=current.max_log_bytes,
    )


@app.get("/api/samples", response_model=list[SampleScenario])
async def get_samples() -> list[SampleScenario]:
    return load_sample_scenarios()


@app.post("/api/preprocess", response_model=PreprocessResponse)
async def preprocess_endpoint(request: Request) -> PreprocessResponse:
    raw_logs, service_type, time_window, top_n = await _extract_input_payload(request)
    current = get_settings()
    prep = preprocess_logs(
        raw_logs=raw_logs,
        service_type=service_type,
        time_window=time_window,
        top_n=top_n,
    )
    tokens = measure_token_savings(
        raw_logs=raw_logs,
        compressed_summary=prep.compressed_summary,
        provider=current.llm_provider,
    )
    return PreprocessResponse(preprocessing=prep, token_metrics=tokens)


@app.post("/api/analyze", response_model=AnalyzeResponse)
async def analyze_endpoint(request: Request) -> AnalyzeResponse:
    raw_logs, service_type, time_window, top_n = await _extract_input_payload(request)
    current = get_settings()

    prep = preprocess_logs(
        raw_logs=raw_logs,
        service_type=service_type,
        time_window=time_window,
        top_n=top_n,
    )
    tokens = measure_token_savings(
        raw_logs=raw_logs,
        compressed_summary=prep.compressed_summary,
        provider=current.llm_provider,
    )
    ai_analysis, ai_status = await analyze_with_llm(prep, current)

    return AnalyzeResponse(
        preprocessing=prep,
        token_metrics=tokens,
        ai_analysis=ai_analysis,
        ai_status=ai_status,
    )
