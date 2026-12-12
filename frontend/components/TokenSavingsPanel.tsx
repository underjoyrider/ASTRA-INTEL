"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight, Cpu, Zap } from "lucide-react";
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
import { TokenMetrics } from "@/lib/types";

interface TokenSavingsPanelProps {
  tokenMetrics: TokenMetrics;
  compressedSummary: string;
}

export function TokenSavingsPanel({
  tokenMetrics,
  compressedSummary,
}: TokenSavingsPanelProps) {
  const [showSummary, setShowSummary] = useState(false);

  const chartData = [
    { name: "Raw Logs", tokens: tokenMetrics.raw_tokens, fill: "#64748b" },
    {
      name: "Compressed Summary",
      tokens: tokenMetrics.compressed_tokens,
      fill: "#10b981",
    },
  ];

  const savedTokens = Math.max(
    0,
    tokenMetrics.raw_tokens - tokenMetrics.compressed_tokens
  );

  return (
    <div className="rounded-xl border border-[#232c3b] bg-[#11161f] p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1f2937] pb-3.5">
        <div className="flex items-center gap-2">
          <Zap className="h-4 w-4 text-emerald-400" />
          <h3 className="text-sm font-semibold text-slate-100">
            Token Usage &amp; Compression Efficiency
          </h3>
        </div>
        <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-xs font-semibold text-emerald-300">
          {tokenMetrics.token_reduction_percentage.toFixed(2)}% reduction
        </span>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-lg border border-[#232c3b] bg-[#0a0d12] p-3">
              <p className="text-[11px] text-slate-400">Raw Input Tokens</p>
              <p className="mt-1 font-mono text-lg font-semibold text-slate-200">
                {tokenMetrics.raw_tokens.toLocaleString()}
              </p>
              <p className="text-[11px] font-mono text-slate-500">
                {(tokenMetrics.raw_bytes / 1024).toFixed(2)} KB ·{" "}
                {tokenMetrics.raw_chars.toLocaleString()} chars
              </p>
            </div>

            <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 p-3">
              <p className="text-[11px] text-emerald-300">Compressed Tokens</p>
              <p className="mt-1 font-mono text-lg font-semibold text-emerald-300">
                {tokenMetrics.compressed_tokens.toLocaleString()}
              </p>
              <p className="text-[11px] font-mono text-emerald-400/70">
                {(tokenMetrics.compressed_bytes / 1024).toFixed(2)} KB ·{" "}
                {tokenMetrics.compressed_chars.toLocaleString()} chars
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-[#232c3b] bg-[#0a0d12] p-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Tokens Saved per Request</span>
              <span className="font-mono font-semibold text-emerald-300">
                -{savedTokens.toLocaleString()} tokens
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-emerald-400"
                style={{
                  width: `${Math.max(
                    0,
                    Math.min(100, tokenMetrics.token_reduction_percentage)
                  )}%`,
                }}
              />
            </div>
            <p className="mt-2.5 text-[11px] leading-relaxed text-slate-400">
              <span className="font-medium text-slate-300">Tokenizer:</span>{" "}
              {tokenMetrics.tokenizer_name}. {tokenMetrics.methodology_note}
            </p>
          </div>
        </div>

        <div className="h-52 w-full rounded-lg border border-[#232c3b] bg-[#0a0d12] p-3">
          <p className="mb-2 text-xs font-medium text-slate-400">
            Raw vs. Compressed Token Comparison
          </p>
          <div className="h-40 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                margin={{ top: 8, right: 16, left: 4, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" vertical={false} />
                <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#64748b" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0d1118",
                    border: "1px solid #232c3b",
                    borderRadius: "8px",
                    fontSize: "12px",
                    color: "#e2e8f0",
                  }}
                />
                <Bar dataKey="tokens" radius={[6, 6, 0, 0]} barSize={54}>
                  {chartData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Collapsible exact compressed summary sent to LLM */}
      <div className="mt-4 rounded-lg border border-[#232c3b] bg-[#0a0d12]">
        <button
          type="button"
          onClick={() => setShowSummary((v) => !v)}
          className="flex w-full items-center justify-between px-3.5 py-2.5 text-xs font-medium text-slate-300 hover:text-white"
        >
          <span className="flex items-center gap-2">
            <Cpu className="h-3.5 w-3.5 text-sky-400" />
            Inspect Compressed Summary Sent to LLM
          </span>
          {showSummary ? (
            <ChevronDown className="h-4 w-4 text-slate-500" />
          ) : (
            <ChevronRight className="h-4 w-4 text-slate-500" />
          )}
        </button>
        {showSummary && (
          <pre className="max-h-80 overflow-auto border-t border-[#1f2937] p-3.5 font-mono text-[11px] leading-relaxed text-slate-300">
            {compressedSummary}
          </pre>
        )}
      </div>
    </div>
  );
}
