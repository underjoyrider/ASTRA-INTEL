# Incident Log Analyzer – AI-Powered Root Cause Detection for On-Call Engineers

An end-to-end observability and incident triage application that preprocesses noisy production logs, deduplicates recurring failures, preserves multiline stack traces, measures token savings, and uses an LLM to generate a grounded incident timeline, ranked root-cause hypotheses, and safe diagnostic steps.

---

## 1. Project Overview

During production outages, on-call engineers must sift through thousands of repetitive log lines across reverse proxies, application servers, and databases. Sending raw logs directly to an LLM wastes tokens, hits context limits, and obscures signal with noise.

**Incident Log Analyzer** solves this with a two-stage architecture:
1. **Deterministic Log Preprocessing Pipeline (Python)**: Parses multi-format logs, normalizes ephemeral tokens, deduplicates repeating errors, preserves stack traces, computes occurrence counts and first/last timestamps, and produces a compact structured summary.
2. **Grounded SRE AI Analysis (FastAPI + Gemini / OpenAI)**: Sends only the compressed summary to an LLM constrained by strict SRE grounding rules, validates the JSON output with Pydantic, and renders an interactive observability dashboard.

---

## 2. Industry Problem

- **Alert & Log Fatigue**: A single database pool exhaustion or upstream crash generates hundreds of nearly identical error lines per minute, burying the initial warning or traceback.
- **High Mean Time To Recovery (MTTR)**: Manually correlating timestamps across Nginx, Python, and PostgreSQL logs slows down root-cause triage during high-severity outages.
- **LLM Token Bloat**: Passing raw log dumps directly to LLM APIs increases cost and latency while diluting attention across redundant lines.

---

## 3. Project Objectives

- Help on-call engineers immediately answer:
  1. *What happened?*
  2. *When did the incident begin?*
  3. *Which errors occurred most frequently?*
  4. *What is the most likely root cause?*
  5. *How confident is the system based on observed log evidence?*
  6. *What safe diagnostic steps should be investigated next?*
- Achieve measurable input token reduction through deterministic log compression without dropping critical debugging context (stack traces, status codes, environment variable names, or timestamps).
- Operate gracefully without an LLM API key (the entire preprocessing, deduplication, and token measurement pipeline runs locally and independently).

---

## 4. Features

- **Dark Observability Dashboard** (Next.js + Tailwind CSS + Lucide + Recharts) inspired by Datadog, Grafana, and Linear.
- **Dual Input Modes**: Paste raw logs or drag-and-drop / upload `.log` and `.txt` files with size & type validation.
- **Configurable Triage Controls**: Service type (`Auto-detect`, `Nginx`, `Python`, `Database`, `Node.js`, `Generic`), time window (`1h`, `6h`, `24h`, `All`), and `Top N` error patterns.
- **Multi-Format Log Parser**: Supports Nginx access/error logs, Python loggers & multiline tracebacks, PostgreSQL/DB logs, Node.js/JSON structured logs, Syslog, and unstructured fallback lines.
- **Semantic Deduplication & Stack Trace Preservation**: Collapses ephemeral IDs/IPs/durations while preserving HTTP status codes, service names, exception types, and full stack frames.
- **Real Token Savings Measurement**: Measures raw vs. compressed tokens identically with `tiktoken` (`cl100k_base`) and visualizes token reduction.
- **Structured AI Incident Report**:
  - Severity-coded Incident Summary (`Critical` / `High` / `Medium` / `Low`)
  - Collapsible chronological Incident Timeline
  - Ranked Root-Cause Hypotheses with qualitative confidence (`High` / `Medium` / `Low`) and supporting evidence
  - Safe diagnostic Next Steps with priority tags
  - Missing Information gaps
- **Export Reports**: Download full incident reports as **JSON** or **PDF**.
- **3 Built-in Sample Incident Scenarios**: One-click load & run for Database Pool Exhaustion, Python Missing Env Var, and Nginx 502/504 Upstream Failure.

---

## 5. Technology Stack

- **Frontend**: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, Lucide React, Recharts, jsPDF
- **Backend**: Python 3.14, FastAPI, Pydantic v2, Uvicorn, `httpx`, `tiktoken`, `python-dotenv`
- **AI Integration**: Modular async provider layer (`GeminiProvider` via Google Generative Language API, `OpenAIProvider` via OpenAI Chat Completions API)
- **Testing**: `pytest`, `pytest-asyncio`, FastAPI `TestClient`
- **Deployment**: Vercel (frontend) & Render (backend)

---

## 6. System Architecture

```text
User Pastes Logs / Uploads .log or .txt
                │
                ▼
     Next.js Frontend (React)
                │  POST /api/analyze (JSON or multipart/form-data)
                ▼
     FastAPI Backend Validation
                │
                ▼
  ┌─────────────────────────────────────┐
  │   Deterministic Preprocessing       │
  │  1. Multi-format parsing (regex)    │
  │  2. Stack trace extraction          │
  │  3. Time window filtering           │
  │  4. Semantic normalization          │
  │  5. Deduplication & grouping        │
  │  6. First/last timestamp tracking   │
  │  7. Top-N ranking & summary build   │
  └─────────────────────────────────────┘
                │
                ├──► Token Counter (Raw vs Compressed)
                │
                ▼
  ┌─────────────────────────────────────┐
  │   Modular LLM Analyzer (Async)      │
  │  - SRE grounding system prompt      │
  │  - Constrained JSON output          │
  │  - Pydantic schema validation       │
  └─────────────────────────────────────┘
                │
                ▼
     Structured Incident Report (UI + JSON/PDF Export)
```

---

## 7. Log Preprocessing Methodology

Implemented in `backend/log_parser.py` and `backend/preprocessor.py`:
1. **Multiline Reconstruction**: Python `Traceback (most recent call last):` blocks, Node.js `at ...` stack frames, and PostgreSQL `DETAIL:` / `HINT:` lines are attached to their parent error entry and tracked with occurrence counts so stack traces are never lost during deduplication.
2. **Format-Aware Parsing**: Dedicated matchers handle Nginx error logs, Nginx combined access logs, PostgreSQL logs, Python logger lines, JSON structured logs, Syslog, and generic timestamped lines. Unrecognized lines fall back cleanly without crashing.
3. **Time Window Filtering**: Relative to the latest timestamp in the log (`1h`, `6h`, `24h`, or `all`).
4. **Failure Domain Categorization**: Groups errors into `Database & Connection Pool`, `Upstream & Gateway (502/503/504)`, `Configuration & Environment`, `Network & Timeout`, `Resource & Capacity`, `Client / Auth & Rate Limit (4xx)`, `Application Exception`, and `Other Errors`.
5. **Compressed Summary Generation**: Emits a compact digest containing incident overview, category breakdown, top N deduplicated patterns with counts and timestamps, deduplicated stack traces, and key chronological milestones.

---

## 8. Deduplication Algorithm

`normalize_error_message()` normalizes ephemeral per-request noise using targeted regex replacements:
- UUIDs -> `<UUID>`
- Hex addresses -> `<HEX>`
- IPv4/port pairs -> `<IP>`
- Request/trace/correlation IDs & socket FDs -> `<ID>` / `<REQ_ID>` / `<CONN>`
- Variable latencies & byte counts -> `<DURATION>` / `<SIZE>`
- Query string parameters -> `?<QUERY>`

**Semantic Preservation**: Normalization explicitly preserves exception classes (`KeyError`, `OperationalError`), HTTP status codes (`502`, `504`, `500`), environment variable names (`PAYMENT_WEBHOOK_SECRET`), and service names. Deduplication keys combine `(normalized_message, service, http_status)` so distinct failures sharing common words (e.g., database failure vs. Redis failure) are never collapsed together.

---

## 9. LLM Prompt Engineering Approach

Implemented in `backend/prompt.py` and `backend/analyzer.py`:
- Uses an SRE-persona system prompt instructing the model to rely strictly on evidence in the supplied summary, avoid inventing timestamps or services, distinguish facts from hypotheses, rank competing explanations, and recommend read-only diagnostic steps.
- Uses JSON mode (`responseMimeType: "application/json"` with OpenAPI `responseSchema` for Gemini; `response_format: {"type": "json_object"}` for OpenAI) at `temperature: 0.1`.
- Validates responses against `AIIncidentAnalysis` in Pydantic before returning to the frontend.

---

## 10. API Documentation

| Method | Endpoint | Request | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | — | Returns backend health, active LLM provider/model, key status, and max upload bytes. |
| `GET` | `/api/samples` | — | Returns the 3 built-in production incident log scenarios. |
| `POST` | `/api/preprocess` | `application/json` or `multipart/form-data` | Runs preprocessing and token measurement without calling the LLM. |
| `POST` | `/api/analyze` | `application/json` or `multipart/form-data` | Runs preprocessing, token measurement, and LLM root-cause analysis. |

**JSON Request Body (`/api/preprocess`, `/api/analyze`)**:
```json
{
  "raw_logs": "2026-10-12 10:14:03 ERROR [db] ...",
  "service_type": "auto",
  "time_window": "all",
  "top_n": 10
}
```
**Multipart Form Upload**: Fields `file` (`.log` or `.txt`), `service_type`, `time_window`, `top_n`.

---

## 11. Installation Instructions

### Prerequisites
- Python 3.11+ (tested on Python 3.14.3)
- Node.js 20+ and npm (tested on Node v24.19.0 / npm 11.17.0)

### Clone / Navigate
```bash
cd incident-log-analyzer
```

### Backend Setup
```bash
cd backend
python -m venv venv
# Windows:
venv\Scripts\activate
# macOS / Linux:
# source venv/bin/activate
pip install -r requirements.txt
```

### Frontend Setup
```bash
cd ../frontend
npm install
```

---

## 12. Environment Variable Setup

Copy `.env.example` into `backend/.env` and `frontend/.env.example` into `frontend/.env.local`:

**`backend/.env`**:
```env
LLM_PROVIDER=gemini
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-3.5-flash-lite

# Optional OpenAI alternative:
# LLM_PROVIDER=openai
# OPENAI_API_KEY=your_openai_api_key_here
# OPENAI_MODEL=gpt-4o-mini

PORT=8000
CORS_ORIGINS=http://localhost:3000
MAX_LOG_BYTES=5242880
```

**`frontend/.env.local`**:
```env
NEXT_PUBLIC_API_BASE_URL=http://localhost:8000
```

> **Note**: Never commit `.env` files or expose API keys in frontend code. If no API key is configured, preprocessing and token metrics continue to work, and the UI displays an honest configuration prompt.

---

## 13. Running Frontend and Backend Locally

**Terminal 1 – Backend**:
```bash
cd incident-log-analyzer/backend
venv\Scripts\activate   # or source venv/bin/activate
uvicorn main:app --reload --port 8000
```

**Terminal 2 – Frontend**:
```bash
cd incident-log-analyzer/frontend
npm run dev
```

Open `http://localhost:3000` in your browser.

---

## 14. Testing Methodology

1. **Automated Unit & API Tests (`pytest`)**:
   - `tests/test_preprocessing.py`: Tests semantic deduplication, non-over-merging, Python traceback extraction, Nginx log parsing, malformed line resilience, time window filtering, top-N selection, token savings, and `/api/preprocess` input validation.
   - `tests/test_samples_preprocessing.py`: Validates `/api/samples` and preprocessing metrics across all 3 incident scenarios.
   - `tests/test_analyzer.py`: Tests JSON fence extraction, honest unconfigured state, mocked valid AI schema parsing, invalid JSON handling, and rate-limit error handling.
   Run with:
   ```bash
   cd incident-log-analyzer/backend
   pytest -v
   ```
2. **End-to-End Planted Root-Cause Evaluation (`eval_scenarios.py`)**:
   Runs all 3 planted incident scenarios through preprocessing, token counting, and the live LLM API, checking whether the leading hypothesis matches the planted root cause.
   ```bash
   cd incident-log-analyzer/backend
   python eval_scenarios.py
   ```
3. **Frontend Typecheck & Production Build**:
   ```bash
   cd incident-log-analyzer/frontend
   npx tsc --noEmit
   npm run build
   ```

---

## 15. Token Reduction Measurement Methodology

Implemented in `backend/token_counter.py`:
- Both the raw input logs and the compressed summary are tokenized identically using `tiktoken` (`cl100k_base` BPE encoding), with a documented `len(text) / 4` fallback only if `tiktoken` cannot load.
- Reduction formula:
  $$\text{Token Reduction (\%)} = \frac{\text{Raw Tokens} - \text{Compressed Tokens}}{\text{Raw Tokens}} \times 100$$
- When using OpenAI, `cl100k_base` provides exact token counts (`is_exact_provider_tokenizer = true`). When using Gemini, `cl100k_base` serves as a consistent cross-input BPE baseline to measure relative compression accurately (`is_exact_provider_tokenizer = false`, clearly labeled in the UI and API).

---

## 16. Actual Testing Results

### Automated Backend Test Suite
- `pytest -v`: **17/17 tests passed**.

### Live End-to-End Evaluation (`eval_scenarios.py` with `gemini-3.5-flash-lite`)

| Scenario | Lines | Errors | Unique Patterns | Raw Tokens | Compressed Tokens | Token Reduction | Leading Hypothesis (Confidence) | Matches Planted Cause |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- | :---: |
| **1. DB Pool Exhaustion** (`db-pool-exhaustion`) | 61 | 48 | 5 | 3,042 | 1,300 | **57.26%** | *"Database connection pool exhaustion caused by slow queries backing up active requests"* (High) | **Yes** |
| **2. Python Missing Env** (`python-missing-env`) | 80 | 19 | 3 | 1,794 | 991 | **44.76%** | *"Missing deployment environment configuration for PAYMENT_WEBHOOK_SECRET in version v3.8.1"* (High) | **Yes** |
| **3. Nginx 502/504 Failure** (`nginx-backend-502-504`) | 47 | 43 | 10 | 3,348 | 1,649 | **50.75%** | *"Backend application servers crashed or became entirely unresponsive due to resource exhaustion or internal failures."* (High) | **Yes** |

*Note: On larger repetitive production logs (e.g., 60+ identical connection timeouts in `test_token_reduction_on_repetitive_logs`), compression exceeds 60%–85%.*

---

## 17. Deployment Instructions

### Backend on Render
1. Push the repository to GitHub (excluding `.env`).
2. Create a new **Web Service** in Render (or deploy via `render.yaml` Blueprint) pointing to `incident-log-analyzer`:
   - **Root Directory**: `backend`
   - **Build Command**: `pip install -r requirements.txt`
   - **Start Command**: `uvicorn main:app --host 0.0.0.0 --port $PORT`
   - **Health Check Path**: `/api/health`
3. Set environment variables in Render:
   - `LLM_PROVIDER=gemini` (or `openai`)
   - `GEMINI_API_KEY=<your-key>`
   - `GEMINI_MODEL=gemini-3.5-flash-lite`
   - `CORS_ORIGINS=https://your-vercel-app.vercel.app`

### Frontend on Vercel
1. Import the repository into Vercel and set the **Root Directory** to `frontend`.
2. Add the environment variable:
   - `NEXT_PUBLIC_API_BASE_URL=https://your-render-service.onrender.com`
3. Deploy (Vercel auto-detects Next.js `npm run build`).

---

## 18. Limitations and Future Improvements

- **Single-Request Context**: Logs are processed statelessly per request (up to `MAX_LOG_BYTES`, default 5 MB) without persistent database storage; adding optional PostgreSQL/S3 incident history would enable cross-incident trend correlation.
- **Tokenizer Baseline for Gemini**: `tiktoken` (`cl100k_base`) provides an exact OpenAI token count and a consistent relative baseline for Gemini; integrating Google's `countTokens` endpoint would report exact Gemini billing tokens.
- **Log Format Coverage**: Custom proprietary binary or multi-line XML logs fall back to line-level heuristic parsing unless dedicated parser rules are added in `backend/log_parser.py`.
- **Streaming Progress**: Long-running analyses could stream preprocessing metrics first via Server-Sent Events (SSE) before the LLM completes.
