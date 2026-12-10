/* ──────────────────────────────────────────────────────────────────────────
 * Aegis Treasury Engine
 *
 * A self-contained, deterministic model of a community-association banking
 * portfolio: bank partners, associations, payment rails, lockbox, 3-way
 * reconciliation and a SHA-256 hash-chained audit vault.
 *
 * Core invariant (checked continuously, per association, in integer cents):
 *
 *     bank balance − GL cash − pending posting − held in open exceptions = 0
 *
 * Any non-zero value is an *unexplained variance* — a leak — and is surfaced
 * immediately. Every state change that touches money writes an audit entry.
 * ────────────────────────────────────────────────────────────────────────── */

import { createRng, sha256, toCents, type Cents, type Rng } from "./core";
import {
  FDIC_LIMIT,
  type Association,
  type AuditEntry,
  type BankPartner,
  type CashPoint,
  type Channel,
  type EventTone,
  type ExceptionKind,
  type FeedEvent,
  type Payment,
  type ReconException,
  type RiskItem,
  type Severity,
  type World,
} from "./model";

const GENESIS = "0".repeat(64);
const DAY = 86_400_000;

/* ── Reference data (fictional institutions & communities) ── */

const BANK_SEED: Omit<
  BankPartner,
  "status" | "latencyMs" | "latencyHistory" | "lastSyncTs" | "degradedUntilTick" | "failover"
>[] = [
  { id: "meridian", name: "Meridian Federal Bank", short: "Meridian", color: "#5eead4", integration: "Real-time API", services: ["Lockbox", "Positive Pay", "ACH Origination", "Reciprocal Sweep", "Remote Deposit"], baseLatencyMs: 42, uptimePct: 99.99, fileSlaPct: 99.8, autoMatchPct: 97.4, region: "West" },
  { id: "harborline", name: "Harborline Bank", short: "Harborline", color: "#a5b4fc", integration: "API + BAI2", services: ["Lockbox", "Positive Pay", "ACH Origination", "Card Acquiring"], baseLatencyMs: 68, uptimePct: 99.97, fileSlaPct: 99.4, autoMatchPct: 95.9, region: "Southeast" },
  { id: "summit", name: "Summit Trust & Savings", short: "Summit", color: "#f0abfc", integration: "BAI2 · SFTP", services: ["Lockbox", "Positive Pay", "Reciprocal Sweep"], baseLatencyMs: 210, uptimePct: 99.91, fileSlaPct: 98.2, autoMatchPct: 92.8, region: "Mountain" },
  { id: "cascade", name: "Cascade Commercial", short: "Cascade", color: "#7dd3fc", integration: "Real-time API", services: ["Lockbox", "ACH Origination", "Remote Deposit", "Card Acquiring"], baseLatencyMs: 37, uptimePct: 99.98, fileSlaPct: 99.7, autoMatchPct: 96.8, region: "Pacific NW" },
  { id: "northstar", name: "Northstar Community Bank", short: "Northstar", color: "#fcd34d", integration: "Lockbox image + BAI2", services: ["Lockbox", "Positive Pay", "Remote Deposit"], baseLatencyMs: 156, uptimePct: 99.93, fileSlaPct: 98.9, autoMatchPct: 94.1, region: "Midwest" },
  { id: "pinnacle", name: "Pinnacle Association Bank", short: "Pinnacle", color: "#fda4af", integration: "Real-time API", services: ["Lockbox", "Positive Pay", "ACH Origination", "Reciprocal Sweep", "Card Acquiring"], baseLatencyMs: 51, uptimePct: 99.99, fileSlaPct: 99.6, autoMatchPct: 97.1, region: "Southwest" },
];

const PLACES = [
  "Willow Creek", "Harbor Point", "Stonebridge", "Cedar Ridge", "Lakeshore Commons", "Sierra Vista",
  "Maple Grove", "Oak Hollow", "Bayside Landing", "Riverbend", "Aspen Glen", "Palm Terrace",
  "Highland Park", "Copper Canyon", "Silver Lake", "Magnolia Place", "Brookstone", "Eagle Crest",
  "Seabreeze", "Fox Run", "Juniper Hills", "Mission Oaks", "Pelican Cove", "Timberline",
  "Westwind", "Crystal Springs", "Heritage Square", "Laurel Heights", "Quail Ridge", "Sandpiper Shores",
  "Golden Meadow", "Briarwood", "Coral Bay Villas", "Ironwood", "Saddle Brook", "Blue Heron",
  "Kestrel Point", "Summerfield", "Vista del Lago", "Hawthorne Park", "Indigo Falls", "Cypress Pointe",
];
const SUFFIX = ["HOA", "Condominium Assn.", "Community Assn.", "Townhomes HOA", "Master Assn.", "Villas HOA"];
const CITIES: [string, string][] = [
  ["Scottsdale", "AZ"], ["Tampa", "FL"], ["Austin", "TX"], ["Charlotte", "NC"], ["Denver", "CO"],
  ["Irvine", "CA"], ["Boise", "ID"], ["Naples", "FL"], ["Raleigh", "NC"], ["Henderson", "NV"],
  ["Bellevue", "WA"], ["Plano", "TX"], ["Sarasota", "FL"], ["Columbus", "OH"], ["Atlanta", "GA"],
];

const CHANNELS: (readonly [Channel, number])[] = [
  ["ACH", 46], ["Lockbox check", 22], ["Card", 14], ["eCheck", 11], ["Bill pay", 7],
];

const EXCEPTION_PROFILES: Record<
  Exclude<ExceptionKind, "Missing deposit" | "Unbooked bank fee">,
  { weight: number; severity: Severity; suggestion: string; detail: (u: string) => string }
> = {
  "Unidentified payer": {
    weight: 34, severity: "medium",
    suggestion: "Apply to unit via fuzzy payer match",
    detail: (u) => `Lockbox item without coupon · OCR payer name matches ${u} at 88%`,
  },
  "Amount mismatch": {
    weight: 30, severity: "low",
    suggestion: "Apply as partial payment & notify owner",
    detail: (u) => `Paid amount differs from ${u} assessment due · partial or overpayment`,
  },
  "Duplicate payment": {
    weight: 22, severity: "high",
    suggestion: "Refund duplicate to originator",
    detail: (u) => `Same payer, amount and ${u} within 36h across two channels`,
  },
  "NSF return": {
    weight: 14, severity: "high",
    suggestion: "Reverse posting & assess NSF fee",
    detail: (u) => `R01 insufficient funds returned by RDFI for ${u}`,
  },
};

/* ── World creation ── */

export function createWorld(seed = 20261210, now = Date.now()): World {
  const rng = createRng(seed);

  const banks: BankPartner[] = BANK_SEED.map((b) => ({
    ...b,
    status: "operational",
    latencyMs: b.baseLatencyMs,
    latencyHistory: Array.from({ length: 48 }, () => Math.max(8, Math.round(rng.normal(b.baseLatencyMs, b.baseLatencyMs * 0.12)))),
    lastSyncTs: now - rng.int(2, 40) * 1000,
    degradedUntilTick: 0,
    failover: false,
  }));

  const bankWeights = banks.map((b, i) => [b.id, [9, 8, 6, 7, 6, 8][i]] as const);

  const associations: Association[] = PLACES.map((place, i) => {
    const units = rng.weighted([[rng.int(40, 120), 4], [rng.int(120, 400), 5], [rng.int(400, 1600), 2]] as const);
    const dues = rng.range(180, 640);
    const monthly = toCents(units * dues);
    const operating = toCents(units * dues * rng.range(0.7, 1.7));
    let reserve = toCents(units * rng.range(700, 4200));
    let reciprocal = 0;
    if (rng.chance(0.72) && reserve > toCents(150_000)) {
      // Most well-run associations already place reserves through a reciprocal network.
      reciprocal = Math.round(reserve * rng.range(0.88, 0.99));
      reserve -= reciprocal;
    }
    const [city, state] = rng.pick(CITIES);
    const bank = rng.weighted(bankWeights);
    const bankTotal = operating + reserve + reciprocal;
    return {
      id: `A${String(1001 + i)}`,
      name: `${place} ${rng.pick(SUFFIX)}`,
      city,
      state,
      units,
      bankId: bank,
      operating,
      reserve,
      reciprocal,
      ledger: bankTotal,
      pending: 0,
      held: 0,
      monthlyAssessment: monthly,
      delinquencyPct: Math.max(0.4, rng.normal(4.2, 2.6)),
      collectedMtd: Math.round(monthly * rng.range(0.42, 0.71)),
      reconHistory: Array.from({ length: 12 }, (_, m) => Math.min(100, 93 + m * 0.45 + rng.range(-1.6, 1.4))),
      lastReconTs: now - rng.int(1, 50) * 60_000,
    };
  });

  // Seed two genuine unexplained variances so the leak-detection workflow is live from second one.
  const breachA = associations[7];
  breachA.ledger -= toCents(18_420.55); // deposit landed at bank, never booked
  const breachB = associations[23];
  breachB.ledger += toCents(312.4); // bank fee debited, never booked (bank < ledger)

  const world: World = {
    tick: 0,
    now,
    operator: "J. Rivera · Controller",
    portfolio: "Crestline Community Management",
    banks,
    associations,
    payments: [],
    exceptions: [],
    risks: [],
    feed: [],
    audit: [],
    cash: buildCashSeries(rng, associations),
    counters: {
      processedToday: 1842,
      autoMatchedToday: 1779,
      collectedToday: toCents(1_284_310.42),
      leakagePreventedYtd: toCents(2_146_880.17),
      exceptionsCaughtYtd: 3912,
      avgPostSeconds: 4.8,
      hoursSavedYtd: 11_430,
    },
    throughput: Array.from({ length: 40 }, () => rng.int(1, 4)),
    matchRateSeries: Array.from({ length: 40 }, () => rng.range(95.2, 97.8)),
    tamperedSeq: null,
  };

  appendAudit(world, "system", "GENESIS", "Aegis vault initialised", 0, now - 6 * 3600_000);
  appendAudit(world, "system", "BANK_LINK", `${banks.length} bank partners linked · mTLS verified`, 0, now - 5.5 * 3600_000);

  // Seed historical exceptions (resolved + open) and risk items.
  for (let i = 0; i < 9; i++) {
    const a = rng.pick(associations);
    const ex = spawnException(world, rng, a, rng.int(80, 2400), now - rng.int(5, 240) * 60_000);
    if (i < 3) resolveException(world, ex.id, "Auto-match AI", true, ex.ts + 90_000);
  }
  for (let i = 0; i < 4; i++) spawnRisk(world, rng, now - rng.int(3, 120) * 60_000);

  world.feed.unshift(evt(now, "info", "Aegis online", `${associations.length} associations · ${banks.length} banks · invariant watch armed`));
  return world;
}

function buildCashSeries(rng: Rng, associations: Association[]): CashPoint[] {
  const total = associations.reduce((s, a) => s + a.operating + a.reserve + a.reciprocal, 0);
  const monthly = associations.reduce((s, a) => s + a.monthlyAssessment, 0);
  const pts: CashPoint[] = [];
  let level = total * 0.94;
  for (let d = -89; d <= 0; d++) {
    const dom = new Date(Date.now() + d * DAY).getDate();
    const inflow = Math.round(monthly * (dom <= 5 ? rng.range(0.11, 0.16) : dom <= 15 ? rng.range(0.018, 0.03) : rng.range(0.006, 0.014)));
    const outflow = Math.round(monthly * (dom === 15 || dom === 28 ? rng.range(0.22, 0.3) : rng.range(0.012, 0.026)));
    level += inflow - outflow;
    pts.push({ day: d, total: Math.round(level), inflow, outflow });
  }
  // Anchor the series to the true live balance.
  const shift = total - pts[pts.length - 1].total;
  for (const p of pts) p.total += shift;
  // 60-day forecast with widening confidence band.
  let f = total;
  for (let d = 1; d <= 60; d++) {
    const dom = new Date(Date.now() + d * DAY).getDate();
    const inflow = Math.round(monthly * (dom <= 5 ? 0.135 : dom <= 15 ? 0.024 : 0.01));
    const outflow = Math.round(monthly * (dom === 15 || dom === 28 ? 0.26 : 0.019));
    f += inflow - outflow;
    const band = Math.round(total * 0.0016 * Math.sqrt(d) * 2.4);
    pts.push({ day: d, total: f, inflow, outflow, lo: f - band, hi: f + band });
  }
  return pts;
}

/* ── Audit vault ── */

function entryPayload(e: Omit<AuditEntry, "hash">) {
  return `${e.prevHash}|${e.seq}|${e.ts}|${e.actor}|${e.action}|${e.subject}|${e.amount}`;
}

export function appendAudit(w: World, actor: string, action: string, subject: string, amount: Cents, ts = w.now) {
  const prev = w.audit[w.audit.length - 1];
  const base = { seq: (prev?.seq ?? 0) + 1, ts, actor, action, subject, amount, prevHash: prev?.hash ?? GENESIS };
  const entry: AuditEntry = { ...base, hash: sha256(entryPayload(base)) };
  w.audit.push(entry);
  if (w.audit.length > 400) w.audit.splice(0, w.audit.length - 400);
  return entry;
}

export interface ChainVerdict {
  valid: boolean;
  checked: number;
  brokenAt: number | null;
  head: string;
  ms: number;
}

export function verifyChain(w: World): ChainVerdict {
  const t0 = performance.now();
  let brokenAt: number | null = null;
  for (let i = 0; i < w.audit.length; i++) {
    const e = w.audit[i];
    const expectedPrev = i === 0 ? e.prevHash : w.audit[i - 1].hash;
    if (e.prevHash !== expectedPrev || sha256(entryPayload(e)) !== e.hash) {
      brokenAt = e.seq;
      break;
    }
  }
  return {
    valid: brokenAt === null,
    checked: w.audit.length,
    brokenAt,
    head: w.audit[w.audit.length - 1]?.hash ?? GENESIS,
    ms: performance.now() - t0,
  };
}

/* ── Helpers ── */

let uid = 0;
const nextId = (p: string) => `${p}-${(Date.now() % 1e6).toString(36).toUpperCase()}${(++uid).toString(36).toUpperCase()}`;

function evt(ts: number, tone: EventTone, title: string, detail: string, amount?: Cents): FeedEvent {
  return { id: nextId("E"), ts, tone, title, detail, amount };
}

function pushFeed(w: World, e: FeedEvent) {
  w.feed.unshift(e);
  if (w.feed.length > 80) w.feed.length = 80;
}

export const bankTotal = (a: Association) => a.operating + a.reserve + a.reciprocal;

/** The invariant. Zero means every cent is explained. */
export const variance = (a: Association) => bankTotal(a) - a.ledger - a.pending - a.held;

export const uninsured = (a: Association) => Math.max(0, a.operating + a.reserve - FDIC_LIMIT);

const assocById = (w: World, id: string) => w.associations.find((a) => a.id === id)!;
export const bankById = (w: World, id: string) => w.banks.find((b) => b.id === id)!;

function creditBank(a: Association, amt: Cents) {
  a.operating += amt;
}

function spawnException(w: World, rng: Rng, a: Association, dollars: number, ts: number, payment?: Payment): ReconException {
  const kind = rng.weighted(
    Object.entries(EXCEPTION_PROFILES).map(([k, v]) => [k as keyof typeof EXCEPTION_PROFILES, v.weight] as const),
  );
  const prof = EXCEPTION_PROFILES[kind];
  const unit = payment?.unit ?? `Unit ${rng.int(101, 2400)}`;
  let amount = payment?.amount ?? toCents(dollars);

  if (kind === "NSF return") {
    // Funds posted to the owner ledger, then the bank claws them back.
    if (payment) {
      a.pending -= amount;
      a.ledger += amount;
    }
    a.operating -= amount;
    a.held -= amount;
    amount = -amount;
  } else if (payment) {
    // Captured funds move from "pending posting" into "held in exception".
    a.pending -= amount;
    a.held += amount;
  } else {
    creditBank(a, amount);
    a.held += amount;
  }

  const ex: ReconException = {
    id: nextId("EX"),
    ts,
    kind,
    severity: Math.abs(amount) > toCents(5000) && prof.severity !== "high" ? "high" : prof.severity,
    assocId: a.id,
    bankId: a.bankId,
    amount,
    paymentId: payment?.id,
    detail: prof.detail(unit),
    suggestion: prof.suggestion,
    aiConfidence: Math.round(rng.range(71, 99)),
    status: "open",
  };
  w.exceptions.unshift(ex);
  w.counters.exceptionsCaughtYtd += 1;
  appendAudit(w, "Aegis invariant watch", "EXCEPTION_RAISED", `${ex.id} ${kind} · ${a.name}`, ex.amount, ts);
  return ex;
}

function spawnRisk(w: World, rng: Rng, ts = w.now): RiskItem {
  const a = rng.pick(w.associations);
  const kind = rng.weighted([["Vendor bank change", 4], ["Positive pay", 4], ["Dual approval", 3], ["Velocity anomaly", 2]] as const);
  const vendors = ["Evergreen Landscaping", "BlueWave Pool Services", "Summit Roofing Co.", "Apex Elevator", "ClearView Window Care", "Guardian Security Patrol", "Prime Paving & Seal"];
  const vendor = rng.pick(vendors);
  const amount = toCents(rng.range(kind === "Dual approval" ? 25_000 : 1_200, kind === "Dual approval" ? 180_000 : 48_000));
  const table = {
    "Vendor bank change": {
      title: `${vendor} requested new remittance account`,
      signals: ["Request via email, not vendor portal", "New account opened < 30 days", "Domain registered 9 days ago", "Precedes $ invoice due"],
      score: rng.int(72, 97),
    },
    "Positive pay": {
      title: `Check #${rng.int(10200, 19900)} presented — not in issued-item file`,
      signals: ["Payee name mismatch", "Amount altered vs. register", "Presented at out-of-region branch"],
      score: rng.int(64, 94),
    },
    "Dual approval": {
      title: `Reserve disbursement to ${vendor} awaiting 2nd approver`,
      signals: ["Board-approved capital project", "Within reserve study budget", "Vendor W-9 & COI on file"],
      score: rng.int(8, 31),
    },
    "Velocity anomaly": {
      title: `Card refunds spiked 6.4× baseline`,
      signals: ["11 refunds in 9 minutes", "Same operator session", "Off-hours activity"],
      score: rng.int(58, 88),
    },
  }[kind];
  const r: RiskItem = { id: nextId("RK"), ts, kind, assocId: a.id, bankId: a.bankId, amount, status: "pending", ...table };
  w.risks.unshift(r);
  if (w.risks.length > 40) w.risks.length = 40;
  return r;
}

/* ── Actions (all money-moving paths preserve the invariant) ── */

export function resolveException(w: World, id: string, actor: string, auto = false, ts = w.now) {
  const ex = w.exceptions.find((e) => e.id === id);
  if (!ex || ex.status !== "open") return null;
  const a = assocById(w, ex.assocId);

  let resolution: string;
  switch (ex.kind) {
    case "Duplicate payment":
      a.operating -= ex.amount; // refund leaves the bank
      a.held -= ex.amount;
      resolution = "Duplicate refunded to originator";
      break;
    case "NSF return":
      a.ledger += ex.amount; // ex.amount is negative: reverse the posting
      a.held -= ex.amount;
      resolution = "Posting reversed · NSF fee assessed to owner ledger";
      break;
    case "Missing deposit":
    case "Unbooked bank fee":
      a.ledger += ex.amount;
      a.held -= ex.amount;
      resolution = "Adjusting journal entry booked to GL";
      break;
    default:
      a.ledger += ex.amount;
      a.held -= ex.amount;
      resolution = ex.kind === "Unidentified payer" ? "Applied to matched owner ledger" : "Applied as partial payment · owner notified";
  }

  ex.status = "resolved";
  ex.resolution = resolution;
  ex.resolvedTs = ts;
  ex.resolvedBy = actor;
  w.counters.leakagePreventedYtd += Math.abs(ex.amount);
  appendAudit(w, actor, "EXCEPTION_RESOLVED", `${ex.id} · ${resolution}`, ex.amount, ts);
  if (!auto || w.tick > 0) {
    pushFeed(w, evt(ts, auto ? "ai" : "good", auto ? "Auto-resolved by Aegis AI" : "Exception resolved", `${ex.kind} · ${a.name}`, ex.amount));
  }
  return ex;
}

export function autoResolveHighConfidence(w: World, threshold = 90) {
  const targets = w.exceptions.filter((e) => e.status === "open" && e.aiConfidence >= threshold);
  for (const e of targets) resolveException(w, e.id, "Aegis AI (policy ≥" + threshold + "%)", true);
  return targets.length;
}

/** Deep reconciliation: turns any unexplained variance into an explained, actionable exception. */
export function deepReconcile(w: World, actor: string) {
  const found: ReconException[] = [];
  for (const a of w.associations) {
    const v = variance(a);
    a.lastReconTs = w.now;
    if (v === 0) continue;
    const kind: ExceptionKind = v > 0 ? "Missing deposit" : "Unbooked bank fee";
    a.held += v;
    const ex: ReconException = {
      id: nextId("EX"),
      ts: w.now,
      kind,
      severity: Math.abs(v) > toCents(5000) ? "critical" : "medium",
      assocId: a.id,
      bankId: a.bankId,
      amount: v,
      detail:
        v > 0
          ? `BAI2 credit on bank statement with no matching GL receipt · traced to wire ref ${Math.floor(Math.abs(v) % 99991)}`
          : `Bank analysis fee debited on statement but never booked to GL`,
      suggestion: "Book adjusting journal entry",
      aiConfidence: 99,
      status: "open",
    };
    w.exceptions.unshift(ex);
    found.push(ex);
    appendAudit(w, actor, "VARIANCE_EXPLAINED", `${a.name} · ${kind}`, v);
  }
  appendAudit(w, actor, "DEEP_RECON", `3-way match across ${w.associations.length} associations`, 0);
  pushFeed(
    w,
    evt(w.now, found.length ? "warn" : "good", "Deep reconciliation complete", found.length ? `${found.length} unexplained variance(s) traced to source` : "Every cent explained across the portfolio"),
  );
  return found;
}

export function decideRisk(w: World, id: string, decision: "approved" | "blocked", actor: string) {
  const r = w.risks.find((x) => x.id === id);
  if (!r || r.status !== "pending") return null;
  r.status = decision;
  r.decidedBy = actor;
  if (decision === "blocked") w.counters.leakagePreventedYtd += r.amount;
  appendAudit(w, actor, decision === "blocked" ? "RISK_BLOCKED" : "RISK_APPROVED", `${r.kind} · ${r.title}`, r.amount);
  pushFeed(w, evt(w.now, decision === "blocked" ? "good" : "info", decision === "blocked" ? "Fraud attempt blocked" : "Approved after review", r.title, r.amount));
  return r;
}

/** Move uninsured operating/reserve funds into a reciprocal-deposit network. Bank total unchanged → invariant intact. */
export function sweepToReciprocal(w: World, assocId: string, actor: string) {
  const a = assocById(w, assocId);
  const excess = uninsured(a);
  if (excess <= 0) return 0;
  const fromReserve = Math.min(a.reserve, excess);
  a.reserve -= fromReserve;
  a.operating -= excess - fromReserve;
  a.reciprocal += excess;
  appendAudit(w, actor, "RECIPROCAL_SWEEP", `${a.name} → reciprocal network`, excess);
  pushFeed(w, evt(w.now, "good", "Funds fully insured", `${a.name} swept to reciprocal network`, excess));
  return excess;
}

export function sweepAll(w: World, actor: string) {
  let total = 0;
  for (const a of w.associations) total += sweepToReciprocal(w, a.id, actor);
  return total;
}

export function forceResync(w: World, bankId: string, actor: string) {
  const b = bankById(w, bankId);
  b.status = "operational";
  b.failover = false;
  b.degradedUntilTick = 0;
  b.latencyMs = b.baseLatencyMs;
  b.lastSyncTs = w.now;
  appendAudit(w, actor, "BANK_RESYNC", `${b.name} · statement & lockbox files re-pulled`, 0);
  pushFeed(w, evt(w.now, "good", `${b.short} resynchronised`, "Intraday balances and lockbox images refreshed"));
}

export function simulateOutage(w: World, bankId: string) {
  const b = bankById(w, bankId);
  b.status = "degraded";
  b.failover = true;
  b.degradedUntilTick = w.tick + 14;
  pushFeed(w, evt(w.now, "warn", `${b.short} API degraded`, "Circuit breaker open · failing over to BAI2 intraday file — no payments dropped"));
  appendAudit(w, "Aegis rail guard", "FAILOVER", `${b.name} → BAI2 intraday file`, 0);
}

/** Demo: silently edit a historical audit entry without re-hashing it. */
export function tamperAudit(w: World) {
  const idx = Math.max(1, Math.floor(w.audit.length * 0.55));
  const e = w.audit[idx];
  e.amount = e.amount + 1_000_00;
  e.subject = e.subject + " ";
  w.tamperedSeq = e.seq;
  return e.seq;
}

export function restoreAudit(w: World) {
  if (w.tamperedSeq == null) return;
  const e = w.audit.find((x) => x.seq === w.tamperedSeq);
  if (e) {
    e.amount -= 1_000_00;
    e.subject = e.subject.replace(/ $/, "");
  }
  w.tamperedSeq = null;
  pushFeed(w, evt(w.now, "good", "Vault restored from replica", "Chain re-verified · head hash matches"));
}

/* ── The live tick ── */

const STAGE_MS = { received: 1300, captured: 1600, matched: 1200 } as const;

export function step(w: World, rng: Rng, now = Date.now()) {
  w.tick += 1;
  w.now = now;

  // 1 · Bank partner health & latency.
  for (const b of w.banks) {
    if (b.degradedUntilTick && w.tick >= b.degradedUntilTick) {
      b.status = "operational";
      b.failover = false;
      b.degradedUntilTick = 0;
      pushFeed(w, evt(now, "good", `${b.short} recovered`, "Circuit closed · API primary restored, zero items lost"));
      appendAudit(w, "Aegis rail guard", "RECOVERED", b.name, 0);
    }
    const target = b.status === "degraded" ? b.baseLatencyMs * 4.2 : b.baseLatencyMs;
    b.latencyMs = Math.max(8, Math.round(b.latencyMs * 0.6 + rng.normal(target, target * 0.1) * 0.4));
    b.latencyHistory.push(b.latencyMs);
    if (b.latencyHistory.length > 48) b.latencyHistory.shift();
    if (b.status === "operational" && rng.chance(0.25)) b.lastSyncTs = now;
  }
  if (w.tick % 45 === 20 && !w.banks.some((b) => b.status !== "operational")) {
    simulateOutage(w, rng.pick(w.banks.filter((b) => b.integration !== "BAI2 · SFTP")).id);
  }

  // 2 · New inbound payments.
  const arrivals = rng.weighted([[1, 3], [2, 4], [3, 2], [4, 1]] as const);
  for (let i = 0; i < arrivals; i++) {
    const a = rng.pick(w.associations);
    const channel = rng.weighted(CHANNELS);
    const due = a.monthlyAssessment / a.units;
    const amount = Math.round(due * rng.weighted([[1, 78], [2, 8], [0.5, 6], [3, 4], [rng.range(0.2, 1.4), 4]] as const));
    w.payments.unshift({
      id: nextId("PY"),
      ts: now,
      stageTs: now,
      assocId: a.id,
      bankId: a.bankId,
      unit: `Unit ${rng.int(101, 100 + a.units)}`,
      channel,
      amount,
      stage: "received",
      confidence: Math.round(rng.range(84, 99.9) * 10) / 10,
    });
  }
  w.throughput.push(arrivals);
  if (w.throughput.length > 40) w.throughput.shift();

  // 3 · Advance the pipeline.
  let matched = 0;
  let total = 0;
  for (const p of w.payments) {
    if (p.stage === "posted" || p.stage === "exception") continue;
    const bank = bankById(w, p.bankId);
    const slow = bank.status === "degraded" ? 2.2 : 1;
    const age = now - p.stageTs;
    const a = assocById(w, p.assocId);
    if (p.stage === "received" && age > STAGE_MS.received * slow) {
      p.stage = "captured";
      p.stageTs = now;
      creditBank(a, p.amount);
      a.pending += p.amount;
    } else if (p.stage === "captured" && age > STAGE_MS.captured * slow) {
      total++;
      const exceptionOdds = 1 - bank.autoMatchPct / 100 + (bank.status === "degraded" ? 0.02 : 0);
      if (rng.chance(exceptionOdds)) {
        const ex = spawnException(w, rng, a, 0, now, p);
        p.stage = "exception";
        p.exceptionId = ex.id;
        pushFeed(w, evt(now, ex.severity === "high" ? "bad" : "warn", `${ex.kind} caught`, `${a.name} · ${p.channel}`, ex.amount));
      } else {
        p.stage = "matched";
        p.autoMatched = true;
        p.stageTs = now;
        matched++;
      }
    } else if (p.stage === "matched" && age > STAGE_MS.matched) {
      p.stage = "posted";
      p.stageTs = now;
      a.pending -= p.amount;
      a.ledger += p.amount;
      a.collectedMtd += p.amount;
      w.counters.processedToday += 1;
      w.counters.autoMatchedToday += 1;
      w.counters.collectedToday += p.amount;
      w.counters.avgPostSeconds = Math.round((w.counters.avgPostSeconds * 0.97 + ((now - p.ts) / 1000) * 0.03) * 10) / 10;
      if (rng.chance(0.18)) {
        pushFeed(w, evt(now, "info", "Payment posted", `${a.name} · ${p.unit} · ${p.channel}`, p.amount));
      }
    }
  }
  if (total > 0) {
    const rate = (matched / total) * 100;
    const last = w.matchRateSeries[w.matchRateSeries.length - 1] ?? 96;
    w.matchRateSeries.push(last * 0.85 + rate * 0.15);
    if (w.matchRateSeries.length > 40) w.matchRateSeries.shift();
  }
  // Exceptions count in processed totals too.
  if (w.payments.length > 90) w.payments.length = 90;

  // 4 · AI co-pilot clears high-confidence exceptions after a short human-review window.
  if (w.tick % 6 === 0) {
    const cand = w.exceptions.find((e) => e.status === "open" && e.aiConfidence >= 96 && now - e.ts > 9000);
    if (cand) resolveException(w, cand.id, "Aegis AI (policy ≥96%)", true);
  }

  // 5 · Occasional risk signal.
  if (rng.chance(0.035)) {
    const r = spawnRisk(w, rng, now);
    pushFeed(w, evt(now, r.score >= 70 ? "bad" : "info", r.kind, r.title, r.amount));
  }

  // 6 · Cash series: today's point tracks the live total.
  const today = w.cash.find((c) => c.day === 0);
  if (today) today.total = w.associations.reduce((s, a) => s + bankTotal(a), 0);

  // 7 · Hours saved accrues with automation.
  if (matched) w.counters.hoursSavedYtd += matched * 0.05;
}

/* ── Derived portfolio metrics ── */

export function metrics(w: World) {
  let deposits = 0, operating = 0, reserve = 0, reciprocal = 0, unins = 0, unexplained = 0, held = 0, monthly = 0, collected = 0;
  let reconciled = 0, breaches = 0, atRisk = 0;
  const openByAssoc = new Map<string, number>();
  for (const e of w.exceptions) if (e.status === "open") openByAssoc.set(e.assocId, (openByAssoc.get(e.assocId) ?? 0) + 1);
  for (const a of w.associations) {
    operating += a.operating; reserve += a.reserve; reciprocal += a.reciprocal;
    deposits += bankTotal(a);
    const u = uninsured(a);
    unins += u;
    if (u > 0) atRisk++;
    const v = variance(a);
    unexplained += Math.abs(v);
    held += a.held;
    monthly += a.monthlyAssessment;
    collected += a.collectedMtd;
    if (v !== 0) breaches++;
    else if (!openByAssoc.get(a.id)) reconciled++;
  }
  const open = w.exceptions.filter((e) => e.status === "open");
  const pendingRisk = w.risks.filter((r) => r.status === "pending");
  const autoRate = (w.counters.autoMatchedToday / Math.max(1, w.counters.processedToday + open.length)) * 100;
  return {
    deposits, operating, reserve, reciprocal,
    uninsured: unins, atRisk,
    unexplained, breaches, reconciled,
    reconciledPct: (reconciled / w.associations.length) * 100,
    zeroLeak: unexplained === 0,
    openExceptions: open.length,
    openExceptionAmount: open.reduce((s, e) => s + Math.abs(e.amount), 0),
    heldNet: held,
    pendingRisk: pendingRisk.length,
    highRisk: pendingRisk.filter((r) => r.score >= 70).length,
    autoRate,
    collectionPct: (collected / Math.max(1, monthly)) * 100,
    monthly,
    insuredPct: ((deposits - unins) / Math.max(1, deposits)) * 100,
    degradedBanks: w.banks.filter((b) => b.status !== "operational").length,
  };
}
export type Metrics = ReturnType<typeof metrics>;
