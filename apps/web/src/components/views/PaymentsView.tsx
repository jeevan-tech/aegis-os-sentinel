"use client";

import { fmtNum, fmtPct, fmtTime, fmtUsd } from "@/engine/core";
import { bankById, metrics } from "@/engine/engine";
import type { Channel, PayStage } from "@/engine/model";
import { useTreasury, useWorld } from "@/store/useTreasury";
import { Donut, MiniBars, Sparkline } from "../charts";
import { Metric, Money, Panel } from "../ui";

export const CHANNEL_COLOR: Record<Channel, string> = {
  ACH: "#8cc8ff", Card: "#b9a6ff", "Lockbox check": "#e3b567", eCheck: "#7fe0c3", "Bill pay": "#e6eef2",
};

const STAGES: { id: PayStage; label: string; desc: string }[] = [
  { id: "received", label: "Received", desc: "Arrived from rail or lockbox scan" },
  { id: "captured", label: "Captured at bank", desc: "Funds confirmed in association account" },
  { id: "matched", label: "Matched", desc: "Tied to owner ledger and charge" },
  { id: "posted", label: "Posted", desc: "Booked to general ledger" },
];

const STAGE_CHIP: Record<PayStage, [string, string]> = {
  received: ["sky", "Received"], captured: ["violet", "Captured"], matched: ["mint", "Matched"], posted: ["plain", "Posted"], exception: ["coral", "Exception"],
};

export default function PaymentsView() {
  const w = useWorld();
  const m = metrics(w);
  const st = useTreasury.getState();
  const byStage = (s: PayStage) => w.payments.filter((p) => p.stage === s);
  const channels = (Object.keys(CHANNEL_COLOR) as Channel[]).map((c) => {
    const ps = w.payments.filter((p) => p.channel === c);
    const ok = ps.filter((p) => p.stage !== "exception").length;
    return { c, n: ps.length, amt: ps.reduce((s, p) => s + p.amount, 0), rate: ps.length ? (ok / ps.length) * 100 : 100 };
  });
  const lockboxToday = Math.round(w.counters.processedToday * 0.22);

  return (
    <>
      <div className="strip">
        <Metric label="Posted today" value={fmtNum(w.counters.processedToday)} foot={<Money c={w.counters.collectedToday} />} />
        <Metric label="Median time to ledger" value={`${w.counters.avgPostSeconds.toFixed(1)}s`} tone="t-mint" foot="From rail arrival to GL posting" />
        <Metric label="Auto-match rate" value={fmtPct(m.autoRate)} foot={<Sparkline data={w.matchRateSeries} width={140} height={22} />} />
        <Metric label="Lockbox items read" value={fmtNum(lockboxToday)} tone="t-brass" foot="99.2% coupon OCR read rate" />
      </div>

      <Panel title="Payment pipeline" desc="The last 90 homeowner payments, live. Each square is one payment, coloured by how it was paid.">
        <div className="pipe" style={{ border: "1px solid var(--line)", borderRadius: 12 }}>
          {STAGES.map((s) => {
            const ps = byStage(s.id);
            return (
              <div key={s.id} className="pipe-stage">
                <div className="row" style={{ justifyContent: "space-between" }}>
                  <span style={{ fontWeight: 600, fontSize: 13 }}>{s.label}</span>
                  <span className="muted num" style={{ fontSize: 12 }}>{fmtUsd(ps.reduce((x, p) => x + p.amount, 0), { compact: true, decimals: 1 })}</span>
                </div>
                <div className="muted" style={{ fontSize: 12 }}>{s.desc}</div>
                <div className="pipe-count">{ps.length}</div>
                <div className="pipe-beads">
                  {ps.slice(0, 60).map((p) => <i key={p.id} className="bead" title={`${p.channel} · ${fmtUsd(p.amount)}`} style={{ background: CHANNEL_COLOR[p.channel] }} />)}
                </div>
              </div>
            );
          })}
        </div>
        <div className="row" style={{ marginTop: 14, flexWrap: "wrap", gap: 16 }}>
          {(Object.keys(CHANNEL_COLOR) as Channel[]).map((c) => (
            <span key={c} className="row" style={{ gap: 6, fontSize: 12 }}><i className="legend-sw" style={{ background: CHANNEL_COLOR[c] }} />{c}</span>
          ))}
          <span className="spacer" />
          <span className="chip coral">{byStage("exception").length} diverted to exceptions</span>
          <button type="button" className="btn sm" onClick={() => st.setView("recon")}>Review exceptions</button>
        </div>
      </Panel>

      <div className="grid g-main-r">
        <Panel title="How owners pay" desc="Share of recent payments by channel.">
          <div style={{ display: "grid", placeItems: "center", margin: "6px 0 14px" }}>
            <Donut
              size={168}
              thickness={18}
              segments={channels.map((x) => ({ label: x.c, value: x.n, color: CHANNEL_COLOR[x.c] }))}
              center={<div><div className="figure" style={{ fontSize: 30 }}>{w.payments.length}</div><div className="muted" style={{ fontSize: 11.5 }}>recent payments</div></div>}
            />
          </div>
          <table className="t">
            <thead><tr><th>Channel</th><th className="r">Count</th><th className="r">Volume</th><th className="r">Clean</th></tr></thead>
            <tbody>
              {channels.map((x) => (
                <tr key={x.c}>
                  <td><span className="row" style={{ gap: 7 }}><i className="legend-sw" style={{ background: CHANNEL_COLOR[x.c] }} />{x.c}</span></td>
                  <td className="r num">{x.n}</td>
                  <td className="r num">{fmtUsd(x.amt, { compact: true, decimals: 1 })}</td>
                  <td className={`r num ${x.rate < 93 ? "t-amber" : "t-mint"}`}>{fmtPct(x.rate, 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div style={{ marginTop: 16 }}>
            <div className="muted" style={{ fontSize: 12, marginBottom: 6 }}>Arrivals per tick</div>
            <MiniBars data={w.throughput} height={44} color="var(--brass)" />
          </div>
        </Panel>

        <Panel flush title="Live payment stream" desc="Newest first. Amounts are the owner's assessment payment.">
          <div className="table-wrap" style={{ maxHeight: 620, marginTop: 14 }}>
            <table className="t nowrap">
              <thead>
                <tr><th>Time</th><th>Association</th><th>Unit</th><th>Channel</th><th className="r">Amount</th><th className="r">Match</th><th>Status</th></tr>
              </thead>
              <tbody>
                {w.payments.slice(0, 40).map((p) => {
                  const a = w.associations.find((x) => x.id === p.assocId)!;
                  const [chip, label] = STAGE_CHIP[p.stage];
                  return (
                    <tr key={p.id}>
                      <td className="code muted">{fmtTime(p.ts)}</td>
                      <td className="ellipsis" style={{ maxWidth: 230 }} title={`${a.name} · ${bankById(w, p.bankId).short}`}>{a.name}</td>
                      <td className="muted">{p.unit}</td>
                      <td><span className="row" style={{ gap: 6 }}><i className="legend-sw" style={{ background: CHANNEL_COLOR[p.channel], borderRadius: 99 }} />{p.channel}</span></td>
                      <td className="r num">{fmtUsd(p.amount)}</td>
                      <td className="r num muted">{p.stage === "received" ? "—" : `${p.confidence}%`}</td>
                      <td><span className={`chip ${chip}`}>{label}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </>
  );
}
