"use client";

import { ShieldCheck } from "lucide-react";
import { useState } from "react";
import { fmtPct, fmtUsd } from "@/engine/core";
import { bankById, bankTotal, metrics, uninsured } from "@/engine/engine";
import { useTreasury, useWorld } from "@/store/useTreasury";
import { CashChart, Gauge, StackBar } from "../charts";
import CashCity from "../three/CashCity";
import { Metric, Money, Panel } from "../ui";

export default function LiquidityView() {
  const w = useWorld();
  const m = metrics(w);
  const st = useTreasury.getState();
  const focus = useTreasury((s) => s.focusAssoc);
  const [sort, setSort] = useState<"exposure" | "balance">("exposure");
  const exposed = [...w.associations].filter((a) => uninsured(a) > 0).sort((a, b) => uninsured(b) - uninsured(a));
  const rows = [...w.associations].sort((a, b) => (sort === "exposure" ? uninsured(b) - uninsured(a) || bankTotal(b) - bankTotal(a) : bankTotal(b) - bankTotal(a)));

  return (
    <>
      <div className="strip" style={{ ["--cols" as string]: 5 }}>
        <Metric label="Total deposits" value={<Money c={m.deposits} />} foot={<>{w.associations.length} associations</>} />
        <Metric label="Operating" value={<Money c={m.operating} />} foot={<>{fmtPct((m.operating / m.deposits) * 100)} of deposits</>} />
        <Metric label="Reserves at bank" value={<Money c={m.reserve} />} foot={<>{fmtPct((m.reserve / m.deposits) * 100)} of deposits</>} />
        <Metric label="Reciprocal network" value={<Money c={m.reciprocal} />} tone="t-violet" foot="Fully insured across member banks" />
        <Metric label="Uninsured" value={<Money c={m.uninsured} />} tone={m.uninsured ? "t-coral" : "t-mint"} foot={<>{m.atRisk} association{m.atRisk === 1 ? "" : "s"} above $250K at one bank</>} />
      </div>

      <div className="grid g-main">
        <Panel
          title="Exposure city"
          desc="Each building is an association. Anything rising through the brass plane sits above the $250K insurance limit at a single bank."
        >
          <CashCity world={w} />
        </Panel>
        <Panel title="Insurance coverage" desc="Share of association deposits protected by deposit insurance.">
          <div style={{ display: "grid", placeItems: "center", marginTop: 4 }}>
            <Gauge
              value={m.insuredPct}
              color={m.insuredPct > 99.9 ? "var(--mint)" : m.insuredPct > 90 ? "var(--amber)" : "var(--coral)"}
              label={<><div className="figure" style={{ fontSize: 38, lineHeight: 1 }}>{fmtPct(m.insuredPct, 2)}</div><div className="muted" style={{ fontSize: 12 }}>insured</div></>}
            />
          </div>
          <button type="button" className="btn primary" style={{ width: "100%", justifyContent: "center", marginTop: 14 }} disabled={!m.uninsured} onClick={() => st.sweepAll()}>
            <ShieldCheck /> {m.uninsured ? `Insure ${fmtUsd(m.uninsured, { compact: true, decimals: 1 })} across ${m.atRisk} association${m.atRisk === 1 ? "" : "s"}` : "Every dollar is insured"}
          </button>
          <p className="muted" style={{ fontSize: 12, marginTop: 8 }}>
            Moves balances above the limit into a reciprocal deposit network. Funds stay with the same bank relationship, and the move is recorded in the audit vault.
          </p>
          <div className="stack" style={{ gap: 0, marginTop: 14, maxHeight: 210, overflow: "auto" }}>
            {exposed.slice(0, 8).map((a) => (
              <div key={a.id} className="row" style={{ padding: "8px 0", borderTop: "1px solid var(--line)", fontSize: 12.5 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="ellipsis">{a.name}</div>
                  <div className="muted">{bankById(w, a.bankId).short}</div>
                </div>
                <span className="t-coral num">{fmtUsd(uninsured(a), { compact: true, decimals: 1 })}</span>
                <button type="button" className="btn sm" onClick={() => st.sweep(a.id)}>Insure</button>
              </div>
            ))}
            {exposed.length === 0 && <div className="empty"><ShieldCheck />No association is above the limit.</div>}
          </div>
        </Panel>
      </div>

      <Panel title="Cash forecast" desc="Mint is actual. Brass is projected, with an 80% confidence band. Assessment inflows land early in the month; vendor runs hit mid-month and month-end.">
        <CashChart data={w.cash} height={230} />
      </Panel>

      <Panel
        flush
        title="Positions by association"
        desc="Operating, reserve and reciprocal balances with exposure above the limit."
        actions={
          <div className="seg" role="group" aria-label="Sort">
            <button type="button" aria-pressed={sort === "exposure"} onClick={() => setSort("exposure")}>By exposure</button>
            <button type="button" aria-pressed={sort === "balance"} onClick={() => setSort("balance")}>By balance</button>
          </div>
        }
      >
        <div className="table-wrap" style={{ maxHeight: 440, marginTop: 14 }}>
          <table className="t">
            <thead>
              <tr>
                <th>Association</th><th>Bank</th><th className="r">Operating</th><th className="r">Reserve</th><th className="r">Reciprocal</th>
                <th style={{ width: 180 }}>Mix</th><th className="r">Uninsured</th><th />
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => {
                const b = bankById(w, a.bankId);
                const u = uninsured(a);
                return (
                  <tr key={a.id} className={focus === a.id ? "sel" : ""}>
                    <td><div>{a.name}</div><div className="muted" style={{ fontSize: 12 }}>{a.city}, {a.state} · {a.units} units</div></td>
                    <td><span className="row" style={{ gap: 6 }}><span className="dot" style={{ background: b.color }} />{b.short}</span></td>
                    <td className="r num">{fmtUsd(a.operating, { compact: true, decimals: 1 })}</td>
                    <td className="r num">{fmtUsd(a.reserve, { compact: true, decimals: 1 })}</td>
                    <td className="r num t-violet">{a.reciprocal ? fmtUsd(a.reciprocal, { compact: true, decimals: 1 }) : "—"}</td>
                    <td><StackBar parts={[{ value: a.operating, color: "#8cc8ff", label: "Operating" }, { value: a.reserve, color: "#7fe0c3", label: "Reserve" }, { value: a.reciprocal, color: "#b9a6ff", label: "Reciprocal" }]} height={7} /></td>
                    <td className={`r num ${u ? "t-coral" : "muted"}`}>{u ? fmtUsd(u, { compact: true, decimals: 1 }) : "Insured"}</td>
                    <td className="r">{u > 0 && <button type="button" className="btn sm" onClick={() => st.sweep(a.id)}>Insure</button>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  );
}
