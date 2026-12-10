"use client";

import { Bot, Scale } from "lucide-react";
import { fmtNum, fmtPct, fmtUsd } from "@/engine/core";
import { bankTotal, metrics } from "@/engine/engine";
import type { ExceptionKind } from "@/engine/model";
import { useTreasury, useWorld } from "@/store/useTreasury";
import { CashChart, Donut, MiniBars, Sparkline } from "../charts";
import TreasuryWorld from "../three/TreasuryWorld";
import { Feed, Metric, Money, Panel } from "../ui";

const KIND_COLOR: Record<ExceptionKind, string> = {
  "Unidentified payer": "#e3b567",
  "Amount mismatch": "#8cc8ff",
  "Duplicate payment": "#ff7a6b",
  "NSF return": "#b9a6ff",
  "Missing deposit": "#f4c25b",
  "Unbooked bank fee": "#7fe0c3",
};

export default function CommandView() {
  const w = useWorld();
  const m = metrics(w);
  const st = useTreasury.getState();
  const dollars = Math.floor(m.deposits / 100);
  const cents = String(m.deposits % 100).padStart(2, "0");
  const inFlight = w.associations.reduce((s, a) => s + a.pending, 0);
  const ledger = w.associations.reduce((s, a) => s + a.ledger, 0);

  const openByKind = new Map<ExceptionKind, number>();
  for (const e of w.exceptions) if (e.status === "open") openByKind.set(e.kind, (openByKind.get(e.kind) ?? 0) + 1);
  const kindSegs = [...openByKind.entries()].map(([k, v]) => ({ label: k, value: v, color: KIND_COLOR[k] }));

  return (
    <>
      <section className="hero" aria-label="Live treasury model">
        <TreasuryWorld world={w} />
        <div className="hero-copy">
          <div className="hero-kicker">Deposits under management across {w.associations.length} associations and {w.banks.length} partner banks</div>
          <div className="hero-balance">
            ${fmtNum(dollars)}
            <span className="cents">.{cents}</span>
          </div>
          <div className="equation" title="The invariant Aegis checks for every association on every tick">
            <span>Bank <b>{fmtUsd(m.deposits, { compact: true, decimals: 2 })}</b></span>
            <span>=</span>
            <span>Ledger <b>{fmtUsd(ledger, { compact: true, decimals: 2 })}</b></span>
            <span>+ in flight <b>{fmtUsd(inFlight, { compact: true, decimals: 1 })}</b></span>
            <span>+ held <b>{fmtUsd(m.heldNet, { compact: true, decimals: 1 })}</b></span>
            <span className={m.zeroLeak ? "t-mint" : "t-coral"}>
              + unexplained <b className={m.zeroLeak ? "t-mint" : "t-coral"}>{fmtUsd(m.deposits - ledger - inFlight - m.heldNet)}</b>
            </span>
          </div>
          {!m.zeroLeak && (
            <div style={{ marginTop: 12, pointerEvents: "auto" }}>
              <button type="button" className="btn danger" onClick={() => st.deepReconcile()}>
                <Scale /> Trace the {fmtUsd(m.unexplained, { compact: true, decimals: 1 })} now
              </button>
            </div>
          )}
        </div>

        <div className="hero-side">
          <div className="glass">
            <div className="row" style={{ justifyContent: "space-between", fontSize: 12.5 }}>
              <span className="dim">Payments arriving per second</span>
              <span className="num">{(w.throughput.slice(-10).reduce((s, x) => s + x, 0) / 14).toFixed(1)}</span>
            </div>
            <div style={{ marginTop: 8 }}><MiniBars data={w.throughput} color="var(--sky)" height={36} /></div>
          </div>
          <div className="glass">
            <div className="row" style={{ justifyContent: "space-between", fontSize: 12.5 }}>
              <span className="dim">Matched without a human</span>
              <span className="num t-mint">{fmtPct(w.matchRateSeries[w.matchRateSeries.length - 1] ?? 0)}</span>
            </div>
            <div style={{ marginTop: 6 }}><Sparkline data={w.matchRateSeries} width={250} height={36} /></div>
          </div>
          <div className="glass">
            <div className="dim" style={{ fontSize: 12.5, marginBottom: 8 }}>Bank rails</div>
            <div className="stack" style={{ gap: 6 }}>
              {w.banks.map((b) => (
                <div key={b.id} className="row" style={{ fontSize: 12.5 }}>
                  <span className="dot" style={{ background: b.status === "operational" ? b.color : "var(--amber)" }} />
                  <span className="ellipsis" style={{ flex: 1 }}>{b.short}</span>
                  <span className={`num ${b.status === "operational" ? "muted" : "t-amber"}`}>{b.latencyMs} ms</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="hero-legend">
          <span className="row" style={{ gap: 6 }}><i className="legend-sw" style={{ background: "#7fe0c3" }} /> Reconciled</span>
          <span className="row" style={{ gap: 6 }}><i className="legend-sw" style={{ background: "#f4c25b" }} /> Open exception</span>
          <span className="row" style={{ gap: 6 }}><i className="legend-sw" style={{ background: "#ff7a6b" }} /> Unexplained variance</span>
          <span className="row" style={{ gap: 6 }}><i className="legend-sw" style={{ background: "#8cc8ff", borderRadius: 99 }} /> ACH</span>
          <span className="row" style={{ gap: 6 }}><i className="legend-sw" style={{ background: "#e3b567", borderRadius: 99 }} /> Lockbox</span>
          <span className="row" style={{ gap: 6 }}><i className="legend-sw" style={{ background: "#b9a6ff", borderRadius: 99 }} /> Card</span>
        </div>
        <div className="hero-hint">Drag to orbit · hover a vault · ⌘ + scroll to zoom</div>
      </section>

      <div className="strip">
        <Metric
          label="Collected today"
          value={<Money c={w.counters.collectedToday} />}
          foot={<>{fmtNum(w.counters.processedToday)} payments posted · avg {w.counters.avgPostSeconds.toFixed(1)}s to ledger</>}
        />
        <Metric
          label="Auto-match rate"
          value={fmtPct(m.autoRate)}
          tone="t-mint"
          foot={<>{fmtNum(Math.round(w.counters.hoursSavedYtd))} staff hours saved this year</>}
        />
        <Metric
          label="Leakage prevented this year"
          value={<Money c={w.counters.leakagePreventedYtd} />}
          tone="t-brass"
          foot={<>{fmtNum(w.counters.exceptionsCaughtYtd)} exceptions caught before close</>}
        />
        <Metric
          label="Above the insurance limit"
          value={<Money c={m.uninsured} />}
          tone={m.uninsured ? "t-coral" : "t-mint"}
          foot={
            m.uninsured ? (
              <button type="button" className="btn sm" onClick={() => st.sweepAll()}>Insure {m.atRisk} association{m.atRisk === 1 ? "" : "s"}</button>
            ) : (
              <>{fmtPct(m.insuredPct)} of deposits insured</>
            )
          }
        />
      </div>

      <div className="grid g-main">
        <Panel title="Cash position" desc="Portfolio balance over the last 90 days, with a 60-day forecast built from assessment cycles and scheduled disbursements.">
          <CashChart data={w.cash} />
        </Panel>
        <Panel title="Live activity" desc="Every event below is written to the audit vault." actions={<span className="chip mint"><span className="pulse" style={{ width: 6, height: 6 }} /> streaming</span>}>
          <div style={{ maxHeight: 268, overflow: "auto", marginRight: -8, paddingRight: 8 }}>
            <Feed events={w.feed} now={w.now} />
          </div>
        </Panel>
      </div>

      <div className="grid g-3">
        <Panel title="Open exceptions" desc="Items holding money between bank and ledger.">
          <div className="row" style={{ gap: 20, alignItems: "center" }}>
            <Donut
              segments={kindSegs.length ? kindSegs : [{ label: "none", value: 1, color: "rgba(127,224,195,.4)" }]}
              size={132}
              center={
                <div>
                  <div className="figure" style={{ fontSize: 30 }}>{m.openExceptions}</div>
                  <div className="muted" style={{ fontSize: 11.5 }}>{fmtUsd(m.openExceptionAmount, { compact: true, decimals: 1 })}</div>
                </div>
              }
            />
            <div className="stack" style={{ gap: 7, flex: 1, minWidth: 0 }}>
              {kindSegs.length === 0 && <span className="muted">Nothing waiting. Every payment is posted.</span>}
              {kindSegs.map((s) => (
                <div key={s.label} className="row" style={{ fontSize: 12.5 }}>
                  <i className="legend-sw" style={{ background: s.color }} />
                  <span className="ellipsis" style={{ flex: 1 }}>{s.label}</span>
                  <span className="num">{s.value}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="row" style={{ marginTop: 14 }}>
            <button type="button" className="btn" onClick={() => st.autoResolve()}><Bot /> Clear high-confidence</button>
            <button type="button" className="btn ghost" onClick={() => st.setView("recon")}>Open queue</button>
          </div>
        </Panel>

        <Panel title="Deposits by bank" desc="Where association money sits today.">
          <div className="stack" style={{ gap: 11 }}>
            {[...w.banks]
              .map((b) => ({ b, total: w.associations.filter((a) => a.bankId === b.id).reduce((s, a) => s + bankTotal(a), 0) }))
              .sort((x, y) => y.total - x.total)
              .map(({ b, total }) => (
                <button type="button" key={b.id} style={{ textAlign: "left" }} onClick={() => { st.setFocusBank(b.id); st.setView("partners"); }}>
                  <div className="row" style={{ fontSize: 12.5, marginBottom: 5 }}>
                    <span className="ellipsis" style={{ flex: 1 }}>{b.name}</span>
                    <span className="num">{fmtUsd(total, { compact: true, decimals: 1 })}</span>
                  </div>
                  <div className="meter"><i style={{ width: `${(total / m.deposits) * 100}%`, background: b.color }} /></div>
                </button>
              ))}
          </div>
        </Panel>

        <Panel title="Assessment collections" desc="Month-to-date against what's billed.">
          <div className="figure" style={{ fontSize: 44, lineHeight: 1 }}>{fmtPct(m.collectionPct, 1)}</div>
          <div className="muted" style={{ fontSize: 12.5, marginTop: 4 }}>
            {fmtUsd(w.associations.reduce((s, a) => s + a.collectedMtd, 0), { compact: true, decimals: 2 })} of {fmtUsd(m.monthly, { compact: true, decimals: 2 })}
          </div>
          <div className="meter" style={{ marginTop: 14, height: 8 }}><i style={{ width: `${Math.min(100, m.collectionPct)}%`, background: "linear-gradient(90deg, var(--mint), var(--brass))" }} /></div>
          <div className="stack" style={{ gap: 8, marginTop: 16 }}>
            {[...w.associations].sort((a, b) => b.delinquencyPct - a.delinquencyPct).slice(0, 3).map((a) => (
              <div key={a.id} className="row" style={{ fontSize: 12.5 }}>
                <span className="ellipsis" style={{ flex: 1 }}>{a.name}</span>
                <span className="t-amber num">{fmtPct(a.delinquencyPct)} delinquent</span>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      <div className="row muted" style={{ fontSize: 12, justifyContent: "center", gap: 14, flexWrap: "wrap" }}>
        <span>Demo portfolio with fictional banks and communities. Figures are simulated live in your browser; no customer data leaves this page.</span>
      </div>
    </>
  );
}
