"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight, Clock } from "lucide-react";
import { ChronologicalEvent, TimelineEvent } from "@/lib/types";

interface IncidentTimelineProps {
  aiTimeline: TimelineEvent[];
  fallbackEvents: ChronologicalEvent[];
}

function severityStyle(sev: string): string {
  const s = sev.toLowerCase();
  if (s === "critical" || s === "fatal") {
    return "border-rose-500/40 bg-rose-500/15 text-rose-300";
  }
  if (s === "high" || s === "error") {
    return "border-orange-500/40 bg-orange-500/15 text-orange-300";
  }
  if (s === "medium" || s === "warn" || s === "warning") {
    return "border-amber-500/40 bg-amber-500/15 text-amber-300";
  }
  return "border-sky-500/30 bg-sky-500/10 text-sky-300";
}

function dotColor(sev: string): string {
  const s = sev.toLowerCase();
  if (s === "critical" || s === "fatal") return "bg-rose-400";
  if (s === "high" || s === "error") return "bg-orange-400";
  if (s === "medium" || s === "warn" || s === "warning") return "bg-amber-400";
  return "bg-sky-400";
}

export function IncidentTimeline({
  aiTimeline,
  fallbackEvents,
}: IncidentTimelineProps) {
  const useAi = aiTimeline.length > 0;
  const items: TimelineEvent[] = useAi
    ? aiTimeline
    : fallbackEvents.slice(0, 20).map((ev) => ({
        timestamp: ev.timestamp || "unknown",
        event: ev.message,
        severity: ev.level,
        related_error: ev.service ? `service=${ev.service}` : "",
      }));

  const [expanded, setExpanded] = useState<Record<number, boolean>>({ 0: true });

  const toggleAll = (open: boolean) => {
    const next: Record<number, boolean> = {};
    items.forEach((_, idx) => {
      next[idx] = open;
    });
    setExpanded(next);
  };

  return (
    <div className="rounded-xl border border-[#232c3b] bg-[#11161f] p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1f2937] pb-3.5">
        <div className="flex items-center gap-2">
          <Clock className="h-4 w-4 text-sky-400" />
          <h3 className="text-sm font-semibold text-slate-100">
            Incident Timeline
          </h3>
          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] font-mono text-slate-300">
            {items.length} events
          </span>
          {!useAi && (
            <span className="rounded border border-slate-700 bg-slate-800/70 px-2 py-0.5 text-[10px] text-slate-400">
              Preprocessed Events
            </span>
          )}
        </div>

        {items.length > 0 && (
          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => toggleAll(true)}
              className="text-slate-400 hover:text-slate-200"
            >
              Expand all
            </button>
            <span className="text-slate-600">|</span>
            <button
              type="button"
              onClick={() => toggleAll(false)}
              className="text-slate-400 hover:text-slate-200"
            >
              Collapse all
            </button>
          </div>
        )}
      </div>

      {items.length === 0 ? (
        <p className="mt-4 text-xs text-slate-400">
          No chronological events were extracted from these logs.
        </p>
      ) : (
        <div className="mt-4 space-y-2">
          {items.map((ev, idx) => {
            const isOpen = !!expanded[idx];
            return (
              <div
                key={`${ev.timestamp}-${idx}`}
                className="rounded-lg border border-[#1f2937] bg-[#0a0d12] transition-colors hover:border-[#2e3b50]"
              >
                <button
                  type="button"
                  onClick={() =>
                    setExpanded((prev) => ({ ...prev, [idx]: !prev[idx] }))
                  }
                  className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${dotColor(ev.severity)}`} />
                    <span className="shrink-0 font-mono text-xs text-slate-400">
                      {ev.timestamp || "unknown"}
                    </span>
                    <span
                      className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${severityStyle(
                        ev.severity
                      )}`}
                    >
                      {ev.severity}
                    </span>
                    <span className="truncate text-xs font-medium text-slate-200">
                      {ev.event}
                    </span>
                  </div>
                  {isOpen ? (
                    <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
                  ) : (
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
                  )}
                </button>

                {isOpen && (
                  <div className="border-t border-[#1a2230] px-4 py-2.5 text-xs">
                    <p className="text-slate-300 leading-relaxed">{ev.event}</p>
                    {ev.related_error && (
                      <div className="mt-2 rounded border border-[#232c3b] bg-[#11161f] px-2.5 py-1.5 font-mono text-[11px] text-slate-400 break-all">
                        Related: {ev.related_error}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
