"use client";

import { Bot, CircleCheck, Scale, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { fmtAgo, fmtUsd } from "@/engine/core";
import { bankById, bankTotal, metrics, variance } from "@/engine/engine";
import type { Association, World } from "@/engine/model";
import { useTreasury, useWorld } from "@/store/useTreasury";
import { Metric, Money, Panel, SEVERITY_CHIP } from "../ui";

type State = "clean" | "explained" | "breach";
const stateOf = (w: World, a: Association): State =>
  variance(a) !== 0 ? "breach" : w.exceptions.some((e) => e.status === "open" && e.assocId === a.id) ? "explained" : "clean";
const STATE_STYLE: Record<State, { color: string; label: string }> = {
  clean: { color: "var(--mint)", label: "Reconciled" },
  explained: { color: "var(--amber)", label: "Open items" },
  breach: { color: "var(--coral)", label: "Unexplained" },
};

function AssocEquation({ w, a }: { w: World; a: Association }) {
  const v = variance(a);
  const rows: [string, number][] = [
    ["Bank balance, all accounts", bankTotal(a)],
    ["Less general-ledger cash", a.ledger],
    ["Less payments captured, not yet posted", a.pending],
    ["Less held in open exceptions", a.held],
  ];
  return (
    <div>
      <div className="row" style={{ marginBottom: 10 }}>
        <span className="dot" style={{ background: STATE_STYLE[stateOf(w, a)].color }} />
        <b>{a.name}</b>
        <span className="muted" style={{ fontSize: 12 }}>{bankById(w, a.bankId).name}</span>
      </div>
      <table className="t">
        <tbody>
          {rows.map(([l, c]) => (
            <tr key={l}><td className="dim">{l}</td><td className="r num">{fmtUsd(c)}</td></tr>
          ))}
          <tr>
            <td style={{ fontWeight: 600 }}>Unexplained variance</td>
            <td className={`r num ${v ? "t-coral" : "t-mint"}`} style={{ fontWeight: 650 }}>{fmtUsd(v)}</td>
          </tr>
        </tbody>
      </table>
      <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>Last full reconciliation {fmtAgo(a.lastReconTs, w.now)}</div>
    </div>
  );
}

export default function ReconView() {
  const w = useWorld();
  const m = metrics(w);
  const st = useTreasury.getState();
  const focus = useTreasury((s) => s.focusAssoc);
  const [tab, setTab] = useState<"open" | "resolved">("open");
  const list = w.exceptions.filter((e) => e.status === tab).slice(0, 60);
  const focused = w.associations.find((a) => a.id === focus) ?? w.associations.find((a) => variance(a) !== 0) ?? w.associations[0];

  return (
    <>
      <section
        className="panel"
        style={{
          display: "flex", alignItems: "center", gap: 18, flexWrap: "wrap",
          borderColor: m.zeroLeak ? "rgba(127,224,195,.3)" : "rgba(255,122,107,.4)",
          background: m.zeroLeak ? "linear-gradient(90deg, rgba(127,224,195,.1), rgba(16,33,47,.4))" : "linear-gradient(90deg, rgba(255,122,107,.14), rgba(16,33,47,.4))",
        }}
      >
        {m.zeroLeak ? <CircleCheck size={34} className="t-mint" /> : <TriangleAlert size={34} className="t-coral" />}
        <div style={{ flex: 1, minWidth: 260 }}>
          <div style={{ fontSize: 20, fontWeight: 620, letterSpacing: "-0.015em" }}>
            {m.zeroLeak
              ? "Every cent is explained."
              : `${fmtUsd(m.unexplained)} can't be explained yet in ${m.breaches} association${m.breaches > 1 ? "s" : ""}.`}
          </div>
          <div className="dim" style={{ fontSize: 13, marginTop: 2 }}>
            For each association, bank balance minus ledger cash, in-flight payments and held exceptions must equal zero. Aegis checks this on every tick.
          </div>
        </div>
        <button type="button" className={`btn ${m.zeroLeak ? "" : "danger"}`} onClick={() => st.deepReconcile()}>
          <Scale /> {m.zeroLeak ? "Re-run full reconciliation" : "Trace the variance"}
        </button>
      </section>

      <div className="strip">
        <Metric label="Fully reconciled" value={`${m.reconciled} / ${w.associations.length}`} tone="t-mint" foot="Associations with nothing outstanding" />
        <Metric label="Open exceptions" value={m.openExceptions} foot={<Money c={m.openExceptionAmount} />} />
        <Metric label="Held between bank and ledger" value={<Money c={m.heldNet} />} tone="t-amber" foot="Explained, awaiting a decision" />
        <Metric label="Unexplained" value={fmtUsd(m.unexplained, { compact: m.unexplained > 1_000_000 })} tone={m.zeroLeak ? "t-mint" : "t-coral"} foot={m.zeroLeak ? "Zero-leak" : "Run a trace to explain it"} />
      </div>

      <div className="grid g-main">
        <Panel
          flush
          title="Exception queue"
          desc="Each item is money Aegis caught between bank and ledger, with the fix it recommends."
          actions={
            <>
              <div className="seg" role="group" aria-label="Filter">
                <button type="button" aria-pressed={tab === "open"} onClick={() => setTab("open")}>Open ({m.openExceptions})</button>
                <button type="button" aria-pressed={tab === "resolved"} onClick={() => setTab("resolved")}>Resolved</button>
              </div>
              <button type="button" className="btn" onClick={() => st.autoResolve()}><Bot /> Clear ≥ 90% confidence</button>
            </>
          }
        >
          <div className="table-wrap" style={{ maxHeight: 560, marginTop: 14 }}>
            {list.length === 0 ? (
              <div className="empty"><CircleCheck />{tab === "open" ? "No open exceptions. New ones appear here the moment they're caught." : "Nothing resolved yet."}</div>
            ) : (
              <table className="t">
                <thead>
                  <tr><th>Exception</th><th>Association</th><th className="r">Amount</th><th>{tab === "open" ? "Recommended fix" : "Resolution"}</th></tr>
                </thead>
                <tbody>
                  {list.map((e) => {
                    const a = w.associations.find((x) => x.id === e.assocId)!;
                    return (
                      <tr key={e.id} className={focus === a.id ? "sel" : ""} onClick={() => st.setFocusAssoc(a.id)} style={{ cursor: "pointer" }}>
                        <td style={{ minWidth: 180 }}>
                          <div className="row" style={{ gap: 7 }}>
                            <span className={`chip ${SEVERITY_CHIP[e.severity]}`}>{e.kind}</span>
                          </div>
                          <div className="muted" style={{ fontSize: 12, marginTop: 4, maxWidth: 260 }}>{e.detail}</div>
                        </td>
                        <td style={{ minWidth: 160 }}>
                          <div className="ellipsis" style={{ maxWidth: 200 }}>{a.name}</div>
                          <div className="muted" style={{ fontSize: 12 }}>{bankById(w, e.bankId).short} · {fmtAgo(e.ts, w.now)}</div>
                        </td>
                        <td className={`r num ${e.amount < 0 ? "t-coral" : ""}`}>{fmtUsd(e.amount)}</td>
                        <td style={{ minWidth: 230 }}>
                          {tab === "open" ? (
                            <>
                              <div style={{ fontSize: 12.5 }}>{e.suggestion}</div>
                              <div className="row" style={{ gap: 6, marginTop: 4 }}>
                                <div className="meter" style={{ width: 70 }}><i style={{ width: `${e.aiConfidence}%`, background: e.aiConfidence >= 90 ? "var(--mint)" : "var(--amber)" }} /></div>
                                <span className="muted" style={{ fontSize: 11.5 }}>{e.aiConfidence}% confident</span>
                                <span className="spacer" />
                                <button type="button" className="btn sm primary" onClick={(ev) => { ev.stopPropagation(); st.resolve(e.id); }}>Apply fix</button>
                              </div>
                            </>
                          ) : (
                            <>
                              <div style={{ fontSize: 12.5 }}>{e.resolution}</div>
                              <div className="muted" style={{ fontSize: 11.5 }}>{e.resolvedBy}</div>
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </Panel>

        <div className="stack" style={{ gap: 20 }}>
          <Panel title="Proof for one association" desc="Select any tile or exception to see its reconciliation.">
            <AssocEquation w={w} a={focused} />
          </Panel>
          <Panel title="Reconciliation board" desc="Every association, right now.">
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(26px, 1fr))", gap: 5 }}>
              {w.associations.map((a) => {
                const s = stateOf(w, a);
                return (
                  <button
                    key={a.id}
                    type="button"
                    title={`${a.name} · ${STATE_STYLE[s].label}`}
                    onClick={() => st.setFocusAssoc(a.id)}
                    style={{
                      aspectRatio: "1", borderRadius: 6, background: STATE_STYLE[s].color, opacity: focused.id === a.id ? 1 : s === "clean" ? 0.42 : 0.85,
                      outline: focused.id === a.id ? "2px solid var(--text)" : "none", outlineOffset: 1,
                    }}
                  />
                );
              })}
            </div>
            <div className="row" style={{ gap: 14, marginTop: 12, fontSize: 12 }}>
              {(Object.keys(STATE_STYLE) as State[]).map((s) => (
                <span key={s} className="row" style={{ gap: 6 }}><i className="legend-sw" style={{ background: STATE_STYLE[s].color }} />{STATE_STYLE[s].label}</span>
              ))}
            </div>
          </Panel>
        </div>
      </div>

      <Panel title="Twelve-month match rate by bank" desc="Share of items matched automatically, month by month. Darker means more manual work.">
        <MatchHeat w={w} />
      </Panel>
    </>
  );
}

function MatchHeat({ w }: { w: World }) {
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date();
    d.setMonth(d.getMonth() - 11 + i);
    return d.toLocaleString("en-US", { month: "short" });
  });
  return (
    <div style={{ display: "grid", gridTemplateColumns: `150px repeat(12, minmax(0, 1fr))`, gap: 4, alignItems: "center" }}>
      <span />
      {months.map((mo, i) => <span key={i} className="muted" style={{ fontSize: 11.5, textAlign: "center" }}>{mo}</span>)}
      {w.banks.map((b) => {
        const members = w.associations.filter((a) => a.bankId === b.id);
        return (
          <div key={b.id} style={{ display: "contents" }}>
            <span className="ellipsis" style={{ fontSize: 12.5 }}>{b.short}</span>
            {months.map((_, i) => {
              const v = members.reduce((s, a) => s + a.reconHistory[i], 0) / Math.max(1, members.length) - (b.integration === "BAI2 · SFTP" ? 2.4 : 0);
              const t = Math.max(0, Math.min(1, (v - 89) / 10));
              return (
                <div key={i} title={`${b.short} · ${months[i]} · ${v.toFixed(1)}%`} style={{ height: 26, borderRadius: 5, background: `rgba(127,224,195,${0.1 + t * 0.8})`, display: "grid", placeItems: "center", fontSize: 10.5, color: t > 0.55 ? "#062018" : "var(--text-2)" }}>
                  {v.toFixed(0)}
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
