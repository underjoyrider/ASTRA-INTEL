"use client";

import {
  AlertOctagon,
  AlertTriangle,
  FileText,
  Fingerprint,
  Zap,
} from "lucide-react";
import { PreprocessingResult, TokenMetrics } from "@/lib/types";

interface OverviewStatsProps {
  preprocessing: PreprocessingResult | null;
  tokenMetrics: TokenMetrics | null;
}

export function OverviewStats({
  preprocessing,
  tokenMetrics,
}: OverviewStatsProps) {
  const cards = [
    {
      label: "Total Log Lines",
      value: preprocessing ? preprocessing.total_lines.toLocaleString() : "—",
      sub: preprocessing
        ? `${preprocessing.parsed_lines} parsed · ${preprocessing.detected_service}`
        : "Paste or upload logs",
      icon: FileText,
      accent: "text-sky-400 bg-sky-500/10 border-sky-500/20",
    },
    {
      label: "Total Errors",
      value: preprocessing ? preprocessing.total_errors.toLocaleString() : "—",
      sub: preprocessing
        ? `${preprocessing.stack_traces.length} unique stack trace(s)`
        : "ERROR & CRITICAL",
      icon: AlertOctagon,
      accent: "text-rose-400 bg-rose-500/10 border-rose-500/20",
    },
    {
      label: "Total Warnings",
      value: preprocessing ? preprocessing.total_warnings.toLocaleString() : "—",
      sub: preprocessing
        ? `${preprocessing.total_info} info/debug lines`
        : "WARN events",
      icon: AlertTriangle,
      accent: "text-amber-400 bg-amber-500/10 border-amber-500/20",
    },
    {
      label: "Unique Error Patterns",
      value: preprocessing
        ? preprocessing.unique_error_patterns.toLocaleString()
        : "—",
      sub: preprocessing
        ? `Showing top ${preprocessing.top_patterns.length} patterns`
        : "After deduplication",
      icon: Fingerprint,
      accent: "text-indigo-400 bg-indigo-500/10 border-indigo-500/20",
    },
    {
      label: "Token Reduction",
      value: tokenMetrics
        ? `${tokenMetrics.token_reduction_percentage.toFixed(1)}%`
        : "—",
      sub: tokenMetrics
        ? `${tokenMetrics.raw_tokens.toLocaleString()} → ${tokenMetrics.compressed_tokens.toLocaleString()} tokens`
        : "Raw vs compressed",
      icon: Zap,
      accent: "text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
    },
  ];

  return (
    <section aria-label="Overview statistics" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
      {cards.map((c) => {
        const Icon = c.icon;
        return (
          <div
            key={c.label}
            className="rounded-xl border border-[#232c3b] bg-[#11161f] p-4 transition-colors hover:border-[#324056]"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">{c.label}</span>
              <span className={`rounded-lg border p-1.5 ${c.accent}`}>
                <Icon className="h-3.5 w-3.5" />
              </span>
            </div>
            <p className="mt-2.5 font-mono text-2xl font-semibold tracking-tight text-slate-100">
              {c.value}
            </p>
            <p className="mt-1 truncate text-xs text-slate-500">{c.sub}</p>
          </div>
        );
      })}
    </section>
  );
}
