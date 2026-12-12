"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Terminal, X } from "lucide-react";
import { DocumentationPanel } from "@/components/DocumentationPanel";
import { AnalysisUiState, Header } from "@/components/Header";
import { LogInputPanel } from "@/components/LogInputPanel";
import { OverviewStats } from "@/components/OverviewStats";
import { ResultsDashboard } from "@/components/ResultsDashboard";
import { SampleScenariosPanel } from "@/components/SampleScenariosPanel";
import { NavSection, Sidebar } from "@/components/Sidebar";
import {
  analyzeIncident,
  fetchHealth,
  fetchSamples,
  preprocessLogs,
} from "@/lib/api";
import { downloadJsonReport, downloadPdfReport } from "@/lib/exportReport";
import {
  AnalyzeResponse,
  HealthResponse,
  SampleScenario,
  ServiceType,
  TimeWindow,
} from "@/lib/types";

export default function HomePage() {
  const [activeSection, setActiveSection] = useState<NavSection>("overview");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);

  const [samples, setSamples] = useState<SampleScenario[]>([]);
  const [samplesLoading, setSamplesLoading] = useState(true);

  const [rawLogs, setRawLogs] = useState("");
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [serviceType, setServiceType] = useState<ServiceType>("auto");
  const [timeWindow, setTimeWindow] = useState<TimeWindow>("all");
  const [topN, setTopN] = useState<number>(10);
  const [activeSampleLabel, setActiveSampleLabel] = useState<string | null>(null);

  const [analysisState, setAnalysisState] = useState<AnalysisUiState>("idle");
  const [validationError, setValidationError] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const [result, setResult] = useState<AnalyzeResponse | null>(null);
  const inFlightRef = useRef(false);

  useEffect(() => {
    fetchHealth()
      .then((h) => {
        setHealth(h);
        setHealthError(null);
      })
      .catch((err) => {
        setHealthError(
          err instanceof Error ? err.message : "Unable to connect to backend API."
        );
      });

    fetchSamples()
      .then((list) => setSamples(list))
      .catch(() => setSamples([]))
      .finally(() => setSamplesLoading(false));
  }, []);

  const maxLogBytes = health?.max_log_bytes ?? 5 * 1024 * 1024;
  const isBusy =
    analysisState === "preprocessing" || analysisState === "analyzing";

  const validateBeforeSubmit = (
    overrideLogs?: string,
    overrideFile?: File | null
  ): boolean => {
    setValidationError(null);
    const targetFile = overrideFile !== undefined ? overrideFile : uploadedFile;
    const targetLogs = overrideLogs !== undefined ? overrideLogs : rawLogs;

    if (!targetFile && (!targetLogs || !targetLogs.trim())) {
      setValidationError(
        "Please paste raw logs or upload a .log / .txt file before running analysis."
      );
      return false;
    }
    if (!targetFile && new Blob([targetLogs]).size > maxLogBytes) {
      setValidationError(
        `Log input exceeds the ${(maxLogBytes / 1024 / 1024).toFixed(1)} MB limit.`
      );
      return false;
    }
    return true;
  };

  const runPreprocessOnly = async () => {
    if (inFlightRef.current || !validateBeforeSubmit()) return;
    inFlightRef.current = true;
    setToast(null);
    setAnalysisState("preprocessing");

    try {
      const prepRes = await preprocessLogs({
        rawLogs,
        file: uploadedFile,
        serviceType,
        timeWindow,
        topN,
      });
      setResult({
        preprocessing: prepRes.preprocessing,
        token_metrics: prepRes.token_metrics,
        ai_analysis: null,
        ai_status: {
          status: "skipped",
          provider: health?.llm_provider ?? null,
          model: health?.llm_model ?? null,
          latency_ms: null,
          error_message: null,
        },
      });
      setAnalysisState("partial");
      setToast({
        type: "success",
        message: `Preprocessed ${prepRes.preprocessing.total_lines} lines (${prepRes.token_metrics.token_reduction_percentage.toFixed(
          1
        )}% token reduction).`,
      });
    } catch (err) {
      setAnalysisState("error");
      const msg = err instanceof Error ? err.message : "Preprocessing failed.";
      setValidationError(msg);
      setToast({ type: "error", message: msg });
    } finally {
      inFlightRef.current = false;
    }
  };

  const runFullAnalysis = async (overrides?: {
    rawLogs?: string;
    file?: File | null;
    serviceType?: ServiceType;
  }) => {
    if (
      inFlightRef.current ||
      !validateBeforeSubmit(overrides?.rawLogs, overrides?.file)
    ) {
      return;
    }
    inFlightRef.current = true;
    setToast(null);
    setAnalysisState("analyzing");

    try {
      const res = await analyzeIncident({
        rawLogs: overrides?.rawLogs ?? rawLogs,
        file: overrides?.file !== undefined ? overrides.file : uploadedFile,
        serviceType: overrides?.serviceType ?? serviceType,
        timeWindow,
        topN,
      });
      setResult(res);
      if (res.ai_status.status === "completed") {
        setAnalysisState("completed");
        setToast({
          type: "success",
          message: `Incident analysis complete (${res.token_metrics.token_reduction_percentage.toFixed(
            1
          )}% token reduction).`,
        });
      } else {
        setAnalysisState("partial");
        setToast({
          type: "error",
          message:
            res.ai_status.error_message ||
            "Preprocessing succeeded, but AI analysis could not complete.",
        });
      }
    } catch (err) {
      setAnalysisState("error");
      const msg = err instanceof Error ? err.message : "Analysis request failed.";
      setValidationError(msg);
      setToast({ type: "error", message: msg });
    } finally {
      inFlightRef.current = false;
    }
  };

  const handleLoadSample = (sample: SampleScenario, autoAnalyze = false) => {
    setValidationError(null);
    setUploadedFile(null);
    setRawLogs(sample.content);
    setServiceType(sample.service_type);
    setActiveSampleLabel(sample.title);
    if (activeSection === "samples" || activeSection === "docs") {
      setActiveSection("analyze");
    }
    if (autoAnalyze) {
      void runFullAnalysis({
        rawLogs: sample.content,
        file: null,
        serviceType: sample.service_type,
      });
    } else {
      setToast({
        type: "success",
        message: `Loaded sample scenario: ${sample.title}`,
      });
    }
  };

  return (
    <div className="flex min-h-screen bg-[#0a0d12] text-slate-200">
      <Sidebar
        activeSection={activeSection}
        onSelect={setActiveSection}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        hasResults={result !== null}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Header
          health={health}
          healthError={healthError}
          analysisState={analysisState}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          canExport={result !== null}
          onExportJson={() => result && downloadJsonReport(result)}
          onExportPdf={() => result && downloadPdfReport(result)}
        />

        <main className="mx-auto w-full max-w-7xl flex-1 space-y-5 px-4 py-6 sm:px-6">
          {toast && (
            <div
              className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-xs ${
                toast.type === "success"
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
                  : "border-rose-500/30 bg-rose-500/10 text-rose-200"
              }`}
            >
              <div className="flex items-center gap-2">
                {toast.type === "success" ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
                )}
                <span>{toast.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="text-slate-400 hover:text-white"
                aria-label="Dismiss notification"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {(activeSection === "overview" || activeSection === "analyze") && (
            <OverviewStats
              preprocessing={result?.preprocessing ?? null}
              tokenMetrics={result?.token_metrics ?? null}
            />
          )}

          {activeSection === "overview" && (
            <>
              <SampleScenariosPanel
                samples={samples}
                loading={samplesLoading}
                onLoadSample={handleLoadSample}
                compact
              />
              <LogInputPanel
                rawLogs={rawLogs}
                onChangeRawLogs={(v) => {
                  setActiveSampleLabel(null);
                  setRawLogs(v);
                }}
                uploadedFile={uploadedFile}
                onSelectFile={(f) => {
                  setActiveSampleLabel(null);
                  setUploadedFile(f);
                }}
                serviceType={serviceType}
                onChangeServiceType={setServiceType}
                timeWindow={timeWindow}
                onChangeTimeWindow={setTimeWindow}
                topN={topN}
                onChangeTopN={setTopN}
                maxLogBytes={maxLogBytes}
                isBusy={isBusy}
                validationError={validationError}
                onAnalyze={() => void runFullAnalysis()}
                onPreprocessOnly={() => void runPreprocessOnly()}
                activeSampleLabel={activeSampleLabel}
              />
            </>
          )}

          {activeSection === "analyze" && (
            <LogInputPanel
              rawLogs={rawLogs}
              onChangeRawLogs={(v) => {
                setActiveSampleLabel(null);
                setRawLogs(v);
              }}
              uploadedFile={uploadedFile}
              onSelectFile={(f) => {
                setActiveSampleLabel(null);
                setUploadedFile(f);
              }}
              serviceType={serviceType}
              onChangeServiceType={setServiceType}
              timeWindow={timeWindow}
              onChangeTimeWindow={setTimeWindow}
              topN={topN}
              onChangeTopN={setTopN}
              maxLogBytes={maxLogBytes}
              isBusy={isBusy}
              validationError={validationError}
              onAnalyze={() => void runFullAnalysis()}
              onPreprocessOnly={() => void runPreprocessOnly()}
              activeSampleLabel={activeSampleLabel}
            />
          )}

          {activeSection === "samples" && (
            <SampleScenariosPanel
              samples={samples}
              loading={samplesLoading}
              onLoadSample={handleLoadSample}
            />
          )}

          {activeSection === "docs" && <DocumentationPanel />}

          {(activeSection === "overview" || activeSection === "analyze") && (
            result ? (
              <ResultsDashboard
                result={result}
                onExportJson={() => downloadJsonReport(result)}
                onExportPdf={() => downloadPdfReport(result)}
              />
            ) : (
              <section className="rounded-xl border border-dashed border-[#232c3b] bg-[#11161f]/60 px-6 py-12 text-center">
                <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg border border-[#232c3b] bg-[#0a0d12] text-slate-400">
                  <Terminal className="h-5 w-5" />
                </div>
                <h3 className="mt-3 text-sm font-semibold text-slate-200">
                  No Incident Analysis Loaded
                </h3>
                <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-400">
                  Paste production logs, upload a <code className="font-mono">.log</code> / <code className="font-mono">.txt</code> file, or load one of the three sample incident scenarios above and click <strong className="text-slate-200">Analyze Incident</strong>.
                </p>
              </section>
            )
          )}
        </main>
      </div>
    </div>
  );
}
