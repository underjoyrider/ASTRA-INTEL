"use client";

import {
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  Menu,
  ShieldAlert,
  Sparkles,
  WifiOff,
} from "lucide-react";
import { HealthResponse } from "@/lib/types";

export type AnalysisUiState =
  | "idle"
  | "preprocessing"
  | "analyzing"
  | "completed"
  | "partial"
  | "error";

interface HeaderProps {
  health: HealthResponse | null;
  healthError: string | null;
  analysisState: AnalysisUiState;
  onOpenMobileMenu: () => void;
  canExport: boolean;
  onExportJson: () => void;
  onExportPdf: () => void;
}

export function Header({
  health,
  healthError,
  analysisState,
  onOpenMobileMenu,
  canExport,
  onExportJson,
  onExportPdf,
}: HeaderProps) {
  const statusChip = () => {
    switch (analysisState) {
      case "preprocessing":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-xs font-medium text-sky-300">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Preprocessing Logs
          </span>
        );
      case "analyzing":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1 text-xs font-medium text-indigo-300">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Running AI Root Cause Analysis
          </span>
        );
      case "completed":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Analysis Complete
          </span>
        );
      case "partial":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-300">
            <ShieldAlert className="h-3.5 w-3.5" />
            Preprocessed (AI Pending)
          </span>
        );
      case "error":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-xs font-medium text-rose-300">
            <ShieldAlert className="h-3.5 w-3.5" />
            Analysis Error
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-800/70 px-2.5 py-1 text-xs font-medium text-slate-300">
            Ready
          </span>
        );
    }
  };

  return (
    <header className="sticky top-0 z-30 border-b border-[#1f2937] bg-[#0a0d12]/95 backdrop-blur">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <button
            onClick={onOpenMobileMenu}
            className="rounded-lg border border-[#232c3b] bg-[#11161f] p-2 text-slate-300 hover:bg-[#161c27] lg:hidden"
            aria-label="Open navigation menu"
          >
            <Menu className="h-4 w-4" />
          </button>
          <div>
            <h1 className="text-base font-semibold tracking-tight text-slate-100 sm:text-lg">
              Incident Log Analyzer
            </h1>
            <p className="text-xs text-slate-400">
              AI-Powered Root Cause Detection &amp; Log Compression for On-Call Engineers
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {healthError ? (
            <span
              title={healthError}
              className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-xs font-medium text-rose-300"
            >
              <WifiOff className="h-3.5 w-3.5" />
              Backend Offline
            </span>
          ) : health ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#232c3b] bg-[#11161f] px-2.5 py-1 text-xs text-slate-300">
              <span
                className={`h-2 w-2 rounded-full ${
                  health.llm_configured ? "bg-emerald-400" : "bg-amber-400"
                }`}
              />
              <Sparkles className="h-3 w-3 text-slate-400" />
              <span>
                {health.llm_configured
                  ? `${health.llm_provider} (${health.llm_model})`
                  : `${health.llm_provider} key not set`}
              </span>
            </span>
          ) : null}

          {statusChip()}

          {canExport && (
            <div className="flex items-center gap-1.5 pl-1">
              <button
                onClick={onExportJson}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#232c3b] bg-[#11161f] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-600 hover:bg-[#161c27]"
              >
                <Download className="h-3.5 w-3.5 text-sky-400" />
                JSON
              </button>
              <button
                onClick={onExportPdf}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#232c3b] bg-[#11161f] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-600 hover:bg-[#161c27]"
              >
                <FileText className="h-3.5 w-3.5 text-emerald-400" />
                PDF
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
