"use client";

import { Ban, Check, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { fmtAgo, fmtUsd } from "@/engine/core";
import { bankById, metrics } from "@/engine/engine";
import type { RiskItem } from "@/engine/model";
import { useTreasury, useWorld } from "@/store/useTreasury";
import { Metric, Money, Panel } from "../ui";

const scoreColor = (s: number) => (s >= 70 ? "var(--coral)" : s >= 40 ? "var(--amber)" : "var(--mint)");

const CONTROLS = [
  { name: "Two approvers on disbursements over $25,000", detail: "Second approver must be a board member or controller", on: true },
  { name: "Call-back check on vendor bank changes", detail: "Verified against the phone number on file, never the one in the request", on: true },
  { name: "Positive pay with payee-name match", detail: "Checks not in the issued file are held for a decision by 11:00 local", on: true },
  { name: "Velocity limits on refunds and reversals", detail: "More than 5 per operator per 10 minutes pauses the session", on: true },
  { name: "ACH debit block on reserve accounts", detail: "Only pre-authorised originators may debit reserves", on: true },
];

function RiskCard({ r }: { r: RiskItem }) {
  const w = useWorld();
  const st = useTreasury.getState();
  const a = w.associations.find((x) => x.id === r.assocId)!;
  const done = r.status !== "pending";
  return (
    <div className="panel" style={{ padding: 16, opacity: done ? 0.6 : 1 }}>
      <div className="row" style={{ alignItems: "flex-start", gap: 14 }}>
        <div style={{ width: 54, flex: "none", textAlign: "center" }}>
          <div className="figure" style={{ fontSize: 30, lineHeight: 1, color: scoreColor(r.score) }}>{r.score}</div>
          <div className="muted" style={{ fontSize: 11 }}>risk</div>
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
            <span className={`chip ${r.score >= 70 ? "coral" : r.score >= 40 ? "amber" : "mint"}`}>{r.kind}</span>
            <span className="muted" style={{ fontSize: 12 }}>{a.name} · {bankById(w, r.bankId).short} · {fmtAgo(r.ts, w.now)}</span>
          </div>
          <div style={{ fontWeight: 600, marginTop: 6 }}>{r.title}</div>
          <ul style={{ margin: "6px 0 0", paddingLeft: 16, fontSize: 12.5 }} className="dim">
            {r.signals.map((s) => <li key={s}>{s}</li>)}
          </ul>
        </div>
        <div className="right" style={{ flex: "none" }}>
          <div className="figure" style={{ fontSize: 22 }}>{r.amount >= 10_000_000 ? fmtUsd(r.amount, { compact: true, decimals: 1 }) : fmtUsd(r.amount, { decimals: 0 })}</div>
          {done ? (
            <span className={`chip ${r.status === "blocked" ? "mint" : "plain"}`} style={{ marginTop: 8 }}>{r.status === "blocked" ? "Blocked" : "Approved"}</span>
          ) : (
            <div className="row" style={{ marginTop: 8, justifyContent: "flex-end" }}>
              <button type="button" className="btn sm ghost" onClick={() => st.decideRisk(r.id, "approved")}><Check /> Approve</button>
              <button type="button" className={`btn sm ${r.score >= 40 ? "danger" : ""}`} onClick={() => st.decideRisk(r.id, "blocked")}><Ban /> Block</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function RiskView() {
  const w = useWorld();
  const m = metrics(w);
  const [show, setShow] = useState<"pending" | "all">("pending");
  const items = w.risks.filter((r) => show === "all" || r.status === "pending").sort((a, b) => (a.status === b.status ? b.score - a.score : a.status === "pending" ? -1 : 1));
  const blocked = w.risks.filter((r) => r.status === "blocked").reduce((s, r) => s + r.amount, 0);

  return (
    <>
      <div className="strip">
        <Metric label="Waiting for a decision" value={m.pendingRisk} foot="Oldest first within each score band" />
        <Metric label="High risk" value={m.highRisk} tone={m.highRisk ? "t-coral" : "t-mint"} foot="Score 70 or above" />
        <Metric label="Blocked this session" value={<Money c={blocked} />} tone="t-brass" foot="Counted toward leakage prevented" />
        <Metric label="Controls in force" value={`${CONTROLS.length} / ${CONTROLS.length}`} tone="t-mint" foot="Every policy active on every account" />
      </div>

      <div className="grid g-main">
        <Panel
          title="Review queue"
          desc="Payments and account changes Aegis held because something looked wrong. Nothing here moves until someone decides."
          actions={
            <div className="seg" role="group" aria-label="Filter">
              <button type="button" aria-pressed={show === "pending"} onClick={() => setShow("pending")}>Waiting</button>
              <button type="button" aria-pressed={show === "all"} onClick={() => setShow("all")}>All</button>
            </div>
          }
        >
          <div className="stack" style={{ gap: 12 }}>
            {items.length === 0 && <div className="empty"><ShieldCheck />Nothing waiting. New holds appear here the moment they happen.</div>}
            {items.slice(0, 14).map((r) => <RiskCard key={r.id} r={r} />)}
          </div>
        </Panel>

        <div className="stack" style={{ gap: 20 }}>
          <Panel title="Controls in force" desc="Applied to every association account at every partner bank.">
            <div className="stack" style={{ gap: 0 }}>
              {CONTROLS.map((c) => (
                <div key={c.name} className="row" style={{ alignItems: "flex-start", padding: "10px 0", borderTop: "1px solid var(--line)" }}>
                  <ShieldCheck size={16} className="t-mint" style={{ marginTop: 2, flex: "none" }} />
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 560 }}>{c.name}</div>
                    <div className="muted" style={{ fontSize: 12 }}>{c.detail}</div>
                  </div>
                </div>
              ))}
            </div>
          </Panel>
          <Panel title="How the score works" desc="Signals are weighted and combined; anything at 40 or above is held.">
            <div className="stack" style={{ gap: 8, fontSize: 12.5 }}>
              {[
                ["Channel of the request", 28],
                ["Age of the destination account", 24],
                ["Timing against invoices due", 18],
                ["Deviation from vendor history", 17],
                ["Operator session behaviour", 13],
              ].map(([l, v]) => (
                <div key={l as string}>
                  <div className="row" style={{ justifyContent: "space-between" }}><span className="dim">{l}</span><span className="num">{v}%</span></div>
                  <div className="meter" style={{ marginTop: 4 }}><i style={{ width: `${(v as number) * 3}%`, background: "var(--violet)" }} /></div>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      </div>
    </>
  );
}
