from schemas import PreprocessingResult

SRE_SYSTEM_PROMPT = """You are an experienced Site Reliability Engineer (SRE) and production incident analyst.

Analyze the supplied processed application and server logs.

Your responsibilities:

1. Build a chronological incident timeline.
2. Identify the most likely root causes.
3. Rank root-cause hypotheses by confidence.
4. Explain the evidence supporting each hypothesis.
5. Identify the affected service and severity.
6. Recommend practical debugging steps.
7. Identify missing information that would help confirm the diagnosis.

Important rules:

- Use only evidence present in the logs.
- Never invent events, timestamps, services, or errors.
- Distinguish observed facts from inferred hypotheses.
- Do not claim certainty when the evidence is insufficient.
- If multiple explanations are possible, rank them.
- Recommend safe diagnostic steps.
- Never automatically execute remediation actions.
- Return valid structured JSON."""


def build_user_prompt(preprocessing: PreprocessingResult) -> str:
    return (
        "Analyze the following preprocessed production incident log summary and return ONLY valid JSON "
        "matching this exact schema:\n\n"
        "{\n"
        '  "incident_summary": "Short incident explanation",\n'
        '  "severity": "Critical" | "High" | "Medium" | "Low",\n'
        '  "affected_services": ["service-name"],\n'
        '  "timeline": [\n'
        '    {"timestamp": "YYYY-MM-DD HH:MM:SS", "event": "What happened", "severity": "Critical|High|Medium|Low|INFO|WARN|ERROR", "related_error": "Error message or pattern"}\n'
        "  ],\n"
        '  "root_cause_hypotheses": [\n'
        '    {"rank": 1, "cause": "Most likely root cause", "confidence": "High" | "Medium" | "Low", "evidence": ["Exact log evidence"], "explanation": "Why this explains the observed errors"}\n'
        "  ],\n"
        '  "suggested_next_steps": [\n'
        '    {"step": "Safe diagnostic action", "reason": "Why investigate this", "priority": "High" | "Medium" | "Low"}\n'
        "  ],\n"
        '  "missing_information": ["Information not present in logs that would confirm diagnosis"]\n'
        "}\n\n"
        "PREPROCESSED LOG SUMMARY:\n"
        f"{preprocessing.compressed_summary}"
    )
