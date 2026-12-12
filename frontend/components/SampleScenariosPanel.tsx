"use client";

import { Database, FileCode2, Play, ServerCrash, Terminal } from "lucide-react";
import { SampleScenario } from "@/lib/types";

interface SampleScenariosPanelProps {
  samples: SampleScenario[];
  loading: boolean;
  onLoadSample: (sample: SampleScenario, autoAnalyze?: boolean) => void;
  compact?: boolean;
}

export function SampleScenariosPanel({
  samples,
  loading,
  onLoadSample,
  compact = false,
}: SampleScenariosPanelProps) {
  const iconFor = (id: string) => {
    if (id.includes("db")) return Database;
    if (id.includes("python")) return Terminal;
    if (id.includes("nginx")) return ServerCrash;
    return FileCode2;
  };

  return (
    <section className="rounded-xl border border-[#232c3b] bg-[#11161f] p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-slate-100">
              Sample Incident Scenarios
            </h2>
            <span className="rounded bg-amber-500/15 border border-amber-500/25 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-amber-300">
              Sample Data
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            Load realistic production outage logs directly into the analyzer to test preprocessing, token reduction, and AI root-cause detection.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-32 animate-pulse rounded-lg border border-[#232c3b] bg-[#0a0d12]"
            />
          ))}
        </div>
      ) : samples.length === 0 ? (
        <p className="text-xs text-slate-400">
          No sample datasets loaded. Ensure the FastAPI backend is running.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {samples.map((s) => {
            const Icon = iconFor(s.id);
            return (
              <div
                key={s.id}
                className="flex flex-col justify-between rounded-lg border border-[#232c3b] bg-[#0a0d12] p-4 transition-colors hover:border-[#344259]"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded-md border border-[#232c3b] bg-[#11161f] p-1.5 text-sky-400">
                        <Icon className="h-4 w-4" />
                      </span>
                      <div>
                        <h3 className="text-xs font-semibold text-slate-100">
                          {s.title}
                        </h3>
                        <p className="text-[11px] font-mono text-slate-500">
                          {s.service_type} · {s.line_count} lines
                        </p>
                      </div>
                    </div>
                  </div>
                  {!compact && (
                    <p className="mt-2.5 text-xs leading-relaxed text-slate-400">
                      {s.description}
                    </p>
                  )}
                  <p className="mt-2 text-[11px] text-slate-500">
                    Planted cause:{" "}
                    <span className="text-slate-300">{s.planted_root_cause}</span>
                  </p>
                </div>

                <div className="mt-3.5 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onLoadSample(s, false)}
                    className="flex-1 rounded-md border border-[#2a3548] bg-[#161c27] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-500"
                  >
                    Load into Input
                  </button>
                  <button
                    type="button"
                    onClick={() => onLoadSample(s, true)}
                    className="inline-flex items-center gap-1 rounded-md bg-sky-500/15 border border-sky-500/30 px-2.5 py-1.5 text-xs font-medium text-sky-300 hover:bg-sky-500/25"
                  >
                    <Play className="h-3 w-3" />
                    Run
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
