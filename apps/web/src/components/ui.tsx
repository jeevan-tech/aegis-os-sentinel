"use client";

import type { ReactNode } from "react";
import { fmtAgo, fmtUsd, type Cents } from "@/engine/core";
import type { FeedEvent, Health, Severity } from "@/engine/model";
import { toneIcon } from "./shell";

export function Panel({
  title, desc, actions, children, flush, className = "", style,
}: {
  title?: ReactNode; desc?: ReactNode; actions?: ReactNode; children: ReactNode; flush?: boolean; className?: string; style?: React.CSSProperties;
}) {
  return (
    <section className={`panel${flush ? " flush" : ""} ${className}`} style={style}>
      {(title || actions) && (
        <div className="panel-head" style={flush ? { padding: "18px 20px 0" } : undefined}>
          <div>
            {title && <h2 className="panel-title">{title}</h2>}
            {desc && <p className="panel-desc">{desc}</p>}
          </div>
          {actions && <div className="panel-actions">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export function Metric({ label, value, foot, tone }: { label: ReactNode; value: ReactNode; foot?: ReactNode; tone?: string }) {
  return (
    <div>
      <div className="metric-label">{label}</div>
      <div className={`metric-value ${tone ?? ""}`}>{value}</div>
      {foot && <div className="metric-foot">{foot}</div>}
    </div>
  );
}

export const Money = ({ c, compact = true, className = "" }: { c: Cents; compact?: boolean; className?: string }) => (
  <span className={`num ${className}`}>{fmtUsd(c, { compact, decimals: compact ? (Math.abs(c) >= 100_000_000 ? 2 : 1) : 2 })}</span>
);

export const SEVERITY_CHIP: Record<Severity, string> = { critical: "coral", high: "coral", medium: "amber", low: "sky" };

export function HealthChip({ h }: { h: Health }) {
  const map = { operational: ["mint", "Operational"], degraded: ["amber", "Degraded · failover"], outage: ["coral", "Outage"] } as const;
  const [c, l] = map[h];
  return (
    <span className={`chip ${c}`}>
      <span className="dot" style={{ background: "currentColor" }} /> {l}
    </span>
  );
}

export function Feed({ events, now, limit = 14 }: { events: FeedEvent[]; now: number; limit?: number }) {
  return (
    <div className="feed">
      {events.slice(0, limit).map((e, i) => {
        const { icon: Icon, cls } = toneIcon[e.tone];
        return (
          <div key={e.id} className={`feed-item${i === 0 && now - e.ts < 1600 ? " fresh" : ""}`}>
            <Icon size={15} className={cls} style={{ marginTop: 2 }} />
            <div style={{ minWidth: 0 }}>
              <div className="feed-title ellipsis">{e.title}</div>
              <div className="feed-detail ellipsis">{e.detail}</div>
            </div>
            <div className="right" style={{ fontSize: 12 }}>
              {e.amount != null && e.amount !== 0 && <div className="num">{fmtUsd(e.amount, { compact: Math.abs(e.amount) >= 1_000_000 })}</div>}
              <div className="muted">{fmtAgo(e.ts, now)}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
