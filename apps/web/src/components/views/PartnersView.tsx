"use client";

import { Check, PlugZap, RefreshCw, Zap } from "lucide-react";
import { useEffect, useRef } from "react";
import { fmtAgo, fmtPct, fmtUsd } from "@/engine/core";
import { bankTotal, variance } from "@/engine/engine";
import { useTreasury, useWorld } from "@/store/useTreasury";
import { Sparkline } from "../charts";
import { HealthChip, Panel } from "../ui";

const ALL_SERVICES = ["Lockbox", "Positive Pay", "ACH Origination", "Reciprocal Sweep", "Remote Deposit", "Card Acquiring"];

export default function PartnersView() {
  const w = useWorld();
  const st = useTreasury.getState();
  const focus = useTreasury((s) => s.focusBank);
  const refs = useRef<Record<string, HTMLElement | null>>({});
  useEffect(() => {
    if (focus) refs.current[focus]?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [focus]);

  return (
    <>
      <div className="grid g-3">
        {w.banks.map((b) => {
          const members = w.associations.filter((a) => a.bankId === b.id);
          const deposits = members.reduce((s, a) => s + bankTotal(a), 0);
          const breaches = members.filter((a) => variance(a) !== 0).length;
          const degraded = b.status !== "operational";
          return (
            <section
              key={b.id}
              ref={(el) => { refs.current[b.id] = el; }}
              className="panel"
              style={{
                borderColor: focus === b.id ? b.color : degraded ? "rgba(244,194,91,.45)" : undefined,
                boxShadow: focus === b.id ? `0 0 0 1px ${b.color}, 0 20px 50px -30px ${b.color}` : undefined,
                position: "relative", overflow: "hidden",
              }}
              onClick={() => st.setFocusBank(b.id)}
            >
              <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 3, background: b.color }} />
              <div className="row" style={{ alignItems: "flex-start" }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <h2 className="panel-title ellipsis">{b.name}</h2>
                  <div className="muted" style={{ fontSize: 12.5 }}>{b.integration} · {b.region}</div>
                </div>
                <HealthChip h={b.status} />
              </div>

              <div className="row" style={{ marginTop: 14, alignItems: "flex-end" }}>
                <div style={{ flex: 1 }}>
                  <div className="figure" style={{ fontSize: 30, lineHeight: 1 }}>{fmtUsd(deposits, { compact: true, decimals: 2 })}</div>
                  <div className="muted" style={{ fontSize: 12 }}>{members.length} associations{breaches ? <span className="t-coral"> · {breaches} unexplained</span> : ""}</div>
                </div>
                <div style={{ width: 130 }}>
                  <div className="row" style={{ justifyContent: "space-between", fontSize: 11.5 }}>
                    <span className="muted">Latency</span>
                    <span className={`num ${degraded ? "t-amber" : ""}`}>{b.latencyMs} ms</span>
                  </div>
                  <Sparkline data={b.latencyHistory} width={130} height={30} color={degraded ? "var(--amber)" : b.color} />
                </div>
              </div>

              {b.failover && (
                <div className="row" style={{ marginTop: 12, padding: "8px 10px", borderRadius: 9, background: "var(--amber-dim)", fontSize: 12.5 }}>
                  <PlugZap size={15} className="t-amber" />
                  <span>API circuit open. Reading the BAI2 intraday file instead. No items lost.</span>
                </div>
              )}

              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10, marginTop: 14, paddingTop: 12, borderTop: "1px solid var(--line)" }}>
                <div><div className="muted" style={{ fontSize: 11.5 }}>Uptime</div><div className="num">{fmtPct(b.uptimePct, 2)}</div></div>
                <div><div className="muted" style={{ fontSize: 11.5 }}>Files on time</div><div className="num">{fmtPct(b.fileSlaPct)}</div></div>
                <div><div className="muted" style={{ fontSize: 11.5 }}>Auto-match</div><div className="num t-mint">{fmtPct(b.autoMatchPct)}</div></div>
              </div>

              <div className="row" style={{ marginTop: 14 }}>
                <span className="muted" style={{ fontSize: 12 }}>Synced {fmtAgo(b.lastSyncTs, w.now)}</span>
                <span className="spacer" />
                <button type="button" className="btn sm ghost" onClick={(e) => { e.stopPropagation(); st.outage(b.id); }} disabled={degraded}><Zap /> Test failover</button>
                <button type="button" className="btn sm" onClick={(e) => { e.stopPropagation(); st.resync(b.id); }}><RefreshCw /> Resync</button>
              </div>
            </section>
          );
        })}
      </div>

      <Panel flush title="What each bank supports" desc="Services Aegis can run through each partner without anyone leaving the platform.">
        <div className="table-wrap" style={{ marginTop: 14 }}>
          <table className="t">
            <thead>
              <tr>
                <th>Bank</th><th>Connection</th>
                {ALL_SERVICES.map((s) => <th key={s} style={{ textAlign: "center" }}>{s}</th>)}
              </tr>
            </thead>
            <tbody>
              {w.banks.map((b) => (
                <tr key={b.id} className={focus === b.id ? "sel" : ""}>
                  <td><span className="row" style={{ gap: 7 }}><span className="dot" style={{ background: b.color }} />{b.name}</span></td>
                  <td className="muted">{b.integration}</td>
                  {ALL_SERVICES.map((s) => (
                    <td key={s} style={{ textAlign: "center" }}>
                      {b.services.includes(s) ? <Check size={16} className="t-mint" aria-label="Supported" /> : <span className="muted" aria-label="Not supported">—</span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel title="How a payment survives a bank outage" desc="Aegis keeps two independent paths to every bank, so a failed API never means a missing deposit.">
        <ol style={{ margin: 0, paddingLeft: 18, display: "grid", gap: "10px 36px", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }} className="dim">
          <li><b style={{ color: "var(--text)" }}>Real-time API first.</b> Balances and transactions stream in seconds over mutual TLS.</li>
          <li><b style={{ color: "var(--text)" }}>Circuit breaker trips.</b> Three slow or failed calls open the circuit for that bank only.</li>
          <li><b style={{ color: "var(--text)" }}>File path takes over.</b> The BAI2 intraday and lockbox files fill the gap, de-duplicated by idempotency key.</li>
          <li><b style={{ color: "var(--text)" }}>Recovery is verified.</b> When the API returns, Aegis compares both sources item by item before closing the circuit.</li>
        </ol>
      </Panel>
    </>
  );
}
