from __future__ import annotations

import hashlib
import re
from collections import defaultdict
from datetime import timedelta
from typing import Optional

from log_parser import ParsedLogEntry, detect_service_type, parse_logs
from schemas import (
    ChronologicalEvent,
    ErrorCategoryStat,
    ErrorPattern,
    PreprocessingResult,
    StackTraceInfo,
)

# Regex rules for message normalization (preserving error types, HTTP status, env vars, services)
_UUID_RE = re.compile(r"\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b", re.IGNORECASE)
_HEX_RE = re.compile(r"\b0x[0-9a-f]+\b", re.IGNORECASE)
_IP_PORT_RE = re.compile(r"\b(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?\b")
_REQ_TOKEN_RE = re.compile(
    r"\b(request_id|req_id|trace_id|correlation_id|x-request-id|conn|connection|client|worker|pid|tid)([=:\s]+)[*#]?[A-Za-z0-9_.\-]{3,}",
    re.IGNORECASE,
)
_REQ_PREFIX_RE = re.compile(r"\breq[-_][A-Za-z0-9]{4,}\b", re.IGNORECASE)
_DURATION_RE = re.compile(r"\b\d+(?:\.\d+)?\s*(?:ms|us|ns|s|sec|seconds|minutes|m)\b", re.IGNORECASE)
_QUERY_STR_RE = re.compile(r"(\S+)\?[^\s\"']+")
_BYTES_RE = re.compile(r"\b\d+\s*(?:bytes|kb|mb|gb)\b", re.IGNORECASE)
_LARGE_NUM_RE = re.compile(r"(?<![A-Za-z0-9_.])\d{4,}(?![A-Za-z0-9_.])")
_INLINE_TS_RE = re.compile(r"\b\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:[.,]\d+)?Z?\b")
_SOCKET_FD_RE = re.compile(r"\*\d+\s+")


def normalize_error_message(message: str) -> str:
    """Normalize ephemeral identifiers (IPs, UUIDs, request IDs, durations) while
    preserving semantic tokens such as error classes, HTTP codes, env var names, and endpoints."""
    norm = message.strip()
    norm = _INLINE_TS_RE.sub("<TS>", norm)
    norm = _UUID_RE.sub("<UUID>", norm)
    norm = _HEX_RE.sub("<HEX>", norm)
    norm = _IP_PORT_RE.sub("<IP>", norm)
    norm = _REQ_TOKEN_RE.sub(lambda m: f"{m.group(1)}{m.group(2)}<ID>", norm)
    norm = _REQ_PREFIX_RE.sub("<REQ_ID>", norm)
    norm = _DURATION_RE.sub("<DURATION>", norm)
    norm = _BYTES_RE.sub("<SIZE>", norm)
    norm = _QUERY_STR_RE.sub(r"\1?<QUERY>", norm)
    norm = _SOCKET_FD_RE.sub("*<CONN> ", norm)
    norm = _LARGE_NUM_RE.sub("<NUM>", norm)
    norm = re.sub(r"\s+", " ", norm).strip()
    return norm


def categorize_error(message: str, http_status: Optional[int] = None, exc_type: Optional[str] = None) -> str:
    text = f"{exc_type or ''} {message}".lower()

    if any(
        k in text
        for k in [
            "pool",
            "pool_size",
            "max_overflow",
            "database",
            "postgres",
            "mysql",
            "psycopg",
            "sqlalchemy",
            "deadlock",
            "too many clients",
            "too many connections",
            "connection checkout",
            "acquire connection",
            ":5432",
            ":3306",
        ]
    ):
        return "Database & Connection Pool"

    if (http_status and http_status in {502, 503, 504}) or any(
        k in text
        for k in [
            "bad gateway",
            "gateway time-out",
            "gateway timeout",
            "upstream",
            "no live upstreams",
            "502",
            "504",
            "503",
        ]
    ):
        return "Upstream & Gateway (502/503/504)"

    if any(
        k in text
        for k in [
            "environment variable",
            "env var",
            "keyerror",
            "missing config",
            "improperlyconfigured",
            "not set",
            "configuration",
            "missing required",
            "dotenv",
        ]
    ):
        return "Configuration & Environment"

    if any(
        k in text
        for k in [
            "timed out",
            "timeout",
            "etimedout",
            "econnrefused",
            "econnreset",
            "connection refused",
            "socket hang up",
            "broken pipe",
            "dns",
        ]
    ):
        return "Network & Timeout"

    if any(
        k in text
        for k in [
            "out of memory",
            "oom",
            "enospc",
            "disk full",
            "too many open files",
            "memoryerror",
            "killed",
        ]
    ):
        return "Resource & Capacity"

    if (http_status and 400 <= http_status < 500) or any(
        k in text for k in ["unauthorized", "forbidden", "rate limit", "too many requests", "429", "401", "403"]
    ):
        return "Client / Auth & Rate Limit (4xx)"

    if exc_type or (http_status and http_status >= 500) or any(
        k in text for k in ["exception", "traceback", "unhandled", "internal server error", "typeerror", "valueerror"]
    ):
        return "Application Exception"

    return "Other Errors"


def _apply_time_window(entries: list[ParsedLogEntry], time_window: str) -> tuple[list[ParsedLogEntry], int]:
    if time_window == "all":
        return entries, 0

    timestamped = [e.timestamp for e in entries if e.timestamp is not None]
    if not timestamped:
        return entries, 0

    latest = max(timestamped)
    delta_map = {
        "1h": timedelta(hours=1),
        "6h": timedelta(hours=6),
        "24h": timedelta(hours=24),
    }
    delta = delta_map.get(time_window)
    if not delta:
        return entries, 0

    cutoff = latest - delta
    kept: list[ParsedLogEntry] = []
    filtered_out = 0
    for e in entries:
        if e.timestamp is None or e.timestamp >= cutoff:
            kept.append(e)
        else:
            filtered_out += 1
    return kept, filtered_out


def _format_ts(entry: ParsedLogEntry) -> Optional[str]:
    if entry.timestamp is not None:
        return entry.timestamp.strftime("%Y-%m-%d %H:%M:%S")
    return entry.timestamp_str


def _build_compressed_summary(
    detected_service: str,
    time_window: str,
    total_lines: int,
    total_errors: int,
    total_warnings: int,
    total_info: int,
    unique_patterns: int,
    incident_start: Optional[str],
    incident_end: Optional[str],
    affected_services: list[str],
    categories: list[ErrorCategoryStat],
    top_patterns: list[ErrorPattern],
    stack_traces: list[StackTraceInfo],
    chronological_events: list[ChronologicalEvent],
) -> str:
    lines: list[str] = []
    lines.append("=== INCIDENT LOG PREPROCESSING SUMMARY ===")
    lines.append(f"Detected Service Format: {detected_service}")
    lines.append(f"Time Window: {time_window}")
    lines.append(f"Incident Time Range: {incident_start or 'unknown'} -> {incident_end or 'unknown'}")
    lines.append(
        f"Counts: total_lines={total_lines}, errors={total_errors}, warnings={total_warnings}, "
        f"info={total_info}, unique_error_patterns={unique_patterns}"
    )
    lines.append(f"Affected Services Observed: {', '.join(affected_services) if affected_services else 'unknown'}")
    lines.append("")

    if categories:
        lines.append("=== ERROR CATEGORY DISTRIBUTION ===")
        for cat in categories:
            lines.append(f"- {cat.category}: {cat.count} ({cat.percentage}%)")
        lines.append("")

    if top_patterns:
        lines.append(f"=== TOP {len(top_patterns)} DEDUPLICATED ERROR PATTERNS ===")
        for idx, pat in enumerate(top_patterns, start=1):
            svc_tag = f"[{pat.service}] " if pat.service else ""
            status_tag = f"[HTTP {pat.http_status}] " if pat.http_status else ""
            lines.append(
                f"{idx}. [{pat.severity}] {svc_tag}{status_tag}{pat.pattern[:180]} "
                f"(count={pat.count}, cat={pat.category}, first={pat.first_occurrence or '?'}, last={pat.last_occurrence or '?'})"
            )
        lines.append("")

    if stack_traces:
        lines.append("=== PRESERVED STACK TRACES ===")
        for idx, st in enumerate(stack_traces[:4], start=1):
            lines.append(
                f"Stack #{idx} (count={st.occurrence_count}, svc={st.service or 'unknown'}, "
                f"ts={st.timestamp or 'unknown'}): {st.exception_type}: {st.exception_message}"
            )
            trace_lines = st.raw_trace.splitlines()
            if len(trace_lines) > 12:
                kept = trace_lines[:4] + ["  ... (middle frames omitted) ..."] + trace_lines[-7:]
                lines.append("\n".join(kept))
            else:
                lines.append(st.raw_trace)
            lines.append("")

    if chronological_events:
        lines.append("=== KEY CHRONOLOGICAL EVENTS ===")
        for ev in chronological_events[:15]:
            svc_tag = f"[{ev.service}] " if ev.service else ""
            lines.append(f"- {ev.timestamp or 'unknown'} [{ev.level}] {svc_tag}{ev.message[:120]}")

    return "\n".join(lines).strip()


def preprocess_logs(
    raw_logs: str,
    service_type: str = "auto",
    time_window: str = "all",
    top_n: int = 10,
) -> PreprocessingResult:
    all_entries = parse_logs(raw_logs, service_hint=service_type)
    entries, filtered_out = _apply_time_window(all_entries, time_window)
    detected_service = detect_service_type(entries, raw_logs, requested=service_type)

    total_lines = len([ln for ln in raw_logs.splitlines() if ln.strip()])
    parsed_lines = sum(1 for e in entries if e.parsed)
    unparsed_lines = sum(1 for e in entries if not e.parsed)

    total_errors = sum(1 for e in entries if e.level in {"ERROR", "CRITICAL"})
    total_warnings = sum(1 for e in entries if e.level == "WARN")
    total_info = sum(1 for e in entries if e.level in {"INFO", "DEBUG"})

    timestamps = [e.timestamp for e in entries if e.timestamp is not None]
    incident_start = min(timestamps).strftime("%Y-%m-%d %H:%M:%S") if timestamps else None
    incident_end = max(timestamps).strftime("%Y-%m-%d %H:%M:%S") if timestamps else None

    services_seen: list[str] = []
    seen_set: set[str] = set()
    for e in entries:
        if e.service and e.service not in seen_set:
            seen_set.add(e.service)
            services_seen.append(e.service)

    # Deduplicate ERROR & CRITICAL entries (and also capture WARN if there are zero errors)
    error_entries = [e for e in entries if e.level in {"ERROR", "CRITICAL"}]
    if not error_entries:
        error_entries = [e for e in entries if e.level == "WARN"]

    pattern_buckets: dict[tuple[str, Optional[str], Optional[int]], list[ParsedLogEntry]] = defaultdict(list)
    for e in error_entries:
        norm = normalize_error_message(e.message)
        key = (norm, e.service, e.http_status)
        pattern_buckets[key].append(e)

    # Build ErrorPattern objects
    all_patterns: list[ErrorPattern] = []
    category_counts: dict[str, int] = defaultdict(int)

    for (norm, svc, status), group in pattern_buckets.items():
        group_ts = [g.timestamp for g in group if g.timestamp is not None]
        first_occ = min(group_ts).strftime("%Y-%m-%d %H:%M:%S") if group_ts else _format_ts(group[0])
        last_occ = max(group_ts).strftime("%Y-%m-%d %H:%M:%S") if group_ts else _format_ts(group[-1])

        severities = {g.level for g in group}
        sev = "CRITICAL" if "CRITICAL" in severities else ("ERROR" if "ERROR" in severities else "WARN")

        sample = group[0]
        cat = categorize_error(sample.message, http_status=status, exc_type=sample.exception_type)
        category_counts[cat] += len(group)

        req_ids: list[str] = []
        for g in group:
            if g.request_id and g.request_id not in req_ids and len(req_ids) < 5:
                req_ids.append(g.request_id)

        sample_trace = next((g.stack_trace for g in group if g.stack_trace), None)
        pid = hashlib.sha1(f"{svc}|{status}|{norm}".encode("utf-8")).hexdigest()[:10]

        all_patterns.append(
            ErrorPattern(
                pattern_id=pid,
                pattern=norm,
                sample_message=sample.message,
                count=len(group),
                first_occurrence=first_occ,
                last_occurrence=last_occ,
                severity=sev,
                category=cat,
                service=svc,
                http_status=status,
                request_ids=req_ids,
                sample_stack_trace=sample_trace,
            )
        )

    sev_rank = {"CRITICAL": 0, "ERROR": 1, "WARN": 2}
    all_patterns.sort(key=lambda p: (-p.count, sev_rank.get(p.severity, 3), p.first_occurrence or ""))
    top_patterns = all_patterns[:top_n]

    total_err_for_pct = sum(category_counts.values()) or 1
    categories = [
        ErrorCategoryStat(
            category=cat,
            count=cnt,
            percentage=round((cnt / total_err_for_pct) * 100.0, 1),
        )
        for cat, cnt in sorted(category_counts.items(), key=lambda x: -x[1])
    ]

    # Aggregate unique stack traces
    trace_buckets: dict[tuple[str, str], list[ParsedLogEntry]] = defaultdict(list)
    for e in entries:
        if e.stack_trace:
            etype = e.exception_type or "Exception"
            emsg = e.exception_message or normalize_error_message(e.message)
            trace_buckets[(etype, emsg)].append(e)

    stack_traces: list[StackTraceInfo] = []
    for (etype, emsg), group in sorted(trace_buckets.items(), key=lambda x: -len(x[1])):
        first = group[0]
        stack_traces.append(
            StackTraceInfo(
                exception_type=etype,
                exception_message=emsg,
                timestamp=_format_ts(first),
                service=first.service,
                frames=first.stack_frames,
                raw_trace=first.stack_trace or "",
                occurrence_count=len(group),
            )
        )

    # Build key chronological events (deduplicate consecutive identical normalized events, keep state changes/warnings/errors)
    chronological_events: list[ChronologicalEvent] = []
    seen_event_keys: set[str] = set()
    for e in entries:
        norm_msg = normalize_error_message(e.message)
        key = f"{e.level}|{e.service}|{norm_msg}"
        # Always include first occurrence of every pattern, plus any CRITICAL or transition events
        if key not in seen_event_keys or e.level == "CRITICAL":
            seen_event_keys.add(key)
            chronological_events.append(
                ChronologicalEvent(
                    timestamp=_format_ts(e),
                    level=e.level,
                    service=e.service,
                    message=e.message,
                    http_status=e.http_status,
                    request_id=e.request_id,
                )
            )
        # Also include last occurrence if a pattern repeated many times
    # Add last occurrence markers for high-frequency patterns
    for pat in top_patterns:
        if pat.count > 1 and pat.last_occurrence:
            chronological_events.append(
                ChronologicalEvent(
                    timestamp=pat.last_occurrence,
                    level=pat.severity,
                    service=pat.service,
                    message=f"[Last of {pat.count}x occurrences] {pat.pattern}",
                    http_status=pat.http_status,
                )
            )
    chronological_events.sort(key=lambda ev: ev.timestamp or "9999")

    compressed_summary = _build_compressed_summary(
        detected_service=detected_service,
        time_window=time_window,
        total_lines=total_lines,
        total_errors=total_errors,
        total_warnings=total_warnings,
        total_info=total_info,
        unique_patterns=len(all_patterns),
        incident_start=incident_start,
        incident_end=incident_end,
        affected_services=services_seen,
        categories=categories,
        top_patterns=top_patterns,
        stack_traces=stack_traces,
        chronological_events=chronological_events,
    )

    return PreprocessingResult(
        detected_service=detected_service,
        service_type_requested=service_type,
        time_window=time_window,
        top_n=top_n,
        total_lines=total_lines,
        parsed_lines=parsed_lines,
        unparsed_lines=unparsed_lines,
        filtered_out_lines=filtered_out,
        total_errors=total_errors,
        total_warnings=total_warnings,
        total_info=total_info,
        unique_error_patterns=len(all_patterns),
        incident_start_time=incident_start,
        incident_end_time=incident_end,
        affected_services=services_seen,
        error_categories=categories,
        top_patterns=top_patterns,
        stack_traces=stack_traces,
        chronological_events=chronological_events[:60],
        compressed_summary=compressed_summary,
    )
