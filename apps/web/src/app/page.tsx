"use client";

import {
  Bot,
  Boxes,
  Network,
  ShieldCheck,
  TerminalSquare,
} from "lucide-react";
import Header from "@/components/Header";
import ToastStack from "@/components/ToastStack";
import ArchitectureTab from "@/components/tabs/ArchitectureTab";
import PartnerMeshTab from "@/components/tabs/PartnerMeshTab";
import DebuggerTab from "@/components/tabs/DebuggerTab";
import FmeaDeflectionTab from "@/components/tabs/FmeaDeflectionTab";
import MetaAiTab from "@/components/tabs/MetaAiTab";
import { useTelemetryStream } from "@/lib/sse";
import { useAegisStore } from "@/store/useAegisStore";
import type { TabId } from "@/lib/types";

const TABS: {
  id: TabId;
  label: string;
  icon: typeof Boxes;
}[] = [
  { id: "architecture", label: "Architecture & Stack", icon: Boxes },
  { id: "mesh", label: "Ecosystem & Rail Mesh", icon: Network },
  { id: "debugger", label: "Deep-Layer Debugger", icon: TerminalSquare },
  { id: "fmea", label: "Failure Eradication & AI Ops", icon: ShieldCheck },
  { id: "meta-ai", label: "Meta-AI Supervisor", icon: Bot },
];

export default function AegisCommandCenter() {
  useTelemetryStream();

  const activeTab = useAegisStore((s) => s.activeTab);
  const setActiveTab = useAegisStore((s) => s.setActiveTab);
  const telemetry = useAegisStore((s) => s.telemetry);
  const loading = useAegisStore((s) => s.loading);
  const fetchTelemetry = useAegisStore((s) => s.fetchTelemetry);

  const openCount = telemetry?.kpis.open_incidents_count ?? 0;
  const quarantinedCount = telemetry?.kpis.quarantined_agents_count ?? 0;

  return (
    <div className="flex min-h-screen flex-col">
      <Header />

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
        {/* 5-Tab Navigation Bar */}
        <nav
          aria-label="AegisOS Command Center Tabs"
          className="glass-panel mb-6 flex flex-wrap items-center gap-2 rounded-2xl p-2"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            const badge =
              tab.id === "debugger" && openCount > 0
                ? openCount
                : tab.id === "meta-ai" && quarantinedCount > 0
                  ? quarantinedCount
                  : null;

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition ${
                  active
                    ? "border border-sky-400/50 bg-sky-500/20 text-white shadow-md shadow-sky-500/10"
                    : "border border-transparent text-slate-400 hover:bg-white/[0.04] hover:text-slate-200"
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? "text-sky-300" : "text-slate-400"}`} />
                <span>{tab.label}</span>
                {badge !== null && (
                  <span className="rounded-full bg-amber-500/25 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {loading && !telemetry ? (
          <div className="glass-panel flex h-80 flex-col items-center justify-center rounded-2xl">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-sky-400 border-t-transparent" />
            <p className="mt-3 font-mono text-xs text-slate-400">
              Hydrating AegisOS™ Sentinel Telemetry Snapshot...
            </p>
          </div>
        ) : !telemetry ? (
          <div className="glass-panel flex h-80 flex-col items-center justify-center rounded-2xl p-6 text-center">
            <p className="text-sm font-semibold text-rose-300">
              Unable to connect to AegisOS Sentinel API
            </p>
            <p className="mt-1 font-mono text-xs text-slate-400">
              Ensure the FastAPI service is running and retry.
            </p>
            <button
              type="button"
              onClick={() => void fetchTelemetry()}
              className="mt-4 rounded-xl border border-sky-400/50 bg-sky-500/20 px-4 py-2 font-mono text-xs text-sky-200 hover:bg-sky-500/30"
            >
              Retry Connection
            </button>
          </div>
        ) : (
          <>
            {activeTab === "architecture" && <ArchitectureTab />}
            {activeTab === "mesh" && <PartnerMeshTab />}
            {activeTab === "debugger" && <DebuggerTab />}
            {activeTab === "fmea" && <FmeaDeflectionTab />}
            {activeTab === "meta-ai" && <MetaAiTab />}
          </>
        )}
      </main>

      <ToastStack />
    </div>
  );
}
