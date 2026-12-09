"use client";

import {
  CheckCircle2,
  Cpu,
  FileWarning,
  KeyRound,
  ShieldCheck,
  Webhook,
  Zap,
} from "lucide-react";
import { useAegisStore } from "@/store/useAegisStore";

const SCENARIOS: {
  id: "settlement" | "webhook" | "access";
  title: string;
  ticket: string;
  badge: string;
  icon: typeof FileWarning;
}[] = [
  {
    id: "settlement",
    title: "Partial Settlement File Escalation",
    ticket: '"Why is our $4.82M SWIFT settlement batch delayed in staging?"',
    badge: "SQL Checksum Gate",
    icon: FileWarning,
  },
  {
    id: "webhook",
    title: "Webhook Retry Storm Double-Charge Risk",
    ticket: '"Card gateway retried 340 webhooks/sec — were customers charged twice?"',
    badge: "Idempotency Shield",
    icon: Webhook,
  },
  {
    id: "access",
    title: "Enterprise SSO / KYB Access Block",
    ticket: '"Why was automated KYB tier elevation blocked for Entity ENT-4019?"',
    badge: "AML-KYB-04 Policy",
    icon: KeyRound,
  },
];

const FMEA_MATRIX = [
  {
    mode: "Truncated SFTP Settlement Batch",
    risk: "Unbalanced GL / Ledger Drift",
    rpnBefore: 480,
    rpnAfter: 12,
    guardrail: "Atomic Staging Gate + Trailer SHA-256 & Row Count Invariant",
  },
  {
    mode: "Gateway Webhook Retry Storm",
    risk: "Duplicate Customer Charges",
    rpnBefore: 420,
    rpnAfter: 8,
    guardrail: "Redis + Postgres UNIQUE(idempotency_key) Deduplication Shield",
  },
  {
    mode: "Autonomous Copilot GL Hallucination",
    risk: "ASC-842 CapEx/OpEx Misstatement",
    rpnBefore: 512,
    rpnAfter: 10,
    guardrail: "Meta-AI Neuro-Symbolic Verifier + <120ms Cryptographic Rollback",
  },
  {
    mode: "Sanctions Watchlist Stale Delta",
    risk: "Compliance SLA Violation",
    rpnBefore: 360,
    rpnAfter: 18,
    guardrail: "Adaptive HALF-OPEN Circuit Breaker + Standby Regional Mirror",
  },
];

export default function FmeaDeflectionTab() {
  const deflectionResult = useAegisStore((s) => s.deflectionResult);
  const busyAction = useAegisStore((s) => s.busyAction);
  const runDeflection = useAegisStore((s) => s.runDeflection);

  return (
    <div className="space-y-6">
      {/* Zero-Hallucination Deflection Simulator */}
      <section className="glass-panel rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-white">
              <Zap className="h-4 w-4 text-fuchsia-400" />
              Zero-Hallucination Tier-0 Deflection Simulator
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Triggers real read-only SQL queries against the database vault — deterministic verification with 0.0% LLM guesswork.
            </p>
          </div>
          <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 font-mono text-xs text-emerald-300">
            Hallucination Risk: 0.0%
          </span>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
          {SCENARIOS.map((sc) => {
            const Icon = sc.icon;
            const active = deflectionResult?.scenario === sc.id;
            const loading = busyAction === `deflect:${sc.id}`;
            return (
              <button
                key={sc.id}
                type="button"
                disabled={busyAction !== null}
                onClick={() => void runDeflection(sc.id)}
                className={`glass-panel-hover flex flex-col justify-between rounded-2xl border p-4 text-left transition ${
                  active
                    ? "border-fuchsia-400/60 bg-fuchsia-500/10"
                    : "border-slate-800 bg-slate-950/60"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <div className="rounded-lg border border-sky-400/30 bg-sky-500/10 p-2 text-sky-300">
                      <Icon className="h-4 w-4" />
                    </div>
                    <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-[10px] text-fuchsia-300">
                      {sc.badge}
                    </span>
                  </div>
                  <h3 className="mt-3 text-sm font-bold text-white">{sc.title}</h3>
                  <p className="mt-1.5 text-xs italic text-slate-400">{sc.ticket}</p>
                </div>
                <div className="mt-4 font-mono text-xs font-semibold text-sky-300">
                  {loading ? "Executing Symbolic Trace..." : "Run Deterministic Trace →"}
                </div>
              </button>
            );
          })}
        </div>

        {deflectionResult && (
          <div className="mt-6 space-y-4 rounded-2xl border border-slate-800 bg-slate-950/75 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-mono text-xs font-semibold text-emerald-300">
                <ShieldCheck className="h-4 w-4" />
                <span>
                  DETERMINISTIC TRACE COMPLETE • {deflectionResult.latency_ms}ms • RISK{" "}
                  {deflectionResult.hallucination_risk.toFixed(1)}%
                </span>
              </div>
              <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] uppercase text-emerald-300">
                Scenario: {deflectionResult.scenario}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {deflectionResult.trace_steps.map((step) => (
                <div
                  key={step.step}
                  className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5"
                >
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span className="font-bold text-sky-300">
                      STEP {step.step} • {step.engine}
                    </span>
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  </div>
                  <p className="mt-1.5 text-xs text-slate-200">{step.action}</p>
                  {step.sql && (
                    <pre className="mt-2 overflow-x-auto rounded-lg bg-[#02050b] p-2 font-mono text-[10px] text-sky-200">
                      {step.sql}
                    </pre>
                  )}
                  {step.result && (
                    <pre className="mt-2 overflow-x-auto rounded-lg bg-[#02050b] p-2 font-mono text-[10px] text-emerald-200">
                      {JSON.stringify(step.result, null, 2)}
                    </pre>
                  )}
                  {step.verdict && (
                    <div className="mt-2 font-mono text-[10px] font-bold text-fuchsia-300">
                      VERDICT: {step.verdict}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4">
              <div className="font-mono text-[11px] font-semibold uppercase text-emerald-300">
                Verified Customer / Operator Resolution
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-white">
                {deflectionResult.customer_resolution}
              </p>
            </div>
          </div>
        )}
      </section>

      {/* FMEA Eradication Matrix */}
      <section className="glass-panel rounded-2xl p-6">
        <h2 className="flex items-center gap-2 text-base font-bold text-white">
          <Cpu className="h-4 w-4 text-sky-400" />
          FMEA Failure Mode Eradication Matrix
        </h2>
        <div className="mt-4 overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/60">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 bg-slate-900/70 font-mono text-[11px] uppercase text-slate-400">
              <tr>
                <th className="px-4 py-3">Failure Mode</th>
                <th className="px-4 py-3">Enterprise Impact</th>
                <th className="px-4 py-3">Legacy RPN</th>
                <th className="px-4 py-3">AegisOS RPN</th>
                <th className="px-4 py-3">Deterministic Guardrail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-slate-200">
              {FMEA_MATRIX.map((row) => (
                <tr key={row.mode} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-3 font-semibold text-white">{row.mode}</td>
                  <td className="px-4 py-3 text-slate-300">{row.risk}</td>
                  <td className="px-4 py-3 font-mono text-rose-300">{row.rpnBefore}</td>
                  <td className="px-4 py-3 font-mono font-bold text-emerald-300">
                    {row.rpnAfter} (-{Math.round(((row.rpnBefore - row.rpnAfter) / row.rpnBefore) * 100)}%)
                  </td>
                  <td className="px-4 py-3 text-slate-300">{row.guardrail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
