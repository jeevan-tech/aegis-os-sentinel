"use client";

import dynamic from "next/dynamic";
import {
  ArrowRight,
  CheckCircle2,
  Cpu,
  Database,
  Globe2,
  Layers,
  ShieldAlert,
  Sparkles,
  Timer,
  TrendingUp,
} from "lucide-react";
import { useAegisStore } from "@/store/useAegisStore";
import type { ArchitectureLayer } from "@/lib/types";

const SpatialTopology3D = dynamic(
  () => import("@/components/three/SpatialTopology3D"),
  {
    ssr: false,
    loading: () => (
      <div className="glass-panel flex h-[430px] w-full items-center justify-center rounded-2xl font-mono text-xs text-slate-400">
        Loading 3D WebGL Spatial Topology Core...
      </div>
    ),
  }
);

export default function ArchitectureTab() {
  const telemetry = useAegisStore((s) => s.telemetry);
  const selectedLayerId = useAegisStore((s) => s.selectedLayerId);
  const selectedPartnerId = useAegisStore((s) => s.selectedPartnerId);
  const setSelectedLayerId = useAegisStore((s) => s.setSelectedLayerId);
  const setSelectedPartnerId = useAegisStore((s) => s.setSelectedPartnerId);
  const setActiveTab = useAegisStore((s) => s.setActiveTab);

  if (!telemetry) return null;

  const { kpis, layers, partners, incidents } = telemetry;
  const hasActiveFaults = kpis.open_incidents_count > 0 || kpis.degraded_partners_count > 0;
  const selectedLayer: ArchitectureLayer =
    layers.find((l) => l.id === selectedLayerId) || layers[2] || layers[0];

  const kpiCards = [
    {
      label: "Protected Annual Flow",
      value: kpis.protected_annual_flow,
      sub: "Across 12 Universal Enterprise Rails",
      icon: TrendingUp,
      accent: "text-sky-300 border-sky-400/30 bg-sky-500/10",
    },
    {
      label: "Ledger Drift",
      value: `$${kpis.ledger_drift_usd.toFixed(2)}`,
      sub: "Double-Entry + Checksum Gate Locked",
      icon: Database,
      accent: "text-emerald-300 border-emerald-400/30 bg-emerald-500/10",
    },
    {
      label: "Autonomous MTTR",
      value: `${kpis.autonomous_mttr_sec}s`,
      sub: `${kpis.open_incidents_count} Open • Deterministic Remediation`,
      icon: Timer,
      accent:
        kpis.open_incidents_count > 0
          ? "text-amber-300 border-amber-400/30 bg-amber-500/10"
          : "text-emerald-300 border-emerald-400/30 bg-emerald-500/10",
    },
    {
      label: "Hallucination Leakage",
      value: `${kpis.hallucination_leakage_pct.toFixed(1)}%`,
      sub: `${kpis.quarantined_agents_count} AI Proposals Quarantined`,
      icon: Sparkles,
      accent: "text-fuchsia-300 border-fuchsia-400/30 bg-fuchsia-500/10",
    },
  ];

  const openIncidents = incidents.filter((i) => i.status === "OPEN");

  return (
    <div className="space-y-6">
      {/* 4 Executive KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="glass-panel glass-panel-hover rounded-2xl p-4">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-400">{card.label}</p>
                  <p className="mt-1.5 font-mono text-2xl font-bold tracking-tight text-white">
                    {card.value}
                  </p>
                </div>
                <div className={`rounded-xl border p-2.5 ${card.accent}`}>
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2.5 font-mono text-[11px] text-slate-400">{card.sub}</p>
            </div>
          );
        })}
      </section>

      {/* 3D WebGL Spatial Topology Engine */}
      <SpatialTopology3D
        layers={layers}
        partners={partners}
        selectedLayerId={selectedLayerId}
        selectedPartnerId={selectedPartnerId}
        hasActiveFaults={hasActiveFaults}
        onSelectLayer={(id) => setSelectedLayerId(id)}
        onSelectPartner={(partnerId) => {
          setSelectedPartnerId(partnerId);
          setActiveTab("mesh");
        }}
      />

      {/* Interactive 4-Layer Stack + Right-Hand Inspector */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
              <Layers className="h-4 w-4 text-sky-400" />
              4-Tier Architecture Stack
            </h2>
            <span className="font-mono text-[11px] text-slate-400">
              Click tier to focus 3D camera
            </span>
          </div>
          {layers.map((layer) => {
            const active = layer.id === selectedLayer.id;
            const statusDot =
              layer.status === "healthy"
                ? "bg-emerald-400"
                : layer.status === "critical"
                  ? "bg-rose-400"
                  : "bg-amber-400";
            return (
              <button
                key={layer.id}
                type="button"
                onClick={() => setSelectedLayerId(layer.id)}
                className={`glass-panel w-full rounded-2xl p-4 text-left transition ${
                  active
                    ? "border-sky-400/60 bg-sky-500/10 shadow-lg shadow-sky-500/10"
                    : "hover:border-slate-600/80"
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="rounded-md px-2 py-0.5 font-mono text-xs font-bold text-slate-950"
                      style={{ backgroundColor: layer.color_hex }}
                    >
                      {layer.id}
                    </span>
                    <span className="text-sm font-semibold text-white">{layer.name}</span>
                  </div>
                  <span className="flex items-center gap-1.5 font-mono text-[11px] uppercase text-slate-300">
                    <span className={`h-2 w-2 rounded-full ${statusDot}`} />
                    {layer.status}
                  </span>
                </div>
                <p className="mt-2 text-xs text-slate-400">{layer.subtitle}</p>
              </button>
            );
          })}
        </div>

        {/* Layer Inspector */}
        <div className="glass-panel flex flex-col justify-between rounded-2xl p-6 lg:col-span-7">
          <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold uppercase tracking-wider text-sky-400">
                    {selectedLayer.tier} Inspector
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 font-mono text-[10px] uppercase ${
                      selectedLayer.status === "healthy"
                        ? "bg-emerald-500/15 text-emerald-300"
                        : "bg-amber-500/15 text-amber-300"
                    }`}
                  >
                    {selectedLayer.status}
                  </span>
                </div>
                <h3 className="mt-1 text-lg font-bold text-white">{selectedLayer.name}</h3>
                <p className="mt-1 text-xs text-slate-400">{selectedLayer.subtitle}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {Object.entries(selectedLayer.metrics).map(([k, v]) => (
                  <div
                    key={k}
                    className="rounded-xl border border-slate-700/70 bg-slate-950/70 px-3 py-1.5"
                  >
                    <div className="font-mono text-[10px] uppercase text-slate-400">
                      {k.replace(/_/g, " ")}
                    </div>
                    <div className="font-mono text-xs font-semibold text-white">{v}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-4">
                <h4 className="flex items-center gap-1.5 font-mono text-xs font-semibold uppercase text-sky-300">
                  <Cpu className="h-3.5 w-3.5" />
                  Runtime Modules
                </h4>
                <ul className="mt-3 space-y-2">
                  {selectedLayer.components.map((comp) => (
                    <li key={comp} className="flex items-start gap-2 text-xs text-slate-300">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-400" />
                      <span>{comp}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-4">
                <h4 className="flex items-center gap-1.5 font-mono text-xs font-semibold uppercase text-emerald-300">
                  <Globe2 className="h-3.5 w-3.5" />
                  Enforced Invariants
                </h4>
                <ul className="mt-3 space-y-2">
                  {selectedLayer.invariants.map((inv) => (
                    <li key={inv} className="flex items-start gap-2 text-xs text-slate-300">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      <span>{inv}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {openIncidents.length > 0 && (
              <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-200">
                    <ShieldAlert className="h-4 w-4 text-amber-400" />
                    <span>
                      {openIncidents.length} Active Fault(s) Isolated — Click to Inspect SQL & Heal
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab("debugger")}
                    className="flex items-center gap-1 rounded-lg border border-amber-400/50 bg-amber-500/20 px-3 py-1 font-mono text-xs text-amber-100 transition hover:bg-amber-500/30"
                  >
                    Open Debugger
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-4 text-xs text-slate-400">
            <span className="font-mono">
              Tip: Click any orbiting octahedron in the 3D viewport to jump straight to its rail telemetry.
            </span>
            <button
              type="button"
              onClick={() => setActiveTab("mesh")}
              className="flex items-center gap-1 font-mono text-sky-300 hover:text-sky-200"
            >
              Inspect Ecosystem Mesh
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
