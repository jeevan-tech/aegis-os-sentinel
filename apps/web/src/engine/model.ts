import type { Cents } from "./core";

export type Health = "operational" | "degraded" | "outage";
export type Channel = "ACH" | "Card" | "Lockbox check" | "eCheck" | "Bill pay";
export type PayStage = "received" | "captured" | "matched" | "posted" | "exception";

export type ExceptionKind =
  | "Unidentified payer"
  | "Amount mismatch"
  | "Duplicate payment"
  | "NSF return"
  | "Missing deposit"
  | "Unbooked bank fee";

export type Severity = "critical" | "high" | "medium" | "low";

export interface BankPartner {
  id: string;
  name: string;
  short: string;
  color: string;
  integration: "Real-time API" | "API + BAI2" | "BAI2 · SFTP" | "Lockbox image + BAI2";
  services: string[];
  status: Health;
  latencyMs: number;
  baseLatencyMs: number;
  latencyHistory: number[];
  uptimePct: number;
  fileSlaPct: number;
  autoMatchPct: number;
  lastSyncTs: number;
  degradedUntilTick: number;
  failover: boolean;
  region: string;
}

export interface Association {
  id: string;
  name: string;
  city: string;
  state: string;
  units: number;
  bankId: string;
  operating: Cents;
  reserve: Cents;
  /** Balances placed through a reciprocal-deposit network: fully insured. */
  reciprocal: Cents;
  /** General-ledger cash per the accounting system. */
  ledger: Cents;
  /** Captured by bank, waiting to post to ledger. */
  pending: Cents;
  /** Net amount held in open exceptions (explained reconciling items). */
  held: Cents;
  monthlyAssessment: Cents;
  delinquencyPct: number;
  collectedMtd: Cents;
  reconHistory: number[]; // 12 months of match-rate %
  lastReconTs: number;
}

export interface Payment {
  id: string;
  ts: number;
  stageTs: number;
  assocId: string;
  bankId: string;
  unit: string;
  channel: Channel;
  amount: Cents;
  stage: PayStage;
  exceptionId?: string;
  autoMatched?: boolean;
  confidence: number;
}

export interface ReconException {
  id: string;
  ts: number;
  kind: ExceptionKind;
  severity: Severity;
  assocId: string;
  bankId: string;
  amount: Cents; // signed: positive = bank holds more than ledger
  paymentId?: string;
  detail: string;
  suggestion: string;
  aiConfidence: number;
  status: "open" | "resolved";
  resolution?: string;
  resolvedTs?: number;
  resolvedBy?: string;
}

export type RiskKind = "Vendor bank change" | "Positive pay" | "Dual approval" | "Velocity anomaly";

export interface RiskItem {
  id: string;
  ts: number;
  kind: RiskKind;
  assocId: string;
  bankId: string;
  amount: Cents;
  score: number; // 0..100
  title: string;
  signals: string[];
  status: "pending" | "approved" | "blocked";
  decidedBy?: string;
}

export type EventTone = "info" | "good" | "warn" | "bad" | "ai";

export interface FeedEvent {
  id: string;
  ts: number;
  tone: EventTone;
  title: string;
  detail: string;
  amount?: Cents;
}

export interface AuditEntry {
  seq: number;
  ts: number;
  actor: string;
  action: string;
  subject: string;
  amount: Cents;
  prevHash: string;
  hash: string;
}

export interface CashPoint {
  day: number; // offset from today (negative = past)
  total: Cents;
  inflow: Cents;
  outflow: Cents;
  lo?: Cents;
  hi?: Cents;
}

export interface Toast {
  id: string;
  tone: EventTone;
  title: string;
  detail?: string;
}

export interface Counters {
  processedToday: number;
  autoMatchedToday: number;
  collectedToday: Cents;
  leakagePreventedYtd: Cents;
  exceptionsCaughtYtd: number;
  avgPostSeconds: number;
  hoursSavedYtd: number;
}

export interface World {
  tick: number;
  now: number;
  operator: string;
  portfolio: string;
  banks: BankPartner[];
  associations: Association[];
  payments: Payment[];
  exceptions: ReconException[];
  risks: RiskItem[];
  feed: FeedEvent[];
  audit: AuditEntry[];
  cash: CashPoint[];
  counters: Counters;
  throughput: number[]; // payments per tick, rolling
  matchRateSeries: number[];
  /** Set when the audit vault has been tampered with in demo mode. */
  tamperedSeq: number | null;
}

export const FDIC_LIMIT: Cents = 250_000_00;
