"use client";

import {
  Bot,
  CheckCircle2,
  Lock,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { useAegisStore } from "@/store/useAegisStore";

const COMPARISON_ROWS = [
  {
    dimension: "Ledger & Accounting Writes",
    standard: "Probabilistic LLM output written directly to ERP",
    aegis: "Neuro-Symbolic SQL & ASC-842 invariant gate blocks invalid writes",
  },
  {
    dimension: "Hallucinated Account Coding",
    standard: "Discovered weeks later during monthly close",
    aegis: "Quarantined in < 15ms before commit with 0.0% leakage",
  },
  {
    dimension: "Auditability & Rollback",
    standard: "Unchained logs; manual journal reversal required",
    aegis: "SHA-256 hash-chained vault with 1-Click <120ms cryptographic rollback",
  },
];

export default function MetaAiTab() {
  const telemetry = useAegisStore((s) => s.telemetry);
  const busyAction = useAegisStore((s) => s.busyAction);
  const rollbackAgent = useAegisStore((s) => s.rollbackAgent);

  if (!telemetry) return null;

  const { meta_ai_agents, kpis } = telemetry;

  return (
    <div className="space-y-6">
      {/* Hash-Chain Status Banner */}
      <section className="glass-panel flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5">
        <div className="flex items-center gap-3.5">
          <div className="rounded-xl border border-fuchsia-400/40 bg-fuchsia-500/15 p-3 text-fuchsia-300">
            <Lock className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">
              Meta-AI Supervisor Vault (AI Watching AI)
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Every autonomous agent proposal is verified against deterministic SQL invariants and sealed in an append-only SHA-256 hash chain.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-1.5 font-mono text-xs text-emerald-200">
          <ShieldCheck className="h-4 w-4 text-emerald-400" />
          <span>
            {kpis.hash_chain_valid ? "CHAIN VERIFIED" : "CHAIN ALERT"} • {kpis.audit_entries_count} Sealed Entries
          </span>
        </div>
      </section>

      {/* Supervised Agent Cards */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {meta_ai_agents.map((agent) => {
          const isQuarantined = agent.verdict === "QUARANTINED";
          const isRolledBack = agent.verdict === "ROLLED_BACK";
          const isRollingBack = busyAction === `rollback:${agent.agent_id}`;

          return (
            <div
              key={agent.ai_action_id}
              className={`glass-panel flex flex-col justify-between rounded-2xl p-5 ${
                isQuarantined
                  ? "border-amber-500/50"
                  : isRolledBack
                    ? "border-fuchsia-500/45"
                    : "border-emerald-500/30"
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="rounded-xl border border-slate-700 bg-slate-900/80 p-2.5 text-sky-300">
                      <Bot className="h-4 w-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-white">{agent.agent_name}</h3>
                      <p className="font-mono text-[11px] text-slate-400">
                        {agent.tenant_name} • Confidence {(agent.confidence_score * 100).toFixed(1)}%
                      </p>
                    </div>
                  </div>

                  <span
                    className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                      isQuarantined
                        ? "border-amber-500/50 bg-amber-500/15 text-amber-300"
                        : isRolledBack
                          ? "border-fuchsia-400/50 bg-fuchsia-500/15 text-fuchsia-200"
                          : "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                    }`}
                  >
                    {agent.verdict}
                  </span>
                </div>

                {/* Payload Preview */}
                <div className="mt-4 rounded-xl border border-slate-800 bg-[#02050b] p-3.5 font-mono text-[11px]">
                  <div className="text-slate-500">PROPOSED / SEALED PAYLOAD</div>
                  <pre className="mt-1.5 overflow-x-auto text-sky-200">
                    {JSON.stringify(agent.proposed_payload, null, 2)}
                  </pre>
                </div>

                {/* Invariant SQL */}
                <div className="mt-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3 font-mono text-[11px]">
                  <div className="text-slate-500">DETERMINISTIC INVARIANT CHECK</div>
                  <div className="mt-1 text-slate-300">{agent.invariant_check_sql}</div>
                </div>

                {/* Hash Chain Lineage */}
                <div className="mt-3 grid grid-cols-1 gap-1.5 rounded-xl border border-slate-800/80 bg-slate-950/50 p-3 font-mono text-[10px] text-slate-400">
                  <div className="truncate">
                    <span className="text-slate-500">PREV_HASH: </span>
                    {agent.prev_state_hash}
                  </div>
                  <div className="truncate text-fuchsia-300">
                    <span className="text-slate-500">ENTRY_HASH: </span>
                    {agent.entry_hash}
                  </div>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-800/80 pt-3">
                <span className="font-mono text-[11px] text-slate-400">
                  Agent ID: {agent.agent_id}
                </span>

                {isQuarantined ? (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void rollbackAgent(agent.agent_id)}
                    className="flex items-center gap-1.5 rounded-xl border border-fuchsia-400/50 bg-fuchsia-500/20 px-3.5 py-2 text-xs font-semibold text-fuchsia-100 transition hover:bg-fuchsia-500/30 disabled:opacity-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5 text-fuchsia-300" />
                    {isRollingBack
                      ? "Rolling Back..."
                      : "1-Click Cryptographic Rollback"}
                  </button>
                ) : isRolledBack ? (
                  <span className="flex items-center gap-1.5 font-mono text-xs text-fuchsia-300">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    Cryptographically Remapped
                  </span>
                ) : (
                  <span className="flex items-center gap-1.5 font-mono text-xs text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Policy Verified
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </section>

      {/* Comparison Table */}
      <section className="glass-panel rounded-2xl p-6">
        <h3 className="text-base font-bold text-white">
          Standard LLM Copilot vs. AegisOS Neuro-Symbolic Core
        </h3>
        <div className="mt-4 overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/60">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 bg-slate-900/70 font-mono text-[11px] uppercase text-slate-400">
              <tr>
                <th className="px-4 py-3">Governance Dimension</th>
                <th className="px-4 py-3">Standard Copilot</th>
                <th className="px-4 py-3">AegisOS Neuro-Symbolic Core</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {COMPARISON_ROWS.map((row) => (
                <tr key={row.dimension} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-3 font-semibold text-white">{row.dimension}</td>
                  <td className="px-4 py-3 text-rose-300/90">{row.standard}</td>
                  <td className="px-4 py-3 text-emerald-300">{row.aegis}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
