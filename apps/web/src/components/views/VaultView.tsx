"use client";

import { Fingerprint, RotateCcw, ShieldCheck, TriangleAlert } from "lucide-react";
import { fmtTime, fmtUsd } from "@/engine/core";
import { useTreasury, useWorld } from "@/store/useTreasury";
import { Metric, Panel } from "../ui";

const short = (h: string) => `${h.slice(0, 8)}…${h.slice(-6)}`;

export default function VaultView() {
  const w = useWorld();
  const st = useTreasury.getState();
  const verdict = useTreasury((s) => s.lastVerdict);
  const broken = verdict && !verdict.valid ? verdict.brokenAt : null;
  const entries = [...w.audit].reverse().slice(0, 60);
  const money = w.audit.filter((e) => e.amount !== 0).length;

  return (
    <>
      <section
        className="panel"
        style={{
          display: "flex", alignItems: "center", gap: 18, flexWrap: "wrap",
          borderColor: broken ? "rgba(255,122,107,.45)" : "rgba(127,224,195,.3)",
          background: broken ? "linear-gradient(90deg, rgba(255,122,107,.15), rgba(16,33,47,.4))" : "linear-gradient(90deg, rgba(127,224,195,.1), rgba(16,33,47,.4))",
        }}
      >
        {broken ? <TriangleAlert size={34} className="t-coral" /> : <ShieldCheck size={34} className="t-mint" />}
        <div style={{ flex: 1, minWidth: 260 }}>
          <div style={{ fontSize: 20, fontWeight: 620, letterSpacing: "-0.015em" }}>
            {broken ? `Entry #${broken} was altered after it was written.` : "The record is intact."}
          </div>
          <div className="dim" style={{ fontSize: 13, marginTop: 2 }}>
            {broken
              ? "Its hash no longer matches its contents, so every entry after it is untrusted until restored from a replica."
              : verdict
                ? `${verdict.checked} entries re-hashed in ${verdict.ms.toFixed(1)} ms. Each one seals the one before it.`
                : "Verify to re-hash every entry."}
          </div>
        </div>
        <div className="row" style={{ flexWrap: "wrap" }}>
          <button type="button" className="btn primary" onClick={() => st.verify()}><Fingerprint /> Verify chain</button>
          {w.tamperedSeq == null ? (
            <button type="button" className="btn ghost" onClick={() => st.tamper()}>Try to tamper with an entry</button>
          ) : (
            <button type="button" className="btn" onClick={() => st.restore()}><RotateCcw /> Restore from replica</button>
          )}
        </div>
      </section>

      <div className="strip">
        <Metric label="Entries in this window" value={w.audit.length} foot="Rolling 400, older entries archived" />
        <Metric label="Money movements" value={money} tone="t-brass" foot="Every cent that changed hands" />
        <Metric label="Head hash" value={<span className="code" style={{ fontSize: 15 }}>{short(w.audit[w.audit.length - 1]?.hash ?? "")}</span>} foot="SHA-256 over the previous hash and the entry" />
        <Metric label="Last verified" value={verdict ? (verdict.valid ? "Intact" : "Broken") : "—"} tone={verdict && !verdict.valid ? "t-coral" : "t-mint"} foot={verdict ? `${verdict.checked} entries` : "Not yet run"} />
      </div>

      <div className="grid g-main">
        <Panel flush title="Chain" desc="Newest first. Each entry's hash covers its own fields plus the hash before it.">
          <div className="chain" style={{ maxHeight: 640, overflow: "auto", marginTop: 14, borderTop: "1px solid var(--line)" }}>
            {entries.map((e) => {
              const isBroken = broken === e.seq;
              const after = broken != null && e.seq > broken;
              return (
                <div key={e.seq} className={`block${isBroken ? " broken" : ""}${after ? " after-break" : ""}`}>
                  <div className="seq">#{e.seq}</div>
                  <div style={{ minWidth: 0 }}>
                    <div className="row" style={{ gap: 8 }}>
                      <span className="code" style={{ fontSize: 11.5, color: isBroken ? "var(--coral)" : "var(--brass)" }}>{e.action}</span>
                      <span className="ellipsis" style={{ fontSize: 13 }}>{e.subject}</span>
                    </div>
                    <div className="hash" style={{ marginTop: 3 }}>
                      {short(e.prevHash)} → <b style={isBroken ? { color: "var(--coral)" } : undefined}>{short(e.hash)}</b> · {e.actor} · {fmtTime(e.ts)}
                    </div>
                  </div>
                  <div className="right num" style={{ fontSize: 13 }}>{e.amount ? fmtUsd(e.amount) : ""}</div>
                </div>
              );
            })}
          </div>
        </Panel>
        <div className="stack" style={{ gap: 20 }}>
          <Panel title="Why this can't be quietly edited">
            <div className="stack dim" style={{ fontSize: 13, gap: 10 }}>
              <p>Every action that touches money writes an entry: who did it, what, which association and the amount in cents.</p>
              <p>The entry is sealed with a SHA-256 hash of its contents and the previous entry's hash. Change one character anywhere and that hash, and every one after it, stops matching.</p>
              <p>Verification runs in your browser, so you don't have to trust the server to tell you the record is clean.</p>
            </div>
          </Panel>
          <Panel title="Try it">
            <ol className="dim" style={{ margin: 0, paddingLeft: 18, fontSize: 13, display: "grid", gap: 8 }}>
              <li>Select <b style={{ color: "var(--text)" }}>Try to tamper with an entry</b>. A past entry gets $1,000 added without re-hashing.</li>
              <li>Select <b style={{ color: "var(--text)" }}>Verify chain</b>. The altered entry is pinpointed.</li>
              <li>Select <b style={{ color: "var(--text)" }}>Restore from replica</b> to put it back and re-verify.</li>
            </ol>
          </Panel>
        </div>
      </div>
    </>
  );
}
