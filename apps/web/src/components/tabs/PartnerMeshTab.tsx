"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Cpu,
  Radar,
  ShieldAlert,
} from "lucide-react";
import { useAegisStore } from "@/store/useAegisStore";

type MeshFilter = "all" | "banking" | "software" | "alerts";

export default function PartnerMeshTab() {
  const telemetry = useAegisStore((s) => s.telemetry);
  const selectedPartnerId = useAegisStore((s) => s.selectedPartnerId);
  const setSelectedPartnerId = useAegisStore((s) => s.setSelectedPartnerId);
  const busyAction = useAegisStore((s) => s.busyAction);
  const probePartners = useAegisStore((s) => s.probePartners);
  const setActiveTab = useAegisStore((s) => s.setActiveTab);

  const [filter, setFilter] = useState<MeshFilter>("all");

  if (!telemetry) return null;

  const filtered = telemetry.partners.filter((p) => {
    if (filter === "banking") return p.category === "banking";
    if (filter === "software") return p.category === "software";
    if (filter === "alerts") return p.status !== "healthy";
    return true;
  });

  const filters: { id: MeshFilter; label: string; count: number }[] = [
    { id: "all", label: "All Nodes", count: telemetry.partners.length },
    {
      id: "banking",
      label: "Financial Rails",
      count: telemetry.partners.filter((p) => p.category === "banking").length,
    },
    {
      id: "software",
      label: "Enterprise SaaS",
      count: telemetry.partners.filter((p) => p.category === "software").length,
    },
    {
      id: "alerts",
      label: "Alerts Only",
      count: telemetry.partners.filter((p) => p.status !== "healthy").length,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="glass-panel flex flex-wrap items-center justify-between gap-4 rounded-2xl p-4">
        <div className="flex flex-wrap items-center gap-2">
          {filters.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                filter === f.id
                  ? "border-sky-400/60 bg-sky-500/20 text-white"
                  : "border-slate-700/70 bg-slate-900/60 text-slate-300 hover:border-slate-500"
              }`}
            >
              <span>{f.label}</span>
              <span className="rounded-md bg-slate-950/80 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                {f.count}
              </span>
            </button>
          ))}
        </div>

        {selectedPartnerId && (
          <button
            type="button"
            onClick={() => setSelectedPartnerId(null)}
            className="font-mono text-xs text-sky-300 hover:underline"
          >
            Clear 3D Selection ({selectedPartnerId})
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="glass-panel flex flex-col items-center justify-center rounded-2xl p-12 text-center">
          <CheckCircle2 className="h-10 w-10 text-emerald-400" />
          <h3 className="mt-3 text-base font-semibold text-white">
            Zero Active Partner Alerts
          </h3>
          <p className="mt-1 text-xs text-slate-400">
            All 12 financial rails and enterprise SaaS connectors have CLOSED circuit breakers.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((p) => {
            const isHighlighted = selectedPartnerId === p.id;
            const isHealthy = p.status === "healthy";
            const isProbing = busyAction === `probe:${p.id}`;

            return (
              <div
                key={p.id}
                className={`glass-panel glass-panel-hover flex flex-col justify-between rounded-2xl p-5 transition ${
                  isHighlighted
                    ? "ring-2 ring-sky-400/70"
                    : !isHealthy
                      ? "border-amber-500/40"
                      : ""
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`rounded-xl border p-2 ${
                          p.category === "banking"
                            ? "border-sky-400/30 bg-sky-500/10 text-sky-300"
                            : "border-indigo-400/30 bg-indigo-500/10 text-indigo-300"
                        }`}
                      >
                        {p.category === "banking" ? (
                          <Building2 className="h-4 w-4" />
                        ) : (
                          <Cpu className="h-4 w-4" />
                        )}
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-white">{p.name}</h3>
                        <p className="font-mono text-[11px] text-slate-400">{p.protocol}</p>
                      </div>
                    </div>

                    <span
                      className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                        p.circuit_state === "CLOSED"
                          ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                          : p.circuit_state === "HALF-OPEN"
                            ? "border-amber-500/45 bg-amber-500/15 text-amber-300"
                            : "border-rose-500/50 bg-rose-500/15 text-rose-300"
                      }`}
                    >
                      {p.circuit_state}
                    </span>
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-slate-800 bg-slate-950/60 p-3 font-mono">
                    <div>
                      <div className="text-[10px] text-slate-500">LATENCY</div>
                      <div
                        className={`text-xs font-bold ${
                          p.latency_ms > 100 ? "text-amber-300" : "text-emerald-300"
                        }`}
                      >
                        {p.latency_ms} ms
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">UPTIME</div>
                      <div className="text-xs font-bold text-white">
                        {p.uptime_pct.toFixed(2)}%
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">VOLUME</div>
                      <div className="truncate text-xs font-bold text-sky-300">
                        {p.annual_volume}
                      </div>
                    </div>
                  </div>

                  {p.active_alert && (
                    <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-200">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                      <span className="leading-relaxed">{p.active_alert}</span>
                    </div>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-800/80 pt-3">
                  <span className="font-mono text-[11px] text-slate-400">ID: {p.id}</span>
                  <div className="flex items-center gap-2">
                    {!isHealthy && (
                      <button
                        type="button"
                        onClick={() => setActiveTab("debugger")}
                        className="flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1.5 font-mono text-[11px] text-amber-200 hover:bg-amber-500/25"
                      >
                        <ShieldAlert className="h-3 w-3" />
                        Debug
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => void probePartners(p.id)}
                      className="flex items-center gap-1.5 rounded-lg border border-sky-400/40 bg-sky-500/15 px-3 py-1.5 font-mono text-[11px] font-semibold text-sky-200 transition hover:bg-sky-500/25 disabled:opacity-50"
                    >
                      <Radar className="h-3 w-3" />
                      {isProbing ? "Probing..." : "Run Probe"}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
