import {
  AnalyzeResponse,
  HealthResponse,
  PreprocessResponse,
  SampleScenario,
  ServiceType,
  TimeWindow,
} from "./types";

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ||
  "http://localhost:8000";

async function parseErrorResponse(res: Response): Promise<string> {
  try {
    const data = await res.json();
    if (typeof data?.detail === "string") return data.detail;
    if (Array.isArray(data?.detail)) {
      return data.detail.map((d: { msg?: string }) => d.msg || JSON.stringify(d)).join("; ");
    }
    return JSON.stringify(data);
  } catch {
    return `HTTP ${res.status}: ${res.statusText || "Request failed"}`;
  }
}

export async function fetchHealth(): Promise<HealthResponse> {
  const res = await fetch(`${API_BASE}/api/health`, { cache: "no-store" });
  if (!res.ok) throw new Error(await parseErrorResponse(res));
  return res.json();
}

export async function fetchSamples(): Promise<SampleScenario[]> {
  const res = await fetch(`${API_BASE}/api/samples`, { cache: "no-store" });
  if (!res.ok) throw new Error(await parseErrorResponse(res));
  return res.json();
}

export interface AnalyzeParams {
  rawLogs?: string;
  file?: File | null;
  serviceType: ServiceType;
  timeWindow: TimeWindow;
  topN: number;
}

function buildRequestBody(params: AnalyzeParams): {
  body: FormData | string;
  headers: Record<string, string>;
} {
  if (params.file) {
    const form = new FormData();
    form.append("file", params.file);
    form.append("service_type", params.serviceType);
    form.append("time_window", params.timeWindow);
    form.append("top_n", String(params.topN));
    return { body: form, headers: {} };
  }
  return {
    body: JSON.stringify({
      raw_logs: params.rawLogs ?? "",
      service_type: params.serviceType,
      time_window: params.timeWindow,
      top_n: params.topN,
    }),
    headers: { "Content-Type": "application/json" },
  };
}

export async function preprocessLogs(params: AnalyzeParams): Promise<PreprocessResponse> {
  const { body, headers } = buildRequestBody(params);
  const res = await fetch(`${API_BASE}/api/preprocess`, {
    method: "POST",
    headers,
    body,
  });
  if (!res.ok) throw new Error(await parseErrorResponse(res));
  return res.json();
}

export async function analyzeIncident(params: AnalyzeParams): Promise<AnalyzeResponse> {
  const { body, headers } = buildRequestBody(params);
  const res = await fetch(`${API_BASE}/api/analyze`, {
    method: "POST",
    headers,
    body,
  });
  if (!res.ok) throw new Error(await parseErrorResponse(res));
  return res.json();
}
