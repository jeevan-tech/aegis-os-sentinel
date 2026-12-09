"use client";

import {
  Activity,
  AlertTriangle,
  Flame,
  Lock,
  Radio,
  Radar,
  Shield,
} from "lucide-react";
import { useAegisStore } from "@/store/useAegisStore";

export default function Header() {
  const telemetry = useAegisStore((s) => s.telemetry);
  const sseStatus = useAegisStore((s) => s.sseStatus);
  const lastEvent = useAegisStore((s) => s.lastEvent);
  const busyAction = useAegisStore((s) => s.busyAction);
  const injectChaos = useAegisStore((s) => s.injectChaos);
  const probePartners = useAegisStore((s) => s.probePartners);

  const kpis = telemetry?.kpis;
  const openCount = kpis?.open_incidents_count ?? 0;

  return (
    <header className="glass-panel sticky top-0 z-40 border-x-0 border-t-0 px-4 py-3.5 sm:px-6 lg:px-8">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4">
        {/* Brand */}
        <div className="flex items-center gap-3.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-sky-400/40 bg-gradient-to-br from-sky-500/25 via-indigo-500/20 to-emerald-500/20 shadow-lg shadow-sky-500/15">
            <Shield className="h-5 w-5 text-sky-300" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold tracking-tight text-white sm:text-lg">
                AegisOS™ Sentinel
              </h1>
              <span className="rounded-md border border-sky-400/30 bg-sky-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-sky-300">
                v1.0
              </span>
            </div>
            <p className="text-xs text-slate-400">
              3D Enterprise Reliability • Deep-Layer SQL • Meta-AI Governance
            </p>
          </div>
        </div>

        {/* Live Telemetry Badges */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] ${
              sseStatus === "connected"
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                : "border-amber-500/40 bg-amber-500/10 text-amber-300"
            }`}
          >
            <Radio
              className={`h-3 w-3 ${
                sseStatus === "connected" ? "animate-pulse text-emerald-400" : "text-amber-400"
              }`}
            />
            <span>{sseStatus === "connected" ? "SSE LIVE" : "RECONNECTING"}</span>
            {lastEvent && (
              <span className="hidden text-slate-400 xl:inline">• {lastEvent.type}</span>
            )}
          </div>

          <div
            className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] ${
              openCount > 0
                ? "border-amber-500/40 bg-amber-500/10 text-amber-200"
                : "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
            }`}
          >
            <AlertTriangle className="h-3 w-3" />
            <span>{openCount} Open Incidents</span>
          </div>

          <div className="hidden items-center gap-1.5 rounded-full border border-slate-700/80 bg-slate-900/70 px-2.5 py-1 font-mono text-[11px] text-slate-300 md:flex">
            <Activity className="h-3 w-3 text-emerald-400" />
            <span>Drift: ${(kpis?.ledger_drift_usd ?? 0).toFixed(2)}</span>
          </div>

          <div className="hidden items-center gap-1.5 rounded-full border border-fuchsia-500/35 bg-fuchsia-500/10 px-2.5 py-1 font-mono text-[11px] text-fuchsia-200 lg:flex">
            <Lock className="h-3 w-3 text-fuchsia-300" />
            <span>
              Vault: {kpis?.hash_chain_valid ? "SHA-256 VERIFIED" : "CHECK"} ({kpis?.audit_entries_count ?? 0})
            </span>
          </div>
        </div>

        {/* Command Actions */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void injectChaos()}
            className="flex items-center gap-1.5 rounded-xl border border-amber-500/45 bg-amber-500/15 px-3.5 py-2 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25 disabled:opacity-50"
          >
            <Flame className="h-3.5 w-3.5 text-amber-400" />
            {busyAction === "chaos" ? "Injecting..." : "Simulate Fault"}
          </button>
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void probePartners("all")}
            className="flex items-center gap-1.5 rounded-xl border border-sky-400/45 bg-sky-500/20 px-3.5 py-2 text-xs font-semibold text-sky-100 transition hover:bg-sky-500/30 disabled:opacity-50"
          >
            <Radar className="h-3.5 w-3.5 text-sky-300" />
            {busyAction === "probe:all" ? "Probing..." : "Probe All"}
          </button>
        </div>
      </div>
    </header>
  );
}
