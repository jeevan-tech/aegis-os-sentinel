"use client";

import {
  Bot, CircleAlert, CircleCheck, Fingerprint, Inbox, Info, Landmark, Pause, Play, Radar, Scale, Search,
  ShieldAlert, Vault, Zap, type LucideIcon,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { fmtUsd } from "@/engine/core";
import { metrics } from "@/engine/engine";
import type { EventTone } from "@/engine/model";
import { useTreasury, useWorld, type ViewId } from "@/store/useTreasury";

export const VIEWS: { id: ViewId; label: string; icon: LucideIcon; title: string; sub: string }[] = [
  { id: "command", label: "Command", icon: Radar, title: "Treasury command", sub: "Every association, bank and dollar in motion" },
  { id: "liquidity", label: "Cash & insurance", icon: Vault, title: "Cash & deposit insurance", sub: "Positions by bank, forecast, and exposure above the $250K limit" },
  { id: "payments", label: "Payments & lockbox", icon: Inbox, title: "Payments & lockbox", sub: "Homeowner payments from arrival to posted ledger" },
  { id: "recon", label: "Reconciliation", icon: Scale, title: "Zero-leak reconciliation", sub: "Bank, ledger and in-flight items matched to the cent" },
  { id: "partners", label: "Bank partners", icon: Landmark, title: "Bank partner network", sub: "Integration health, file delivery and failover" },
  { id: "risk", label: "Fraud & controls", icon: ShieldAlert, title: "Fraud & payment controls", sub: "Vendor bank changes, positive pay and approvals" },
  { id: "vault", label: "Audit vault", icon: Fingerprint, title: "Audit vault", sub: "Tamper-evident, hash-chained record of every money movement" },
];

export function BrandMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 32 32" aria-hidden>
      <defs>
        <linearGradient id="bm" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7fe0c3" />
          <stop offset="1" stopColor="#e3b567" />
        </linearGradient>
      </defs>
      <path d="M16 2.5 28 8v8.4c0 6.6-5 11.3-12 13.1C9 27.7 4 23 4 16.4V8z" fill="none" stroke="url(#bm)" strokeWidth="1.8" />
      <circle cx="16" cy="15.5" r="4.2" fill="url(#bm)" />
      <path d="M16 6.5v4.8M16 19.7v4.8M7.8 15.5h4M20.2 15.5h4" stroke="#7fe0c3" strokeWidth="1.3" strokeLinecap="round" opacity=".7" />
    </svg>
  );
}

export function Rail() {
  const w = useWorld();
  const view = useTreasury((s) => s.view);
  const setView = useTreasury((s) => s.setView);
  const m = metrics(w);
  const counts: Partial<Record<ViewId, { n: number; warn?: boolean }>> = {
    recon: { n: m.openExceptions + m.breaches },
    risk: { n: m.highRisk },
    partners: { n: m.degradedBanks, warn: true },
  };
  return (
    <aside className="rail" aria-label="Primary">
      <div className="brand">
        <BrandMark />
        <div>
          <div className="brand-name">Aegis Treasury</div>
          <div className="brand-sub">Association banking OS</div>
        </div>
      </div>
      <nav className="nav">
        {VIEWS.map((v, i) => {
          const Icon = v.icon;
          const c = counts[v.id];
          return (
            <div key={v.id} style={{ display: "contents" }}>
              {i === 1 && <div className="nav-group">Money</div>}
              {i === 4 && <div className="nav-group">Network & trust</div>}
              <button type="button" className="nav-item" aria-current={view === v.id ? "page" : undefined} onClick={() => setView(v.id)}>
                <Icon />
                <span>{v.label}</span>
                {c && c.n > 0 && <span className={`nav-count${c.warn ? " warn" : ""}`}>{c.n}</span>}
              </button>
            </div>
          );
        })}
      </nav>
      <div className="rail-foot">
        <div className="avatar">JR</div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 560 }} className="ellipsis">J. Rivera</div>
          <div style={{ fontSize: 11.5 }} className="muted ellipsis">{w.portfolio}</div>
        </div>
      </div>
    </aside>
  );
}

export function InvariantPill() {
  const w = useWorld();
  const m = metrics(w);
  const setView = useTreasury((s) => s.setView);
  return (
    <button type="button" className={`invariant ${m.zeroLeak ? "ok" : "bad"}`} onClick={() => setView("recon")} title="bank − ledger − in-flight − held exceptions, per association">
      <span className="pulse" />
      {m.zeroLeak ? "Every cent explained" : `${fmtUsd(m.unexplained, { compact: true, decimals: 1 })} unexplained in ${m.breaches} association${m.breaches > 1 ? "s" : ""}`}
    </button>
  );
}

export function Topbar() {
  const view = useTreasury((s) => s.view);
  const paused = useTreasury((s) => s.paused);
  const togglePause = useTreasury((s) => s.togglePause);
  const setPalette = useTreasury((s) => s.setPalette);
  const v = VIEWS.find((x) => x.id === view)!;
  return (
    <header className="topbar">
      <div className="crumb">
        <h1 className="crumb-title">{v.title}</h1>
        <p className="crumb-sub">{v.sub}</p>
      </div>
      <button type="button" className="search" onClick={() => setPalette(true)} aria-label="Search and run commands">
        <Search size={15} />
        <span>Search associations, banks, actions</span>
        <span className="kbd">⌘K</span>
      </button>
      <InvariantPill />
      <button type="button" className="btn ghost" onClick={togglePause} aria-label={paused ? "Resume live feed" : "Pause live feed"} title={paused ? "Resume live feed" : "Pause live feed"}>
        {paused ? <Play /> : <Pause />}
        <span style={{ fontSize: 12 }}>{paused ? "Paused" : "Live"}</span>
      </button>
    </header>
  );
}

/* ── Command palette ── */
type Cmd = { id: string; group: string; label: string; hint?: string; icon: LucideIcon; run: () => void };

export function CommandPalette() {
  const open = useTreasury((s) => s.paletteOpen);
  const setPalette = useTreasury((s) => s.setPalette);
  const w = useWorld();
  const st = useTreasury.getState();
  const [q, setQ] = useState("");
  const [idx, setIdx] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        useTreasury.getState().setPalette(!useTreasury.getState().paletteOpen);
      }
      if (e.key === "Escape") useTreasury.getState().setPalette(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    if (open) { setQ(""); setIdx(0); setTimeout(() => input.current?.focus(), 10); }
  }, [open]);

  const cmds = useMemo<Cmd[]>(() => {
    const list: Cmd[] = [
      { id: "a-recon", group: "Actions", label: "Run deep reconciliation", hint: "Trace every unexplained variance", icon: Scale, run: () => { st.deepReconcile(); st.setView("recon"); } },
      { id: "a-ai", group: "Actions", label: "Let Aegis AI clear high-confidence exceptions", hint: "≥ 90% confidence", icon: Bot, run: () => st.autoResolve() },
      { id: "a-sweep", group: "Actions", label: "Insure all balances above $250K", hint: "Reciprocal network sweep", icon: Vault, run: () => { st.sweepAll(); st.setView("liquidity"); } },
      { id: "a-verify", group: "Actions", label: "Verify audit chain", hint: "Re-hash every entry", icon: Fingerprint, run: () => { st.verify(); st.setView("vault"); } },
      { id: "a-outage", group: "Actions", label: "Simulate a bank API outage", hint: "Watch failover", icon: Zap, run: () => { st.outage(w.banks[1].id); st.setView("partners"); } },
      ...VIEWS.map((v) => ({ id: `v-${v.id}`, group: "Go to", label: v.title, icon: v.icon, run: () => st.setView(v.id) })),
      ...w.banks.map((b) => ({ id: `b-${b.id}`, group: "Bank partners", label: b.name, hint: b.integration, icon: Landmark, run: () => { st.setFocusBank(b.id); st.setView("partners"); } })),
      ...w.associations.map((a) => ({ id: `as-${a.id}`, group: "Associations", label: a.name, hint: `${a.city}, ${a.state} · ${a.units} units`, icon: Scale, run: () => { st.setFocusAssoc(a.id); st.setView("recon"); } })),
    ];
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w.banks, w.associations]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    const r = s ? cmds.filter((c) => (c.label + " " + (c.hint ?? "") + " " + c.group).toLowerCase().includes(s)) : cmds.filter((c) => c.group !== "Associations");
    return r.slice(0, 40);
  }, [cmds, q]);

  if (!open) return null;
  const run = (c: Cmd) => { c.run(); setPalette(false); };
  let lastGroup = "";
  return (
    <div className="scrim" onMouseDown={() => setPalette(false)}>
      <div className="palette" role="dialog" aria-label="Command palette" onMouseDown={(e) => e.stopPropagation()}>
        <input
          ref={input}
          value={q}
          placeholder="Type a command, association or bank…"
          onChange={(e) => { setQ(e.target.value); setIdx(0); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setIdx((i) => Math.min(filtered.length - 1, i + 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setIdx((i) => Math.max(0, i - 1)); }
            if (e.key === "Enter" && filtered[idx]) run(filtered[idx]);
          }}
        />
        <div className="palette-list">
          {filtered.length === 0 && <div className="empty">No match. Try a bank, a city or “reconcile”.</div>}
          {filtered.map((c, i) => {
            const Icon = c.icon;
            const head = c.group !== lastGroup ? <div className="palette-group">{c.group}</div> : null;
            lastGroup = c.group;
            return (
              <div key={c.id}>
                {head}
                <button type="button" className="palette-item" data-active={i === idx} onMouseEnter={() => setIdx(i)} onClick={() => run(c)}>
                  <Icon />
                  <span>{c.label}</span>
                  {c.hint && <span className="muted" style={{ marginLeft: "auto", fontSize: 12 }}>{c.hint}</span>}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ── Toasts ── */
const TONE_ICON: Record<EventTone, { icon: LucideIcon; cls: string }> = {
  good: { icon: CircleCheck, cls: "t-mint" },
  bad: { icon: CircleAlert, cls: "t-coral" },
  warn: { icon: CircleAlert, cls: "t-amber" },
  info: { icon: Info, cls: "t-sky" },
  ai: { icon: Bot, cls: "t-violet" },
};

export function Toasts() {
  const toasts = useTreasury((s) => s.toasts);
  const dismiss = useTreasury((s) => s.dismiss);
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => {
        const { icon: Icon, cls } = TONE_ICON[t.tone];
        return (
          <button type="button" key={t.id} className="toast" onClick={() => dismiss(t.id)} style={{ textAlign: "left" }}>
            <Icon size={18} className={cls} />
            <div>
              <div className="toast-title">{t.title}</div>
              {t.detail && <div className="toast-detail">{t.detail}</div>}
            </div>
          </button>
        );
      })}
    </div>
  );
}

export const toneIcon = TONE_ICON;
