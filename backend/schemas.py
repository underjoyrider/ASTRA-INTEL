from typing import Literal, Optional
from pydantic import BaseModel, Field


ServiceType = Literal["auto", "nginx", "python", "database", "nodejs", "generic"]
TimeWindow = Literal["1h", "6h", "24h", "all"]
SeverityLevel = Literal["Critical", "High", "Medium", "Low"]
ConfidenceLevel = Literal["High", "Medium", "Low"]


class AnalyzeJsonRequest(BaseModel):
    raw_logs: str = Field(..., min_length=1, description="Raw log content to analyze")
    service_type: ServiceType = Field(default="auto", description="Target service log format")
    time_window: TimeWindow = Field(default="all", description="Time window filter relative to latest log timestamp")
    top_n: int = Field(default=10, ge=1, le=50, description="Number of top unique error patterns to include")


class ErrorCategoryStat(BaseModel):
    category: str
    count: int
    percentage: float


class ErrorPattern(BaseModel):
    pattern_id: str
    pattern: str
    sample_message: str
    count: int
    first_occurrence: Optional[str] = None
    last_occurrence: Optional[str] = None
    severity: str
    category: str
    service: Optional[str] = None
    http_status: Optional[int] = None
    request_ids: list[str] = Field(default_factory=list)
    sample_stack_trace: Optional[str] = None


class StackTraceInfo(BaseModel):
    exception_type: str
    exception_message: str
    timestamp: Optional[str] = None
    service: Optional[str] = None
    frames: list[str] = Field(default_factory=list)
    raw_trace: str
    occurrence_count: int = 1


class ChronologicalEvent(BaseModel):
    timestamp: Optional[str] = None
    level: str
    service: Optional[str] = None
    message: str
    http_status: Optional[int] = None
    request_id: Optional[str] = None


class PreprocessingResult(BaseModel):
    detected_service: str
    service_type_requested: str
    time_window: str
    top_n: int
    total_lines: int
    parsed_lines: int
    unparsed_lines: int
    filtered_out_lines: int = 0
    total_errors: int
    total_warnings: int
    total_info: int
    unique_error_patterns: int
    incident_start_time: Optional[str] = None
    incident_end_time: Optional[str] = None
    affected_services: list[str] = Field(default_factory=list)
    error_categories: list[ErrorCategoryStat] = Field(default_factory=list)
    top_patterns: list[ErrorPattern] = Field(default_factory=list)
    stack_traces: list[StackTraceInfo] = Field(default_factory=list)
    chronological_events: list[ChronologicalEvent] = Field(default_factory=list)
    compressed_summary: str


class TokenMetrics(BaseModel):
    raw_chars: int
    compressed_chars: int
    raw_bytes: int
    compressed_bytes: int
    raw_tokens: int
    compressed_tokens: int
    token_reduction_percentage: float
    tokenizer_name: str
    is_exact_provider_tokenizer: bool
    methodology_note: str


class TimelineEvent(BaseModel):
    timestamp: str
    event: str
    severity: str
    related_error: str


class RootCauseHypothesis(BaseModel):
    rank: int = Field(..., ge=1)
    cause: str
    confidence: ConfidenceLevel
    evidence: list[str] = Field(default_factory=list)
    explanation: str


class SuggestedStep(BaseModel):
    step: str
    reason: str
    priority: ConfidenceLevel


class AIIncidentAnalysis(BaseModel):
    incident_summary: str
    severity: SeverityLevel
    affected_services: list[str] = Field(default_factory=list)
    timeline: list[TimelineEvent] = Field(default_factory=list)
    root_cause_hypotheses: list[RootCauseHypothesis] = Field(default_factory=list)
    suggested_next_steps: list[SuggestedStep] = Field(default_factory=list)
    missing_information: list[str] = Field(default_factory=list)


class AIStatus(BaseModel):
    status: Literal["completed", "unconfigured", "error", "skipped"]
    provider: Optional[str] = None
    model: Optional[str] = None
    latency_ms: Optional[int] = None
    error_message: Optional[str] = None


class PreprocessResponse(BaseModel):
    preprocessing: PreprocessingResult
    token_metrics: TokenMetrics


class AnalyzeResponse(BaseModel):
    preprocessing: PreprocessingResult
    token_metrics: TokenMetrics
    ai_analysis: Optional[AIIncidentAnalysis] = None
    ai_status: AIStatus


class HealthResponse(BaseModel):
    status: str
    service: str
    llm_configured: bool
    llm_provider: str
    llm_model: str
    max_log_bytes: int


class SampleScenario(BaseModel):
    id: str
    title: str
    service_type: ServiceType
    description: str
    planted_root_cause: str
    line_count: int
    content: str
