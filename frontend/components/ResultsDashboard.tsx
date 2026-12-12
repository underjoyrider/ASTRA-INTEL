"use client";

import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Download,
  FileText,
  HelpCircle,
  Info,
  SearchCheck,
  Server,
  ShieldAlert,
} from "lucide-react";
import { AnalyzeResponse } from "@/lib/types";
import { ErrorPatternsTable } from "./ErrorPatternsTable";
import { IncidentTimeline } from "./IncidentTimeline";
import { TokenSavingsPanel } from "./TokenSavingsPanel";

interface ResultsDashboardProps {
  result: AnalyzeResponse;
  onExportJson: () => void;
  onExportPdf: () => void;
}

function severityBadge(sev: string): string {
  const s = sev.toLowerCase();
  if (s === "critical") return "border-rose-500/40 bg-rose-500/15 text-rose-300";
  if (s === "high") return "border-orange-500/40 bg-orange-500/15 text-orange-300";
  if (s === "medium") return "border-amber-500/40 bg-amber-500/15 text-amber-300";
  return "border-sky-500/40 bg-sky-500/15 text-sky-300";
}

function confidenceBadge(conf: string): string {
  const c = conf.toLowerCase();
  if (c === "high") return "border-emerald-500/40 bg-emerald-500/15 text-emerald-300";
  if (c === "medium") return "border-amber-500/40 bg-amber-500/15 text-amber-300";
  return "border-slate-600 bg-slate-800 text-slate-300";
}

export function ResultsDashboard({
  result,
  onExportJson,
  onExportPdf,
}: ResultsDashboardProps) {
  const { preprocessing, token_metrics, ai_analysis, ai_status } = result;

  const affectedServices =
    ai_analysis && ai_analysis.affected_services.length > 0
      ? ai_analysis.affected_services
      : preprocessing.affected_services;

  return (
    <div className="space-y-5">
      {/* A. Incident Summary */}
      <section className="rounded-xl border border-[#232c3b] bg-[#11161f] p-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#1f2937] pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-slate-100">
                Incident Analysis Report
              </h2>
              {ai_analysis && (
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${severityBadge(
                    ai_analysis.severity
                  )}`}
                >
                  {ai_analysis.severity} Severity
                </span>
              )}
              <span className="rounded-full border border-[#232c3b] bg-[#0a0d12] px-2.5 py-0.5 text-xs text-slate-300">
                {ai_status.status === "completed"
                  ? `AI Complete (${ai_status.provider} · ${ai_status.latency_ms ?? 0}ms)`
                  : ai_status.status === "skipped"
                  ? "Preprocessing Only"
                  : ai_status.status === "unconfigured"
                  ? "LLM Key Not Configured"
                  : "LLM Error"}
              </span>
            </div>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-300">
              {ai_analysis
                ? ai_analysis.incident_summary
                : `Preprocessed ${preprocessing.total_lines} log lines (${preprocessing.total_errors} errors, ${preprocessing.unique_error_patterns} unique patterns) for ${preprocessing.detected_service}.`}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onExportJson}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2a3548] bg-[#161c27] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-500"
            >
              <Download className="h-3.5 w-3.5 text-sky-400" />
              Export JSON
            </button>
            <button
              type="button"
              onClick={onExportPdf}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2a3548] bg-[#161c27] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-500"
            >
              <FileText className="h-3.5 w-3.5 text-emerald-400" />
              Export PDF
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
          <div className="rounded-lg border border-[#1f2937] bg-[#0a0d12] p-3">
            <span className="text-slate-400">Affected Services</span>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {affectedServices.length > 0 ? (
                affectedServices.map((svc) => (
                  <span
                    key={svc}
                    className="inline-flex items-center gap-1 rounded border border-sky-500/25 bg-sky-500/10 px-2 py-0.5 font-mono text-[11px] text-sky-300"
                  >
                    <Server className="h-3 w-3" />
                    {svc}
                  </span>
                ))
              ) : (
                <span className="text-slate-500">Not identified</span>
              )}
            </div>
          </div>

          <div className="rounded-lg border border-[#1f2937] bg-[#0a0d12] p-3">
            <span className="text-slate-400">Incident Start Time</span>
            <p className="mt-1.5 font-mono text-sm font-medium text-slate-100">
              {preprocessing.incident_start_time || "Unknown"}
            </p>
          </div>

          <div className="rounded-lg border border-[#1f2937] bg-[#0a0d12] p-3">
            <span className="text-slate-400">Total Errors / Warnings</span>
            <p className="mt-1.5 font-mono text-sm font-medium text-slate-100">
              <span className="text-rose-400">{preprocessing.total_errors}</span>{" "}
              errors ·{" "}
              <span className="text-amber-400">{preprocessing.total_warnings}</span>{" "}
              warns
            </p>
          </div>

          <div className="rounded-lg border border-[#1f2937] bg-[#0a0d12] p-3">
            <span className="text-slate-400">Analysis Completion</span>
            <p className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-slate-100">
              {ai_status.status === "completed" ? (
                <>
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  Verified JSON
                </>
              ) : (
                <>
                  <Info className="h-4 w-4 text-amber-400" />
                  Preprocessing Ready
                </>
              )}
            </p>
          </div>
        </div>

        {/* Honest AI Configuration / Error Banner */}
        {ai_status.status !== "completed" && ai_status.status !== "skipped" && (
          <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <div>
              <p className="font-semibold">
                {ai_status.status === "unconfigured"
                  ? "LLM API Key Not Configured"
                  : "AI Root-Cause Analysis Unavailable"}
              </p>
              <p className="mt-0.5 leading-relaxed text-amber-200/80">
                {ai_status.error_message}
              </p>
            </div>
          </div>
        )}
      </section>

      {/* C. Likely Root Causes + D. Suggested Next Steps */}
      {ai_analysis && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <section className="space-y-3 rounded-xl border border-[#232c3b] bg-[#11161f] p-5 xl:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1f2937] pb-3">
              <div className="flex items-center gap-2">
                <SearchCheck className="h-4 w-4 text-emerald-400" />
                <h3 className="text-sm font-semibold text-slate-100">
                  Likely Root Causes (Ranked)
                </h3>
              </div>
              <span className="text-[11px] text-slate-500">
                Qualitative confidence based on log evidence, not statistical probability
              </span>
            </div>

            <div className="space-y-3">
              {ai_analysis.root_cause_hypotheses.map((hyp) => (
                <div
                  key={hyp.rank}
                  className="rounded-lg border border-[#232c3b] bg-[#0a0d12] p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="flex h-5 w-5 items-center justify-center rounded bg-sky-500/15 font-mono text-xs font-semibold text-sky-300">
                        #{hyp.rank}
                      </span>
                      <h4 className="text-sm font-semibold text-slate-100">
                        {hyp.cause}
                      </h4>
                    </div>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${confidenceBadge(
                        hyp.confidence
                      )}`}
                    >
                      {hyp.confidence} Confidence
                    </span>
                  </div>

                  <p className="mt-2 text-xs leading-relaxed text-slate-300">
                    {hyp.explanation}
                  </p>

                  {hyp.evidence.length > 0 && (
                    <div className="mt-3 space-y-1">
                      <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                        Supporting Evidence
                      </p>
                      <ul className="space-y-1">
                        {hyp.evidence.map((ev, i) => (
                          <li
                            key={i}
                            className="rounded border border-[#1f2937] bg-[#11161f] px-2.5 py-1 font-mono text-[11px] text-slate-300 break-all"
                          >
                            {ev}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section className="space-y-4 xl:col-span-5">
            <div className="rounded-xl border border-[#232c3b] bg-[#11161f] p-5">
              <div className="flex items-center justify-between border-b border-[#1f2937] pb-3">
                <div className="flex items-center gap-2">
                  <ClipboardList className="h-4 w-4 text-sky-400" />
                  <h3 className="text-sm font-semibold text-slate-100">
                    Suggested Next Steps
                  </h3>
                </div>
                <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] text-slate-400">
                  Recommendations Only
                </span>
              </div>

              <div className="mt-3 space-y-2.5">
                {ai_analysis.suggested_next_steps.map((step, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border border-[#232c3b] bg-[#0a0d12] p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-100">
                        {step.step}
                      </p>
                      <span
                        className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${severityBadge(
                          step.priority
                        )}`}
                      >
                        {step.priority}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-400">
                      {step.reason}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {ai_analysis.missing_information.length > 0 && (
              <div className="rounded-xl border border-[#232c3b] bg-[#11161f] p-5">
                <div className="flex items-center gap-2 border-b border-[#1f2937] pb-3">
                  <HelpCircle className="h-4 w-4 text-amber-400" />
                  <h3 className="text-sm font-semibold text-slate-100">
                    Missing Information
                  </h3>
                </div>
                <ul className="mt-3 space-y-1.5 text-xs text-slate-300">
                  {ai_analysis.missing_information.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        </div>
      )}

      {/* B. Incident Timeline */}
      <IncidentTimeline
        aiTimeline={ai_analysis?.timeline ?? []}
        fallbackEvents={preprocessing.chronological_events}
      />

      {/* E. Error Pattern Analysis */}
      <ErrorPatternsTable
        patterns={preprocessing.top_patterns}
        categories={preprocessing.error_categories}
        stackTraces={preprocessing.stack_traces}
      />

      {/* F. Token Savings */}
      <TokenSavingsPanel
        tokenMetrics={token_metrics}
        compressedSummary={preprocessing.compressed_summary}
      />
    </div>
  );
}
