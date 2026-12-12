import { jsPDF } from "jspdf";
import { AnalyzeResponse } from "./types";

export function downloadJsonReport(data: AnalyzeResponse): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const ts = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const a = document.createElement("a");
  a.href = url;
  a.download = `incident-analysis-${ts}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadPdfReport(data: AnalyzeResponse): void {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const marginX = 44;
  const maxWidth = 507;
  let y = 50;

  const ensureSpace = (needed = 24) => {
    if (y + needed > 790) {
      doc.addPage();
      y = 50;
    }
  };

  const writeHeading = (text: string) => {
    ensureSpace(30);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.setTextColor(25, 35, 55);
    doc.text(text, marginX, y);
    y += 18;
  };

  const writeBody = (text: string, indent = 0, bold = false) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(10);
    doc.setTextColor(45, 55, 72);
    const lines = doc.splitTextToSize(text, maxWidth - indent);
    for (const line of lines) {
      ensureSpace(14);
      doc.text(line, marginX + indent, y);
      y += 14;
    }
  };

  doc.setFont("helvetica", "bold");
  doc.setFontSize(17);
  doc.setTextColor(15, 23, 42);
  doc.text("Incident Log Analyzer - Root Cause Report", marginX, y);
  y += 20;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(`Generated: ${new Date().toISOString()}`, marginX, y);
  y += 22;

  const { preprocessing, token_metrics, ai_analysis, ai_status } = data;

  writeHeading("1. Preprocessing & Token Compression Metrics");
  writeBody(
    `Service Format: ${preprocessing.detected_service} | Time Window: ${preprocessing.time_window} | Start: ${preprocessing.incident_start_time || "unknown"} | End: ${preprocessing.incident_end_time || "unknown"}`
  );
  writeBody(
    `Lines: ${preprocessing.total_lines} | Errors: ${preprocessing.total_errors} | Warnings: ${preprocessing.total_warnings} | Unique Patterns: ${preprocessing.unique_error_patterns}`
  );
  writeBody(
    `Token Savings: ${token_metrics.raw_tokens} raw -> ${token_metrics.compressed_tokens} compressed (${token_metrics.token_reduction_percentage}% reduction via ${token_metrics.tokenizer_name})`
  );
  y += 8;

  if (ai_analysis) {
    writeHeading("2. Incident Summary");
    writeBody(`Severity: ${ai_analysis.severity}`, 0, true);
    writeBody(`Affected Services: ${ai_analysis.affected_services.join(", ") || "N/A"}`);
    writeBody(ai_analysis.incident_summary);
    y += 8;

    writeHeading("3. Ranked Root Cause Hypotheses");
    for (const hyp of ai_analysis.root_cause_hypotheses) {
      writeBody(`#${hyp.rank} [${hyp.confidence} Confidence] ${hyp.cause}`, 0, true);
      writeBody(hyp.explanation, 10);
      for (const ev of hyp.evidence) {
        writeBody(`- Evidence: ${ev}`, 14);
      }
      y += 4;
    }
    y += 6;

    writeHeading("4. Chronological Timeline");
    for (const item of ai_analysis.timeline) {
      writeBody(`${item.timestamp} [${item.severity}] ${item.event}`, 0, true);
      if (item.related_error) writeBody(`Related: ${item.related_error}`, 12);
    }
    y += 8;

    writeHeading("5. Suggested Next Steps");
    for (const step of ai_analysis.suggested_next_steps) {
      writeBody(`[${step.priority}] ${step.step}`, 0, true);
      writeBody(step.reason, 10);
    }

    if (ai_analysis.missing_information.length > 0) {
      y += 8;
      writeHeading("6. Missing Information");
      for (const m of ai_analysis.missing_information) {
        writeBody(`- ${m}`, 6);
      }
    }
  } else {
    writeHeading("2. AI Analysis Status");
    writeBody(`Status: ${ai_status.status} - ${ai_status.error_message || "No AI output available."}`);
  }

  y += 8;
  writeHeading("Top Error Patterns");
  for (const pat of preprocessing.top_patterns) {
    writeBody(
      `[${pat.severity}] (${pat.count}x) ${pat.pattern} | First: ${pat.first_occurrence || "?"} | Last: ${pat.last_occurrence || "?"}`
    );
  }

  const ts = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  doc.save(`incident-report-${ts}.pdf`);
}
