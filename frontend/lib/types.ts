export type ServiceType = "auto" | "nginx" | "python" | "database" | "nodejs" | "generic";
export type TimeWindow = "1h" | "6h" | "24h" | "all";
export type SeverityLevel = "Critical" | "High" | "Medium" | "Low";
export type ConfidenceLevel = "High" | "Medium" | "Low";

export interface ErrorCategoryStat {
  category: string;
  count: number;
  percentage: number;
}

export interface ErrorPattern {
  pattern_id: string;
  pattern: string;
  sample_message: string;
  count: number;
  first_occurrence: string | null;
  last_occurrence: string | null;
  severity: string;
  category: string;
  service: string | null;
  http_status: number | null;
  request_ids: string[];
  sample_stack_trace: string | null;
}

export interface StackTraceInfo {
  exception_type: string;
  exception_message: string;
  timestamp: string | null;
  service: string | null;
  frames: string[];
  raw_trace: string;
  occurrence_count: number;
}

export interface ChronologicalEvent {
  timestamp: string | null;
  level: string;
  service: string | null;
  message: string;
  http_status: number | null;
  request_id: string | null;
}

export interface PreprocessingResult {
  detected_service: string;
  service_type_requested: string;
  time_window: string;
  top_n: number;
  total_lines: number;
  parsed_lines: number;
  unparsed_lines: number;
  filtered_out_lines: number;
  total_errors: number;
  total_warnings: number;
  total_info: number;
  unique_error_patterns: number;
  incident_start_time: string | null;
  incident_end_time: string | null;
  affected_services: string[];
  error_categories: ErrorCategoryStat[];
  top_patterns: ErrorPattern[];
  stack_traces: StackTraceInfo[];
  chronological_events: ChronologicalEvent[];
  compressed_summary: string;
}

export interface TokenMetrics {
  raw_chars: number;
  compressed_chars: number;
  raw_bytes: number;
  compressed_bytes: number;
  raw_tokens: number;
  compressed_tokens: number;
  token_reduction_percentage: number;
  tokenizer_name: string;
  is_exact_provider_tokenizer: boolean;
  methodology_note: string;
}

export interface TimelineEvent {
  timestamp: string;
  event: string;
  severity: string;
  related_error: string;
}

export interface RootCauseHypothesis {
  rank: number;
  cause: string;
  confidence: ConfidenceLevel;
  evidence: string[];
  explanation: string;
}

export interface SuggestedStep {
  step: string;
  reason: string;
  priority: ConfidenceLevel;
}

export interface AIIncidentAnalysis {
  incident_summary: string;
  severity: SeverityLevel;
  affected_services: string[];
  timeline: TimelineEvent[];
  root_cause_hypotheses: RootCauseHypothesis[];
  suggested_next_steps: SuggestedStep[];
  missing_information: string[];
}

export interface AIStatus {
  status: "completed" | "unconfigured" | "error" | "skipped";
  provider: string | null;
  model: string | null;
  latency_ms: number | null;
  error_message: string | null;
}

export interface AnalyzeResponse {
  preprocessing: PreprocessingResult;
  token_metrics: TokenMetrics;
  ai_analysis: AIIncidentAnalysis | null;
  ai_status: AIStatus;
}

export interface PreprocessResponse {
  preprocessing: PreprocessingResult;
  token_metrics: TokenMetrics;
}

export interface HealthResponse {
  status: string;
  service: string;
  llm_configured: boolean;
  llm_provider: string;
  llm_model: string;
  max_log_bytes: number;
}

export interface SampleScenario {
  id: string;
  title: string;
  service_type: ServiceType;
  description: string;
  planted_root_cause: string;
  line_count: number;
  content: string;
}
