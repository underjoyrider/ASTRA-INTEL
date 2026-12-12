"use client";

import { Fragment, useState } from "react";
import { ChevronDown, ChevronRight, Layers } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ErrorCategoryStat, ErrorPattern, StackTraceInfo } from "@/lib/types";

interface ErrorPatternsTableProps {
  patterns: ErrorPattern[];
  categories: ErrorCategoryStat[];
  stackTraces: StackTraceInfo[];
}

function badgeClass(sev: string): string {
  const s = sev.toUpperCase();
  if (s === "CRITICAL") return "border-rose-500/40 bg-rose-500/15 text-rose-300";
  if (s === "ERROR") return "border-orange-500/40 bg-orange-500/15 text-orange-300";
  return "border-amber-500/40 bg-amber-500/15 text-amber-300";
}

const CHART_COLORS = ["#38bdf8", "#fb7185", "#fbbf24", "#818cf8", "#34d399", "#a78bfa"];

export function ErrorPatternsTable({
  patterns,
  categories,
  stackTraces,
}: ErrorPatternsTableProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[#232c3b] bg-[#11161f] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1f2937] pb-3.5">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-sky-400" />
            <h3 className="text-sm font-semibold text-slate-100">
              Error Pattern Analysis (Top {patterns.length})
            </h3>
          </div>
          <span className="text-xs text-slate-400">
            Click a row to inspect sample log &amp; preserved stack trace
          </span>
        </div>

        {patterns.length === 0 ? (
          <p className="mt-4 text-xs text-slate-400">
            No error or warning patterns detected in the selected time window.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#232c3b] text-slate-400">
                  <th className="py-2.5 pr-3 font-medium">Error Pattern</th>
                  <th className="py-2.5 px-3 font-medium text-right">Count</th>
                  <th className="py-2.5 px-3 font-medium">First Occurrence</th>
                  <th className="py-2.5 px-3 font-medium">Last Occurrence</th>
                  <th className="py-2.5 pl-3 font-medium">Severity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1a2230]">
                {patterns.map((p) => {
                  const isOpen = expandedId === p.pattern_id;
                  return (
                    <Fragment key={p.pattern_id}>
                      <tr
                        onClick={() =>
                          setExpandedId(isOpen ? null : p.pattern_id)
                        }
                        className="cursor-pointer transition-colors hover:bg-[#161c27]"
                      >
                        <td className="py-2.5 pr-3">
                          <div className="flex items-start gap-2">
                            {isOpen ? (
                              <ChevronDown className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
                            ) : (
                              <ChevronRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
                            )}
                            <div>
                              <p className="font-mono text-xs text-slate-200 break-all">
                                {p.pattern}
                              </p>
                              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
                                <span className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-300">
                                  {p.category}
                                </span>
                                {p.service && (
                                  <span className="rounded bg-sky-500/10 border border-sky-500/20 px-1.5 py-0.5 font-mono text-sky-300">
                                    {p.service}
                                  </span>
                                )}
                                {p.http_status && (
                                  <span className="rounded bg-rose-500/10 border border-rose-500/20 px-1.5 py-0.5 font-mono text-rose-300">
                                    HTTP {p.http_status}
                                  </span>
                                )}
                                {p.sample_stack_trace && (
                                  <span className="rounded bg-indigo-500/15 border border-indigo-500/25 px-1.5 py-0.5 text-indigo-300">
                                    Stack Trace Preserved
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-100">
                          {p.count}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap font-mono text-slate-400">
                          {p.first_occurrence || "—"}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap font-mono text-slate-400">
                          {p.last_occurrence || "—"}
                        </td>
                        <td className="py-2.5 pl-3">
                          <span
                            className={`inline-block rounded border px-2 py-0.5 text-[10px] font-semibold uppercase ${badgeClass(
                              p.severity
                            )}`}
                          >
                            {p.severity}
                          </span>
                        </td>
                      </tr>
                      {isOpen && (
                        <tr className="bg-[#0a0d12]">
                          <td colSpan={5} className="px-6 py-3">
                            <div className="space-y-2 text-xs">
                              <div>
                                <span className="text-slate-400">Sample Raw Message: </span>
                                <span className="font-mono text-slate-200 break-all">
                                  {p.sample_message}
                                </span>
                              </div>
                              {p.request_ids.length > 0 && (
                                <div>
                                  <span className="text-slate-400">Sample Request IDs: </span>
                                  <span className="font-mono text-sky-300">
                                    {p.request_ids.join(", ")}
                                  </span>
                                </div>
                              )}
                              {p.sample_stack_trace && (
                                <pre className="mt-2 overflow-x-auto rounded-lg border border-[#232c3b] bg-[#11161f] p-3 font-mono text-[11px] leading-relaxed text-rose-200">
                                  {p.sample_stack_trace}
                                </pre>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Category Distribution & Preserved Stack Traces */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {categories.length > 0 && (
          <div className="rounded-xl border border-[#232c3b] bg-[#11161f] p-5">
            <h3 className="text-sm font-semibold text-slate-100">
              Error Category Distribution
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Share of total error occurrences grouped by failure domain
            </p>
            <div className="mt-4 h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={categories}
                  layout="vertical"
                  margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" horizontal={false} />
                  <XAxis type="number" stroke="#64748b" fontSize={11} />
                  <YAxis
                    type="category"
                    dataKey="category"
                    width={155}
                    stroke="#94a3b8"
                    fontSize={11}
                    tickFormatter={(v: string) =>
                      v.length > 22 ? `${v.slice(0, 20)}…` : v
                    }
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0d1118",
                      border: "1px solid #232c3b",
                      borderRadius: "8px",
                      fontSize: "12px",
                      color: "#e2e8f0",
                    }}
                    formatter={(val: number, _name, props) => [
                      `${val} occurrences (${props?.payload?.percentage ?? 0}%)`,
                      "Count",
                    ]}
                  />
                  <Bar dataKey="count" radius={[0, 4, 4, 0]}>
                    {categories.map((_, idx) => (
                      <Cell
                        key={idx}
                        fill={CHART_COLORS[idx % CHART_COLORS.length]}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        <div className="rounded-xl border border-[#232c3b] bg-[#11161f] p-5">
          <h3 className="text-sm font-semibold text-slate-100">
            Preserved Stack Traces ({stackTraces.length})
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            Multiline tracebacks extracted and preserved across deduplicated runs
          </p>
          {stackTraces.length === 0 ? (
            <p className="mt-4 text-xs text-slate-500">
              No multiline stack traces found in these logs.
            </p>
          ) : (
            <div className="mt-3 space-y-3 max-h-64 overflow-y-auto pr-1">
              {stackTraces.map((st, idx) => (
                <div
                  key={`${st.exception_type}-${idx}`}
                  className="rounded-lg border border-[#232c3b] bg-[#0a0d12] p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-semibold text-rose-300">
                      {st.exception_type}
                      {st.exception_message ? `: ${st.exception_message}` : ""}
                    </span>
                    <span className="rounded bg-rose-500/15 px-1.5 py-0.5 font-mono text-[10px] text-rose-300">
                      {st.occurrence_count}x
                    </span>
                  </div>
                  <pre className="mt-2 overflow-x-auto font-mono text-[11px] leading-relaxed text-slate-300">
                    {st.raw_trace}
                  </pre>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
