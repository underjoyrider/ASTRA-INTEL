from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Optional


@dataclass
class ParsedLogEntry:
    line_number: int
    raw_line: str
    timestamp: Optional[datetime] = None
    timestamp_str: Optional[str] = None
    level: str = "INFO"
    service: Optional[str] = None
    message: str = ""
    http_status: Optional[int] = None
    request_id: Optional[str] = None
    source_component: Optional[str] = None
    stack_trace: Optional[str] = None
    exception_type: Optional[str] = None
    exception_message: Optional[str] = None
    stack_frames: list[str] = field(default_factory=list)
    log_format: str = "generic"
    parsed: bool = True


# Timestamp regex patterns
_ISO_TS_RE = re.compile(
    r"(?P<ts>\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:[.,]\d{1,6})?(?:Z|[+-]\d{2}:?\d{2})?)"
)
_NGINX_ERR_TS_RE = re.compile(
    r"^(?P<ts>\d{4}/\d{2}/\d{2}\s+\d{2}:\d{2}:\d{2})\s+\[(?P<level>emerg|alert|crit|error|warn|notice|info|debug)\]\s+(?P<pid>\d+#\d+):\s*(?P<conn>\*\d+\s+)?(?P<msg>.*)$",
    re.IGNORECASE,
)
_NGINX_ACCESS_RE = re.compile(
    r'^(?P<ip>\S+)\s+\S+\s+(?P<user>\S+)\s+\[(?P<ts>\d{2}/[A-Za-z]{3}/\d{4}:\d{2}:\d{2}:\d{2}(?:\s+[+-]\d{4})?)\]\s+"(?P<method>[A-Z]+)\s+(?P<path>\S+)(?:\s+HTTP/[\d.]+)?"\s+(?P<status>\d{3})\s+(?P<bytes>\d+|-)(?:\s+"(?P<referer>[^"]*)")?(?:\s+"(?P<ua>[^"]*)")?(?P<rest>.*)$'
)
_POSTGRES_RE = re.compile(
    r"^(?P<ts>\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:\s+[A-Z]{2,5})?)\s+\[(?P<pid>\d+)\]\s+(?:(?P<user>\S+)@(?P<db>\S+)\s+)?(?P<level>PANIC|FATAL|ERROR|WARNING|NOTICE|LOG|INFO|DEBUG):\s+(?P<msg>.*)$",
    re.IGNORECASE,
)
_SYSLOG_TS_RE = re.compile(
    r"^(?P<ts>[A-Z][a-z]{2}\s+\d{1,2}\s+\d{2}:\d{2}:\d{2})\s+(?P<host>\S+)\s+(?P<proc>[^\[:\s]+)(?:\[\d+\])?:\s+(?P<msg>.*)$"
)
_TIME_ONLY_RE = re.compile(r"^(?P<ts>\d{2}:\d{2}:\d{2}(?:[.,]\d{1,6})?)\b")

_LEVEL_RE = re.compile(
    r"\b(?P<level>CRITICAL|FATAL|PANIC|ERROR|ERR|WARN(?:ING)?|INFO|DEBUG|NOTICE|ALERT|CRIT|EMERG)\b",
    re.IGNORECASE,
)
_HTTP_STATUS_RE = re.compile(
    r'(?:status[=:\s]+|"[^"]+"\s+)(?P<status>[1-5]\d{2})\b|\bHTTP/\d\.\d"\s+(?P<status2>[1-5]\d{2})\b'
)
_REQ_ID_RE = re.compile(
    r"(?:request_id|req_id|trace_id|correlation_id|x-request-id)[=:\s]+(?P<id>[A-Za-z0-9_.\-]+)|\[(?P<id2>req[-_][A-Za-z0-9]+)\]",
    re.IGNORECASE,
)
_SERVICE_KV_RE = re.compile(
    r"(?:service|app|svc|container)[=:\s]+(?P<svc>[A-Za-z0-9_.\-]+)",
    re.IGNORECASE,
)
_BRACKET_SVC_RE = re.compile(
    r"\[(?P<svc>[a-zA-Z][a-zA-Z0-9_.\-]{1,32})\]"
)
_PY_LOGGER_RE = re.compile(
    r"^(?P<ts>\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:[.,]\d{1,6})?(?:Z|[+-]\d{2}:?\d{2})?)\s+\[?(?P<level>CRITICAL|FATAL|ERROR|WARNING|WARN|INFO|DEBUG)\]?\s+(?P<component>[a-zA-Z0-9_.\-/]+)(?:\[(?P<svc>[^\]]+)\])?[:\-\s]+(?P<msg>.*)$"
)
_COLON_PREFIX_RE = re.compile(
    r"^(?P<level>CRITICAL|FATAL|ERROR|WARNING|WARN|INFO|DEBUG)\s*[:\-]\s*(?P<msg>.*)$",
    re.IGNORECASE,
)

# Multiline trace detectors
_PY_TRACEBACK_START_RE = re.compile(r"^\s*Traceback \(most recent call last\):\s*$")
_PY_FRAME_RE = re.compile(r'^\s+File "([^"]+)", line (\d+), in (.+)$')
_PY_EXC_LINE_RE = re.compile(r"^(?P<exc>[A-Za-z_][A-Za-z0-9_.]*(?:Error|Exception|Warning|Exit|Interrupt|Failure|Timeout))(?::\s*(?P<msg>.*))?$")
_JS_STACK_FRAME_RE = re.compile(r"^\s+at\s+.+\(.+:\d+:\d+\)|^\s+at\s+\S+:\d+:\d+")
_PG_CONT_RE = re.compile(r"^\s*(?:DETAIL|HINT|CONTEXT|STATEMENT|QUERY):\s+.*$", re.IGNORECASE)


def normalize_level(raw_level: str) -> str:
    lvl = raw_level.strip().upper()
    if lvl in {"CRITICAL", "FATAL", "PANIC", "CRIT", "EMERG", "ALERT"}:
        return "CRITICAL"
    if lvl in {"ERROR", "ERR"}:
        return "ERROR"
    if lvl in {"WARN", "WARNING"}:
        return "WARN"
    if lvl in {"DEBUG"}:
        return "DEBUG"
    return "INFO"


def parse_timestamp(ts_raw: str) -> Optional[datetime]:
    if not ts_raw:
        return None
    s = ts_raw.strip()
    # Replace comma decimal in Python logging (2026-10-12 10:14:03,123)
    s_norm = s.replace(",", ".")
    # Handle trailing UTC
    if s_norm.endswith(" UTC"):
        s_norm = s_norm[:-4] + "+00:00"
    if s_norm.endswith("Z"):
        s_norm = s_norm[:-1] + "+00:00"

    # Try ISO 8601
    try:
        dt = datetime.fromisoformat(s_norm)
        if dt.tzinfo is not None:
            dt = dt.astimezone(timezone.utc).replace(tzinfo=None)
        return dt
    except ValueError:
        pass

    formats = [
        "%Y/%m/%d %H:%M:%S",
        "%Y-%m-%d %H:%M:%S.%f",
        "%Y-%m-%d %H:%M:%S",
        "%d/%b/%Y:%H:%M:%S %z",
        "%d/%b/%Y:%H:%M:%S",
        "%b %d %H:%M:%S",
        "%H:%M:%S.%f",
        "%H:%M:%S",
    ]
    for fmt in formats:
        try:
            dt = datetime.strptime(s_norm, fmt)
            if dt.year == 1900:
                now = datetime.now()
                dt = dt.replace(year=now.year, month=now.month, day=now.day)
            if dt.tzinfo is not None:
                dt = dt.astimezone(timezone.utc).replace(tzinfo=None)
            return dt
        except ValueError:
            continue
    return None


def _extract_request_id(text: str) -> Optional[str]:
    m = _REQ_ID_RE.search(text)
    if not m:
        return None
    return m.group("id") or m.group("id2")


def _extract_http_status(text: str) -> Optional[int]:
    m = _HTTP_STATUS_RE.search(text)
    if not m:
        return None
    val = m.group("status") or m.group("status2")
    return int(val) if val else None


def _extract_service(text: str, fallback: Optional[str] = None) -> Optional[str]:
    m = _SERVICE_KV_RE.search(text)
    if m:
        return m.group("svc")
    for bm in _BRACKET_SVC_RE.finditer(text):
        cand = bm.group("svc")
        if cand.upper() not in {
            "ERROR", "WARN", "WARNING", "INFO", "DEBUG", "CRITICAL", "FATAL",
            "NOTICE", "ALERT", "CRIT", "EMERG", "LOG", "UTC", "GMT",
        }:
            return cand
    return fallback


def _infer_level_from_message(msg: str, default: str = "INFO") -> str:
    lower = msg.lower()
    if any(k in lower for k in ["panic", "fatal", "critical", "out of memory", "oomkilled"]):
        return "CRITICAL"
    if any(
        k in lower
        for k in [
            "error",
            "exception",
            "traceback",
            "failed",
            "failure",
            "timeout",
            "timed out",
            "exhausted",
            "refused",
            "unavailable",
            "broken pipe",
            "bad gateway",
        ]
    ):
        return "ERROR"
    if any(k in lower for k in ["warn", "retry", "retrying", "deprecated", "slow query", "high latency"]):
        return "WARN"
    return default


def _parse_json_line(line_num: int, raw: str) -> Optional[ParsedLogEntry]:
    stripped = raw.strip()
    if not (stripped.startswith("{") and stripped.endswith("}")):
        return None
    try:
        obj = json.loads(stripped)
        if not isinstance(obj, dict):
            return None
    except json.JSONDecodeError:
        return None

    ts_raw = str(obj.get("timestamp") or obj.get("time") or obj.get("@timestamp") or obj.get("ts") or "")
    dt = parse_timestamp(ts_raw) if ts_raw else None
    raw_level = str(obj.get("level") or obj.get("severity") or obj.get("lvl") or "INFO")
    level = normalize_level(raw_level)
    service = obj.get("service") or obj.get("app") or obj.get("logger") or obj.get("component")
    msg = str(obj.get("message") or obj.get("msg") or obj.get("error") or stripped)
    status_val = obj.get("status") or obj.get("statusCode") or obj.get("http_status")
    http_status = int(status_val) if isinstance(status_val, (int, str)) and str(status_val).isdigit() else None
    if http_status and http_status >= 500 and level == "INFO":
        level = "ERROR"
    elif http_status and http_status >= 400 and level == "INFO":
        level = "WARN"

    req_id = obj.get("request_id") or obj.get("trace_id") or obj.get("correlation_id")
    stack = obj.get("stack") or obj.get("traceback") or obj.get("stacktrace")

    return ParsedLogEntry(
        line_number=line_num,
        raw_line=raw,
        timestamp=dt,
        timestamp_str=ts_raw or None,
        level=level,
        service=str(service) if service else None,
        message=msg,
        http_status=http_status,
        request_id=str(req_id) if req_id else None,
        source_component=str(obj.get("component") or obj.get("logger") or "") or None,
        stack_trace=str(stack) if stack else None,
        log_format="nodejs" if ("stack" in obj or "pid" in obj or "hostname" in obj) else "json",
        parsed=True,
    )


def _parse_single_line(line_num: int, raw: str, service_hint: str = "auto") -> ParsedLogEntry:
    # 1. JSON structured log
    json_entry = _parse_json_line(line_num, raw)
    if json_entry:
        return json_entry

    # 2. Nginx Error Log
    m_ng_err = _NGINX_ERR_TS_RE.match(raw)
    if m_ng_err:
        ts_raw = m_ng_err.group("ts")
        level = normalize_level(m_ng_err.group("level"))
        msg = m_ng_err.group("msg").strip()
        upstream_m = re.search(r'upstream:\s*"([^"]+)"', msg)
        return ParsedLogEntry(
            line_number=line_num,
            raw_line=raw,
            timestamp=parse_timestamp(ts_raw),
            timestamp_str=ts_raw,
            level=level,
            service="nginx",
            message=msg,
            http_status=_extract_http_status(msg),
            request_id=_extract_request_id(msg),
            source_component=upstream_m.group(1) if upstream_m else "nginx-worker",
            log_format="nginx",
            parsed=True,
        )

    # 3. Nginx Access Log
    m_ng_acc = _NGINX_ACCESS_RE.match(raw)
    if m_ng_acc:
        ts_raw = m_ng_acc.group("ts")
        status = int(m_ng_acc.group("status"))
        method = m_ng_acc.group("method")
        path = m_ng_acc.group("path")
        rest = (m_ng_acc.group("rest") or "").strip()
        level = "ERROR" if status >= 500 else ("WARN" if status >= 400 else "INFO")
        msg = f'{method} {path} -> HTTP {status}'
        if rest:
            msg = f"{msg} ({rest})"
        return ParsedLogEntry(
            line_number=line_num,
            raw_line=raw,
            timestamp=parse_timestamp(ts_raw),
            timestamp_str=ts_raw,
            level=level,
            service="nginx",
            message=msg,
            http_status=status,
            request_id=_extract_request_id(raw),
            source_component=path.split("?")[0],
            log_format="nginx",
            parsed=True,
        )

    # 4. PostgreSQL / Database Log
    m_pg = _POSTGRES_RE.match(raw)
    if m_pg:
        ts_raw = m_pg.group("ts")
        level = normalize_level(m_pg.group("level"))
        db_name = m_pg.group("db")
        msg = m_pg.group("msg").strip()
        return ParsedLogEntry(
            line_number=line_num,
            raw_line=raw,
            timestamp=parse_timestamp(ts_raw),
            timestamp_str=ts_raw,
            level=level,
            service=f"postgres/{db_name}" if db_name else "database",
            message=msg,
            request_id=_extract_request_id(msg),
            source_component=db_name or "postgres",
            log_format="database",
            parsed=True,
        )

    # 5. Python / Standard Application Log
    m_py = _PY_LOGGER_RE.match(raw)
    if m_py:
        ts_raw = m_py.group("ts")
        level = normalize_level(m_py.group("level"))
        comp = m_py.group("component")
        svc = m_py.group("svc") or _extract_service(raw)
        msg = m_py.group("msg").strip()
        inferred_fmt = "python" if ("." in comp or ".py" in raw or service_hint == "python") else "generic"
        if not svc:
            svc = comp.split(".")[0] if "." in comp else comp
        return ParsedLogEntry(
            line_number=line_num,
            raw_line=raw,
            timestamp=parse_timestamp(ts_raw),
            timestamp_str=ts_raw,
            level=level,
            service=svc,
            message=msg,
            http_status=_extract_http_status(msg),
            request_id=_extract_request_id(msg),
            source_component=comp,
            log_format=inferred_fmt,
            parsed=True,
        )

    # 6. Syslog format
    m_sys = _SYSLOG_TS_RE.match(raw)
    if m_sys:
        ts_raw = m_sys.group("ts")
        proc = m_sys.group("proc")
        msg = m_sys.group("msg").strip()
        lvl_m = _LEVEL_RE.search(msg)
        level = normalize_level(lvl_m.group("level")) if lvl_m else _infer_level_from_message(msg)
        return ParsedLogEntry(
            line_number=line_num,
            raw_line=raw,
            timestamp=parse_timestamp(ts_raw),
            timestamp_str=ts_raw,
            level=level,
            service=_extract_service(msg, fallback=proc),
            message=msg,
            http_status=_extract_http_status(msg),
            request_id=_extract_request_id(msg),
            source_component=proc,
            log_format="generic",
            parsed=True,
        )

    # 7. Generic timestamp + level search
    ts_match = _ISO_TS_RE.search(raw) or _TIME_ONLY_RE.search(raw)
    lvl_match = _LEVEL_RE.search(raw)
    if ts_match or lvl_match:
        ts_raw = ts_match.group("ts") if ts_match else None
        dt = parse_timestamp(ts_raw) if ts_raw else None
        level = normalize_level(lvl_match.group("level")) if lvl_match else _infer_level_from_message(raw)

        # Strip matched timestamp/level prefix for cleaner message
        msg = raw
        if ts_match and ts_match.start() <= 2:
            msg = msg[ts_match.end():].lstrip(" []-:|")
        m_col = _COLON_PREFIX_RE.match(msg)
        if m_col:
            msg = m_col.group("msg").strip()
        elif lvl_match:
            # Remove bracketed level like [ERROR] if near start
            msg = re.sub(r"^\[?(?:CRITICAL|FATAL|PANIC|ERROR|ERR|WARNING|WARN|INFO|DEBUG)\]?\s*[:\-]?\s*", "", msg, flags=re.IGNORECASE).strip()

        return ParsedLogEntry(
            line_number=line_num,
            raw_line=raw,
            timestamp=dt,
            timestamp_str=ts_raw,
            level=level,
            service=_extract_service(raw),
            message=msg or raw,
            http_status=_extract_http_status(raw),
            request_id=_extract_request_id(raw),
            log_format="generic",
            parsed=True,
        )

    # 8. Fallback for completely unstructured / malformed lines
    inferred_level = _infer_level_from_message(raw, default="INFO")
    return ParsedLogEntry(
        line_number=line_num,
        raw_line=raw,
        timestamp=None,
        timestamp_str=None,
        level=inferred_level,
        service=_extract_service(raw),
        message=raw.strip(),
        http_status=_extract_http_status(raw),
        request_id=_extract_request_id(raw),
        log_format="unstructured",
        parsed=False,
    )


def parse_logs(raw_logs: str, service_hint: str = "auto") -> list[ParsedLogEntry]:
    """Parse raw multiline log text into structured ParsedLogEntry objects,
    preserving Python tracebacks, Node.js stacks, and Postgres continuation lines."""
    lines = raw_logs.splitlines()
    entries: list[ParsedLogEntry] = []
    i = 0
    n = len(lines)

    while i < n:
        raw = lines[i]
        if not raw.strip():
            i += 1
            continue

        # Standalone Python traceback block (without preceding log line or following an ERROR line)
        if _PY_TRACEBACK_START_RE.match(raw):
            base_indent = len(raw) - len(raw.lstrip())
            trace_lines = [raw]
            frames: list[str] = []
            exc_type = None
            exc_msg = None
            j = i + 1
            while j < n:
                nxt = lines[j]
                if not nxt.strip():
                    break
                if _ISO_TS_RE.match(nxt) or _NGINX_ERR_TS_RE.match(nxt) or _NGINX_ACCESS_RE.match(nxt) or _POSTGRES_RE.match(nxt):
                    break
                trace_lines.append(nxt)
                fm = _PY_FRAME_RE.match(nxt)
                if fm:
                    frames.append(f"{fm.group(1)}:{fm.group(2)} in {fm.group(3)}")
                em = _PY_EXC_LINE_RE.match(nxt.strip())
                nxt_indent = len(nxt) - len(nxt.lstrip())
                if em and nxt_indent <= base_indent:
                    exc_type = em.group("exc")
                    exc_msg = (em.group("msg") or "").strip()
                    j += 1
                    break
                j += 1

            raw_trace = "\n".join(trace_lines)
            if entries and entries[-1].level in {"ERROR", "CRITICAL"} and entries[-1].stack_trace is None:
                prev = entries[-1]
                prev.stack_trace = raw_trace
                prev.exception_type = exc_type
                prev.exception_message = exc_msg
                prev.stack_frames = frames
                if exc_type and exc_type not in prev.message:
                    prev.message = f"{prev.message} | {exc_type}: {exc_msg}" if exc_msg else f"{prev.message} | {exc_type}"
            else:
                summary_msg = f"{exc_type}: {exc_msg}" if exc_type and exc_msg else (exc_type or "Python Traceback")
                entries.append(
                    ParsedLogEntry(
                        line_number=i + 1,
                        raw_line=raw_trace,
                        timestamp=entries[-1].timestamp if entries else None,
                        timestamp_str=entries[-1].timestamp_str if entries else None,
                        level="ERROR",
                        service=entries[-1].service if entries else "python-app",
                        message=summary_msg,
                        stack_trace=raw_trace,
                        exception_type=exc_type,
                        exception_message=exc_msg,
                        stack_frames=frames,
                        log_format="python",
                        parsed=True,
                    )
                )
            i = j
            continue

        # Node.js / JS stack frame continuation
        if _JS_STACK_FRAME_RE.match(raw) and entries:
            prev = entries[-1]
            prev.stack_trace = f"{prev.stack_trace}\n{raw}" if prev.stack_trace else f"{prev.message}\n{raw}"
            prev.stack_frames.append(raw.strip())
            if prev.log_format == "generic":
                prev.log_format = "nodejs"
            i += 1
            continue

        # PostgreSQL DETAIL / HINT / STATEMENT continuation
        if _PG_CONT_RE.match(raw) and entries:
            prev = entries[-1]
            prev.message = f"{prev.message} | {raw.strip()}"
            prev.stack_trace = f"{prev.stack_trace}\n{raw.strip()}" if prev.stack_trace else raw.strip()
            i += 1
            continue

        entry = _parse_single_line(i + 1, raw, service_hint=service_hint)

        # Detect inline Python/JS exception type if present in message
        if entry.level in {"ERROR", "CRITICAL"} and not entry.exception_type:
            exc_search = re.search(
                r"\b([A-Za-z_][A-Za-z0-9_]*(?:Error|Exception|Timeout|Failure))\b(?::\s*([^\n|]+))?",
                entry.message,
            )
            if exc_search:
                entry.exception_type = exc_search.group(1)
                entry.exception_message = (exc_search.group(2) or "").strip() or None

        entries.append(entry)
        i += 1

    return entries


def detect_service_type(entries: list[ParsedLogEntry], raw_logs: str, requested: str = "auto") -> str:
    if requested != "auto":
        return requested

    format_counts: dict[str, int] = {}
    for e in entries:
        format_counts[e.log_format] = format_counts.get(e.log_format, 0) + 1

    lower = raw_logs.lower()
    if format_counts.get("nginx", 0) > 0 or "nginx" in lower or "upstream" in lower and ("502" in lower or "504" in lower):
        return "nginx"
    if format_counts.get("python", 0) > 0 or "traceback (most recent call last)" in lower or ".py\"" in lower or "sqlalchemy" in lower or "uvicorn" in lower:
        return "python"
    if format_counts.get("database", 0) > 0 or "postgresql" in lower or "pg_stat" in lower or "connection pool" in lower or "psycopg2" in lower:
        return "database"
    if format_counts.get("nodejs", 0) > 0 or "unhandledpromiserejection" in lower or "econnrefused" in lower:
        return "nodejs"
    return "generic"
