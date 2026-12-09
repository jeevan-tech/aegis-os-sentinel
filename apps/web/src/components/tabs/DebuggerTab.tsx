"use client";

import {
  CheckCircle2,
  Database,
  Play,
  ShieldAlert,
  Terminal,
  Wrench,
} from "lucide-react";
import { useAegisStore } from "@/store/useAegisStore";

export default function DebuggerTab() {
  const telemetry = useAegisStore((s) => s.telemetry);
  const selectedIncidentId = useAegisStore((s) => s.selectedIncidentId);
  const setSelectedIncidentId = useAegisStore((s) => s.setSelectedIncidentId);
  const liveSqlResult = useAegisStore((s) => s.liveSqlResult);
  const busyAction = useAegisStore((s) => s.busyAction);
  const remediateIncident = useAegisStore((s) => s.remediateIncident);
  const runIncidentSql = useAegisStore((s) => s.runIncidentSql);

  if (!telemetry) return null;

  const incidents = telemetry.incidents;
  const activeIncident =
    incidents.find((i) => i.id === selectedIncidentId) || incidents[0];

  if (!activeIncident) return null;

  const liveResult = liveSqlResult[activeIncident.id];
  const tableRows = liveResult ? liveResult.rows : activeIncident.sql_result_json;
  const columns = tableRows.length > 0 ? Object.keys(tableRows[0]) : [];
  const isRemediating = busyAction === `remediate:${activeIncident.id}`;
  const isRunningSql = busyAction === `sql:${activeIncident.id}`;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Priority Incident Queue */}
      <div className="space-y-3 lg:col-span-4">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
            <ShieldAlert className="h-4 w-4 text-amber-400" />
            Production Incident Queue
          </h2>
          <span className="font-mono text-[11px] text-slate-400">
            {incidents.filter((i) => i.status === "OPEN").length} Open
          </span>
        </div>

        {incidents.map((inc) => {
          const selected = inc.id === activeIncident.id;
          const isOpen = inc.status === "OPEN";
          return (
            <button
              key={inc.id}
              type="button"
              onClick={() => setSelectedIncidentId(inc.id)}
              className={`glass-panel w-full rounded-2xl p-4 text-left transition ${
                selected
                  ? "border-sky-400/60 bg-sky-500/10 shadow-lg shadow-sky-500/10"
                  : "hover:border-slate-600"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-white">{inc.id}</span>
                  <span
                    className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                      inc.severity === "CRITICAL"
                        ? "bg-rose-500/20 text-rose-300"
                        : "bg-amber-500/20 text-amber-300"
                    }`}
                  >
                    {inc.severity}
                  </span>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                    isOpen
                      ? "border border-amber-500/40 bg-amber-500/15 text-amber-300"
                      : "border border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                  }`}
                >
                  {inc.status}
                </span>
              </div>
              <h3 className="mt-2 text-xs font-semibold leading-snug text-slate-100">
                {inc.title}
              </h3>
              <div className="mt-2.5 flex items-center justify-between font-mono text-[11px] text-slate-400">
                <span>{inc.layer_path}</span>
                <span className="text-sky-300">{inc.financial_exposure}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Deep-Layer SQL Workbench */}
      <div className="glass-panel flex flex-col gap-5 rounded-2xl p-6 lg:col-span-8">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold text-sky-400">
                {activeIncident.id}
              </span>
              <span className="font-mono text-xs text-slate-400">
                • {activeIncident.layer_path}
              </span>
              <span className="font-mono text-xs text-slate-400">
                • {activeIncident.affected_tenants} Tenant(s)
              </span>
            </div>
            <h3 className="mt-1 text-lg font-bold text-white">{activeIncident.title}</h3>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void runIncidentSql(activeIncident.id)}
              className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/80 px-3 py-2 font-mono text-xs text-slate-200 transition hover:border-sky-400/60 disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5 text-sky-400" />
              {isRunningSql ? "Running..." : "Re-Run SQL"}
            </button>
            <button
              type="button"
              disabled={busyAction !== null || activeIncident.status === "RESOLVED"}
              onClick={() => void remediateIncident(activeIncident.id)}
              className={`flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-semibold transition ${
                activeIncident.status === "RESOLVED"
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                  : "border-emerald-400/50 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/30 disabled:opacity-50"
              }`}
            >
              {activeIncident.status === "RESOLVED" ? (
                <>
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  Safely Remediated
                </>
              ) : (
                <>
                  <Wrench className="h-4 w-4 text-emerald-300" />
                  {isRemediating ? "Executing Fix..." : "Execute Safe Fix"}
                </>
              )}
            </button>
          </div>
        </div>

        {/* Root Cause */}
        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
          <div className="font-mono text-[11px] font-semibold uppercase text-slate-400">
            Deterministic Root Cause Analysis
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-200">
            {activeIncident.root_cause}
          </p>
        </div>

        {/* Read-Only SQL Invariant Viewer */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-mono text-xs font-semibold text-sky-300">
              <Terminal className="h-3.5 w-3.5" />
              Read-Only Diagnostic SQL Invariant
            </span>
            {liveResult && (
              <span className="font-mono text-[11px] text-emerald-300">
                Executed live in {liveResult.execution_ms}ms ({liveResult.row_count} rows)
              </span>
            )}
          </div>
          <pre className="overflow-x-auto rounded-xl border border-slate-800 bg-[#02050b] p-4 font-mono text-xs leading-relaxed text-sky-200">
            {activeIncident.diagnostic_sql}
          </pre>
        </div>

        {/* Live Tabular Query Results */}
        <div>
          <div className="mb-2 flex items-center gap-1.5 font-mono text-xs font-semibold text-emerald-300">
            <Database className="h-3.5 w-3.5" />
            Live SQL Query Output
          </div>
          {tableRows.length === 0 ? (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 font-mono text-xs text-emerald-200">
              0 anomaly rows returned — invariant satisfied across database vault.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/70">
              <table className="w-full text-left font-mono text-xs">
                <thead className="border-b border-slate-800 bg-slate-900/70 text-[11px] uppercase text-slate-400">
                  <tr>
                    {columns.map((col) => (
                      <th key={col} className="px-3.5 py-2.5 font-semibold">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 text-slate-200">
                  {tableRows.map((row, idx) => (
                    <tr key={idx} className="hover:bg-white/[0.02]">
                      {columns.map((col) => {
                        const val = row[col];
                        const display =
                          typeof val === "object" && val !== null
                            ? JSON.stringify(val)
                            : String(val ?? "");
                        return (
                          <td key={col} className="max-w-[260px] truncate px-3.5 py-2.5">
                            {display}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Remediation Plan */}
        <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4">
          <div className="font-mono text-[11px] font-semibold uppercase text-emerald-300">
            Atomic Remediation Plan (Idempotency-Key Enforced)
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
            {activeIncident.remediation_plan}
          </p>
        </div>
      </div>
    </div>
  );
}
