"use client";

import { useId, useMemo, useRef, useState } from "react";
import { fmtUsd, type Cents } from "@/engine/core";
import type { CashPoint } from "@/engine/model";

/* ── Sparkline ── */
export function Sparkline({
  data,
  color = "var(--mint)",
  height = 34,
  width = 120,
  fill = true,
  strokeWidth = 1.6,
}: {
  data: number[];
  color?: string;
  height?: number;
  width?: number;
  fill?: boolean;
  strokeWidth?: number;
}) {
  const id = useId().replace(/:/g, "");
  if (data.length < 2) return <svg width={width} height={height} />;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = max - min || 1;
  const pts = data.map((v, i) => [(i / (data.length - 1)) * width, height - 3 - ((v - min) / span) * (height - 6)] as const);
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
  const last = pts[pts.length - 1];
  return (
    <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" style={{ display: "block", maxWidth: width }} aria-hidden>
      <defs>
        <linearGradient id={`sg${id}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.28" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {fill && <path d={`${d}L${width},${height}L0,${height}Z`} fill={`url(#sg${id})`} />}
      <path d={d} fill="none" stroke={color} strokeWidth={strokeWidth} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      <circle cx={last[0]} cy={last[1]} r="2.4" fill={color} />
    </svg>
  );
}

/* ── Cash position: 90 days actual + 60 days forecast with confidence band ── */
export function CashChart({ data, height = 250 }: { data: CashPoint[]; height?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const W = 900;
  const H = height;
  const pad = { l: 8, r: 64, t: 14, b: 26 };
  const { min, max } = useMemo(() => {
    let lo = Infinity, hi = -Infinity;
    for (const p of data) {
      lo = Math.min(lo, p.lo ?? p.total);
      hi = Math.max(hi, p.hi ?? p.total);
    }
    const m = (hi - lo) * 0.12;
    return { min: lo - m, max: hi + m };
  }, [data]);
  const x = (i: number) => pad.l + (i / (data.length - 1)) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - (v - min) / (max - min)) * (H - pad.t - pad.b);
  const todayIdx = data.findIndex((p) => p.day === 0);
  const path = (from: number, to: number, key: (p: CashPoint) => number) =>
    data.slice(from, to + 1).map((p, k) => `${k ? "L" : "M"}${x(from + k).toFixed(1)},${y(key(p)).toFixed(1)}`).join("");
  const actual = path(0, todayIdx, (p) => p.total);
  const forecast = path(todayIdx, data.length - 1, (p) => p.total);
  const bandTop = data.slice(todayIdx + 1).map((p, k) => `${x(todayIdx + 1 + k).toFixed(1)},${y(p.hi!).toFixed(1)}`);
  const bandBot = data.slice(todayIdx + 1).map((p, k) => `${x(todayIdx + 1 + k).toFixed(1)},${y(p.lo!).toFixed(1)}`).reverse();
  const band = `M${x(todayIdx)},${y(data[todayIdx].total)}L${bandTop.join("L")}L${bandBot.join("L")}Z`;
  const ticks = 4;
  const gridVals = Array.from({ length: ticks + 1 }, (_, i) => min + ((max - min) * i) / ticks);
  const months = data
    .map((p, i) => ({ i, d: new Date(Date.now() + p.day * 86_400_000) }))
    .filter(({ d }) => d.getDate() === 1);

  const onMove = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const i = Math.round(((px - pad.l) / (W - pad.l - pad.r)) * (data.length - 1));
    setHover(Math.max(0, Math.min(data.length - 1, i)));
  };
  const hp = hover != null ? data[hover] : null;

  return (
    <div ref={ref} style={{ position: "relative" }} onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} preserveAspectRatio="none" style={{ display: "block" }} role="img" aria-label="Portfolio cash position, last 90 days and 60-day forecast">
        <defs>
          <linearGradient id="cashfill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#7fe0c3" stopOpacity="0.22" />
            <stop offset="1" stopColor="#7fe0c3" stopOpacity="0" />
          </linearGradient>
        </defs>
        {gridVals.map((v, i) => (
          <g key={i}>
            <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} stroke="rgba(160,196,214,0.08)" vectorEffect="non-scaling-stroke" />
            <text x={W - pad.r + 8} y={y(v) + 4} fill="#6f8696" fontSize="11">{fmtUsd(v, { compact: true, decimals: 1 })}</text>
          </g>
        ))}
        {months.map(({ i, d }) => (
          <text key={i} x={x(i)} y={H - 6} fill="#6f8696" fontSize="11" textAnchor="middle">
            {d.toLocaleString("en-US", { month: "short" })}
          </text>
        ))}
        <path d={`${actual}L${x(todayIdx)},${H - pad.b}L${x(0)},${H - pad.b}Z`} fill="url(#cashfill)" />
        <path d={band} fill="rgba(227,181,103,0.12)" />
        <path d={actual} fill="none" stroke="#7fe0c3" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        <path d={forecast} fill="none" stroke="#e3b567" strokeWidth="2" strokeDasharray="5 5" vectorEffect="non-scaling-stroke" />
        <line x1={x(todayIdx)} x2={x(todayIdx)} y1={pad.t} y2={H - pad.b} stroke="rgba(230,238,242,0.25)" strokeDasharray="2 4" vectorEffect="non-scaling-stroke" />
        <text x={x(todayIdx) + 6} y={pad.t + 10} fill="#a7b8c4" fontSize="11">Today</text>
        {hp && hover != null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={H - pad.b} stroke="rgba(230,238,242,0.35)" vectorEffect="non-scaling-stroke" />
            <circle cx={x(hover)} cy={y(hp.total)} r="4" fill={hp.day > 0 ? "#e3b567" : "#7fe0c3"} stroke="#07111b" strokeWidth="2" />
          </g>
        )}
      </svg>
      {hp && hover != null && (
        <div
          className="glass"
          style={{ position: "absolute", top: 6, left: `clamp(8px, calc(${(x(hover) / W) * 100}% - 90px), calc(100% - 200px))`, width: 190, pointerEvents: "none", fontSize: 12 }}
        >
          <div className="muted">
            {new Date(Date.now() + hp.day * 86_400_000).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}
            {hp.day > 0 ? " · forecast" : ""}
          </div>
          <div className="figure" style={{ fontSize: 22 }}>{fmtUsd(hp.total, { compact: true, decimals: 2 })}</div>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <span className="t-mint">+{fmtUsd(hp.inflow, { compact: true })}</span>
            <span className="t-coral">−{fmtUsd(hp.outflow, { compact: true })}</span>
          </div>
          {hp.lo != null && <div className="muted">80% band {fmtUsd(hp.lo, { compact: true, decimals: 1 })} – {fmtUsd(hp.hi!, { compact: true, decimals: 1 })}</div>}
        </div>
      )}
    </div>
  );
}

/* ── Donut ── */
export function Donut({
  segments,
  size = 150,
  thickness = 16,
  center,
}: {
  segments: { label: string; value: number; color: string }[];
  size?: number;
  thickness?: number;
  center?: React.ReactNode;
}) {
  const total = segments.reduce((s, x) => s + x.value, 0) || 1;
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  let acc = 0;
  return (
    <div style={{ position: "relative", width: size, height: size, flex: "none" }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: "rotate(-90deg)" }} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(160,196,214,0.08)" strokeWidth={thickness} />
        {segments.map((s) => {
          const len = (s.value / total) * c;
          const el = (
            <circle
              key={s.label}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={s.color}
              strokeWidth={thickness}
              strokeDasharray={`${Math.max(0, len - 2)} ${c}`}
              strokeDashoffset={-acc}
              style={{ transition: "stroke-dasharray 0.6s, stroke-dashoffset 0.6s" }}
            />
          );
          acc += len;
          return el;
        })}
      </svg>
      {center && <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", textAlign: "center" }}>{center}</div>}
    </div>
  );
}

/* ── Semicircle gauge ── */
export function Gauge({ value, color = "var(--mint)", label }: { value: number; color?: string; label?: React.ReactNode }) {
  const W = 220, H = 124, r = 92, cx = W / 2, cy = 112;
  const a = Math.PI * (1 - Math.max(0, Math.min(100, value)) / 100);
  const ex = cx + r * Math.cos(a), ey = cy - r * Math.sin(a);
  return (
    <div style={{ position: "relative", width: W, maxWidth: "100%" }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" aria-hidden>
        <path d={`M${cx - r},${cy} A${r},${r} 0 0 1 ${cx + r},${cy}`} fill="none" stroke="rgba(160,196,214,0.1)" strokeWidth="14" strokeLinecap="round" />
        <path d={`M${cx - r},${cy} A${r},${r} 0 0 1 ${ex.toFixed(2)},${ey.toFixed(2)}`} fill="none" stroke={color} strokeWidth="14" strokeLinecap="round" style={{ transition: "all 0.6s" }} />
      </svg>
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 4, textAlign: "center" }}>{label}</div>
    </div>
  );
}

/* ── Horizontal stacked bar ── */
export function StackBar({ parts, height = 10 }: { parts: { value: number; color: string; label?: string }[]; height?: number }) {
  const total = parts.reduce((s, p) => s + p.value, 0) || 1;
  return (
    <div style={{ display: "flex", height, borderRadius: 99, overflow: "hidden", background: "rgba(160,196,214,0.08)", gap: 2 }}>
      {parts.map((p, i) => (
        <div key={i} title={p.label} style={{ width: `${(p.value / total) * 100}%`, background: p.color, transition: "width 0.6s" }} />
      ))}
    </div>
  );
}

/* ── Bars over time (latency, throughput) ── */
export function MiniBars({ data, color = "var(--sky)", height = 40, max }: { data: number[]; color?: string; height?: number; max?: number }) {
  const m = max ?? Math.max(...data, 1);
  return (
    <div style={{ display: "flex", alignItems: "flex-end", gap: 2, height }}>
      {data.map((v, i) => (
        <div key={i} style={{ flex: 1, height: `${Math.max(4, (v / m) * 100)}%`, background: color, opacity: 0.35 + (i / data.length) * 0.65, borderRadius: 2 }} />
      ))}
    </div>
  );
}

export const money = (c: Cents) => fmtUsd(c, { compact: true, decimals: c >= 1e9 ? 2 : 1 });
