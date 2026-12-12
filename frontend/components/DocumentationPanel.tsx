"use client";

import { BookOpen, Cpu, KeyRound, Layers, ShieldCheck } from "lucide-react";

export function DocumentationPanel() {
  return (
    <section className="space-y-4">
      <div className="rounded-xl border border-[#232c3b] bg-[#11161f] p-5">
        <div className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-sky-400" />
          <h2 className="text-base font-semibold text-slate-100">
            Architecture &amp; Preprocessing Documentation
          </h2>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-slate-400">
          Incident Log Analyzer separates deterministic log preprocessing from LLM-based root cause reasoning. Raw logs are parsed, normalized, deduplicated, and condensed into a structured summary before ever touching the LLM API.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="rounded-lg border border-[#232c3b] bg-[#0a0d12] p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
              <Layers className="h-4 w-4 text-sky-400" />
              1. Multi-Format Parsing &amp; Stack Preservation
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              Supports Nginx access &amp; error logs, Python application loggers &amp; tracebacks, PostgreSQL/DB logs, Node.js/JSON logs, Syslog, and unstructured fallback lines. Multiline tracebacks are extracted and linked to parent error patterns without being dropped during deduplication.
            </p>
          </div>

          <div className="rounded-lg border border-[#232c3b] bg-[#0a0d12] p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
              <Cpu className="h-4 w-4 text-emerald-400" />
              2. Semantic Normalization &amp; Deduplication
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              Ephemeral tokens (UUIDs, IP addresses, request IDs, durations, socket FDs) are normalized while preserving service names, HTTP status codes, exception types, and environment variable names. Each unique pattern tracks total count, first occurrence, and last occurrence.
            </p>
          </div>

          <div className="rounded-lg border border-[#232c3b] bg-[#0a0d12] p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
              <ShieldCheck className="h-4 w-4 text-indigo-400" />
              3. Grounded SRE Prompting &amp; Validation
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              The LLM receives only the compressed summary and is constrained to cite observed log evidence, distinguish facts from hypotheses, avoid automatic remediation, and return strict JSON validated with Pydantic.
            </p>
          </div>

          <div className="rounded-lg border border-[#232c3b] bg-[#0a0d12] p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
              <KeyRound className="h-4 w-4 text-amber-400" />
              4. Backend LLM Configuration
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              API keys live strictly on the backend via <code className="font-mono text-slate-300">GEMINI_API_KEY</code> or{" "}
              <code className="font-mono text-slate-300">OPENAI_API_KEY</code> (with{" "}
              <code className="font-mono text-slate-300">LLM_PROVIDER=openai</code>). Preprocessing and token savings metrics always operate even without an LLM key.
            </p>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-[#232c3b] bg-[#11161f] p-5">
        <h3 className="text-sm font-semibold text-slate-100">REST API Endpoints</h3>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#232c3b] text-slate-400">
                <th className="py-2 pr-4 font-medium">Method</th>
                <th className="py-2 pr-4 font-medium">Endpoint</th>
                <th className="py-2 font-medium">Purpose</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1c2432] text-slate-300">
              <tr>
                <td className="py-2 pr-4 font-mono text-emerald-400">GET</td>
                <td className="py-2 pr-4 font-mono">/api/health</td>
                <td className="py-2 text-slate-400">Backend &amp; LLM provider readiness status</td>
              </tr>
              <tr>
                <td className="py-2 pr-4 font-mono text-emerald-400">GET</td>
                <td className="py-2 pr-4 font-mono">/api/samples</td>
                <td className="py-2 text-slate-400">Fetch the 3 built-in production incident datasets</td>
              </tr>
              <tr>
                <td className="py-2 pr-4 font-mono text-sky-400">POST</td>
                <td className="py-2 pr-4 font-mono">/api/preprocess</td>
                <td className="py-2 text-slate-400">Run parsing, deduplication, compression, and token counting (no LLM call)</td>
              </tr>
              <tr>
                <td className="py-2 pr-4 font-mono text-sky-400">POST</td>
                <td className="py-2 pr-4 font-mono">/api/analyze</td>
                <td className="py-2 text-slate-400">Run full preprocessing + token measurement + structured LLM incident analysis</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
