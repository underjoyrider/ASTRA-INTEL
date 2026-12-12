"use client";

import { useRef, useState } from "react";
import {
  AlertCircle,
  Cpu,
  FileUp,
  Loader2,
  Play,
  SlidersHorizontal,
  Trash2,
  Upload,
} from "lucide-react";
import { ServiceType, TimeWindow } from "@/lib/types";

interface LogInputPanelProps {
  rawLogs: string;
  onChangeRawLogs: (val: string) => void;
  uploadedFile: File | null;
  onSelectFile: (file: File | null) => void;
  serviceType: ServiceType;
  onChangeServiceType: (val: ServiceType) => void;
  timeWindow: TimeWindow;
  onChangeTimeWindow: (val: TimeWindow) => void;
  topN: number;
  onChangeTopN: (val: number) => void;
  maxLogBytes: number;
  isBusy: boolean;
  validationError: string | null;
  onAnalyze: () => void;
  onPreprocessOnly: () => void;
  activeSampleLabel: string | null;
}

export function LogInputPanel({
  rawLogs,
  onChangeRawLogs,
  uploadedFile,
  onSelectFile,
  serviceType,
  onChangeServiceType,
  timeWindow,
  onChangeTimeWindow,
  topN,
  onChangeTopN,
  maxLogBytes,
  isBusy,
  validationError,
  onAnalyze,
  onPreprocessOnly,
  activeSampleLabel,
}: LogInputPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [localFileError, setLocalFileError] = useState<string | null>(null);

  const handleFiles = (files: FileList | null) => {
    setLocalFileError(null);
    if (!files || files.length === 0) return;
    const file = files[0];
    const lower = file.name.toLowerCase();
    if (!lower.endsWith(".log") && !lower.endsWith(".txt")) {
      setLocalFileError("Unsupported file type. Please upload a .log or .txt file.");
      return;
    }
    if (file.size === 0) {
      setLocalFileError("The selected file is empty.");
      return;
    }
    if (file.size > maxLogBytes) {
      setLocalFileError(
        `File size (${(file.size / 1024 / 1024).toFixed(2)} MB) exceeds the ${(
          maxLogBytes /
          1024 /
          1024
        ).toFixed(1)} MB limit.`
      );
      return;
    }
    onSelectFile(file);
  };

  const lineCount = rawLogs ? rawLogs.split(/\r?\n/).filter((l) => l.trim()).length : 0;
  const byteSize = uploadedFile
    ? uploadedFile.size
    : new Blob([rawLogs]).size;

  const displayError = localFileError || validationError;

  return (
    <section className="rounded-xl border border-[#232c3b] bg-[#11161f] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1f2937] pb-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-slate-100">
              Incident Log Input
            </h2>
            {activeSampleLabel && (
              <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[11px] font-medium text-sky-300">
                Sample: {activeSampleLabel}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            Paste production logs directly or upload a <code className="font-mono text-slate-300">.log</code> /{" "}
            <code className="font-mono text-slate-300">.txt</code> file for deduplication and AI root-cause detection.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".log,.txt,text/plain"
            className="hidden"
            onChange={(e) => {
              handleFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            disabled={isBusy}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#2a3548] bg-[#161c27] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-500 disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5 text-sky-400" />
            Upload .log / .txt
          </button>
          {(rawLogs || uploadedFile) && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => {
                setLocalFileError(null);
                onSelectFile(null);
                onChangeRawLogs("");
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-500/25 bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Uploaded file pill */}
      {uploadedFile && (
        <div className="mt-3 flex items-center justify-between rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs">
          <div className="flex items-center gap-2 text-sky-200">
            <FileUp className="h-4 w-4 text-sky-400" />
            <span className="font-mono font-medium">{uploadedFile.name}</span>
            <span className="text-sky-300/70">
              ({(uploadedFile.size / 1024).toFixed(1)} KB)
            </span>
          </div>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onSelectFile(null)}
            className="text-sky-300 underline hover:text-white"
          >
            Remove file
          </button>
        </div>
      )}

      {/* Drag and drop + textarea */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          handleFiles(e.dataTransfer.files);
        }}
        className={`relative mt-3 rounded-lg border transition-colors ${
          dragActive
            ? "border-sky-400 bg-sky-500/5"
            : "border-[#232c3b] bg-[#0a0d12]"
        }`}
      >
        <textarea
          value={rawLogs}
          onChange={(e) => {
            setLocalFileError(null);
            if (uploadedFile) onSelectFile(null);
            onChangeRawLogs(e.target.value);
          }}
          disabled={isBusy}
          rows={11}
          spellCheck={false}
          placeholder={
            uploadedFile
              ? `File "${uploadedFile.name}" attached and ready for analysis. Remove the file if you want to paste raw text instead.`
              : "Paste raw application, Nginx, Python, Node.js, or PostgreSQL logs here...\nOr drag & drop a .log / .txt file onto this area."
          }
          className="w-full resize-y rounded-lg bg-transparent p-3.5 font-mono text-xs leading-relaxed text-slate-200 placeholder-slate-600 focus:outline-none disabled:opacity-60"
        />
        <div className="flex items-center justify-between border-t border-[#1c2432] px-3 py-1.5 text-[11px] font-mono text-slate-500">
          <span>
            {uploadedFile
              ? `Attached file: ${uploadedFile.name}`
              : `${lineCount.toLocaleString()} non-empty line(s)`}
          </span>
          <span>{(byteSize / 1024).toFixed(2)} KB / {(maxLogBytes / 1024 / 1024).toFixed(0)} MB max</span>
        </div>
      </div>

      {/* Validation error banner */}
      {displayError && (
        <div className="mt-3 flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{displayError}</span>
        </div>
      )}

      {/* Configuration controls + action buttons */}
      <div className="mt-4 flex flex-col gap-4 border-t border-[#1f2937] pt-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-slate-400">
              <SlidersHorizontal className="h-3 w-3" />
              Service Type
            </label>
            <select
              value={serviceType}
              onChange={(e) => onChangeServiceType(e.target.value as ServiceType)}
              disabled={isBusy}
              className="w-full rounded-lg border border-[#232c3b] bg-[#0a0d12] px-2.5 py-2 text-xs text-slate-200 focus:border-sky-500 focus:outline-none"
            >
              <option value="auto">Generic / Auto-detect</option>
              <option value="nginx">Nginx</option>
              <option value="python">Python</option>
              <option value="database">Database</option>
              <option value="nodejs">Node.js</option>
              <option value="generic">Generic</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-400">
              Analysis Time Window
            </label>
            <select
              value={timeWindow}
              onChange={(e) => onChangeTimeWindow(e.target.value as TimeWindow)}
              disabled={isBusy}
              className="w-full rounded-lg border border-[#232c3b] bg-[#0a0d12] px-2.5 py-2 text-xs text-slate-200 focus:border-sky-500 focus:outline-none"
            >
              <option value="all">Custom / All logs</option>
              <option value="1h">Last 1 hour</option>
              <option value="6h">Last 6 hours</option>
              <option value="24h">Last 24 hours</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-400">
              Top N Patterns
            </label>
            <select
              value={topN}
              onChange={(e) => onChangeTopN(Number(e.target.value))}
              disabled={isBusy}
              className="w-full rounded-lg border border-[#232c3b] bg-[#0a0d12] px-2.5 py-2 text-xs text-slate-200 focus:border-sky-500 focus:outline-none"
            >
              <option value={5}>Top 5 patterns</option>
              <option value={10}>Top 10 patterns</option>
              <option value={15}>Top 15 patterns</option>
              <option value={25}>Top 25 patterns</option>
              <option value={50}>Top 50 patterns</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={isBusy}
            onClick={onPreprocessOnly}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#2a3548] bg-[#161c27] px-3.5 py-2.5 text-xs font-medium text-slate-200 hover:border-slate-500 hover:bg-[#1c2432] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Cpu className="h-3.5 w-3.5 text-slate-400" />
            Preprocess Only
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={onAnalyze}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-sky-500 px-5 py-2.5 text-xs font-semibold text-slate-950 shadow-sm transition-colors hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isBusy ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Analyzing Incident...
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 fill-current" />
                Analyze Incident
              </>
            )}
          </button>
        </div>
      </div>
    </section>
  );
}
