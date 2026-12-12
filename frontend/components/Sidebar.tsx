"use client";

import {
  Activity,
  BookOpen,
  FileCode2,
  LayoutDashboard,
  Terminal,
  X,
} from "lucide-react";

export type NavSection = "overview" | "analyze" | "samples" | "docs";

interface SidebarProps {
  activeSection: NavSection;
  onSelect: (section: NavSection) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  hasResults: boolean;
}

const NAV_ITEMS: {
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
}[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "analyze", label: "Analyze Logs", icon: Terminal },
  { id: "samples", label: "Sample Logs", icon: FileCode2, badge: "3" },
  { id: "docs", label: "Documentation", icon: BookOpen },
];

export function Sidebar({
  activeSection,
  onSelect,
  mobileOpen,
  onCloseMobile,
  hasResults,
}: SidebarProps) {
  const navContent = (
    <div className="flex h-full flex-col justify-between bg-[#0d1118] border-r border-[#1f2937] px-3 py-5">
      <div>
        <div className="mb-6 flex items-center justify-between px-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/15 border border-sky-500/30 text-sky-400">
              <Activity className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm font-semibold tracking-tight text-slate-100">
                IncidentOps
              </p>
              <p className="text-[11px] text-slate-400">On-Call Log AI</p>
            </div>
          </div>
          <button
            onClick={onCloseMobile}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200 lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mb-2 px-2.5 text-[11px] font-medium uppercase tracking-wider text-slate-500">
          Workspace
        </p>

        <nav className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  onSelect(item.id);
                  onCloseMobile();
                }}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  active
                    ? "bg-sky-500/12 text-sky-300 border border-sky-500/25"
                    : "text-slate-400 hover:bg-[#151c27] hover:text-slate-200 border border-transparent"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4" />
                  {item.label}
                </span>
                {item.badge && (
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] font-mono text-slate-300">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="rounded-lg border border-[#1f2937] bg-[#11161f] p-3">
        <p className="text-xs font-medium text-slate-300">Pipeline Mode</p>
        <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
          Raw logs are preprocessed, deduplicated, and compressed locally before reaching the LLM.
        </p>
        <div className="mt-2.5 flex items-center gap-1.5 text-[11px]">
          <span
            className={`h-2 w-2 rounded-full ${
              hasResults ? "bg-emerald-400" : "bg-slate-500"
            }`}
          />
          <span className="text-slate-400">
            {hasResults ? "Active report loaded" : "Awaiting log input"}
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block lg:w-64 lg:shrink-0">{navContent}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 w-64">{navContent}</div>
        </div>
      )}
    </>
  );
}
