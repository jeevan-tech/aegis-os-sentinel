export type TabId = "architecture" | "mesh" | "debugger" | "fmea" | "meta-ai";

export interface Partner {
  id: string;
  name: string;
  category: "banking" | "software";
  protocol: string;
  latency_ms: number;
  uptime_pct: number;
  annual_volume: string;
  status: "healthy" | "degraded" | "down";
  circuit_state: "CLOSED" | "HALF-OPEN" | "OPEN";
  active_alert: string | null;
  updated_at: string;
}

export interface Incident {
  id: string;
  severity: "CRITICAL" | "HIGH" | "MEDIUM";
  title: string;
  layer_path: string;
  partner_id: string | null;
  affected_tenants: number;
  financial_exposure: string;
  status: "OPEN" | "RESOLVED";
  root_cause: string;
  diagnostic_sql: string;
  sql_result_json: Record<string, unknown>[];
  remediation_plan: string;
  resolved_at: string | null;
  created_at: string;
}

export interface MetaAiAgent {
  ai_action_id: string;
  agent_id: string;
  agent_name: string;
  tenant_name: string;
  proposed_payload: Record<string, unknown>;
  invariant_check_sql: string;
  confidence_score: number;
  verdict: "APPROVED" | "QUARANTINED" | "ROLLED_BACK";
  prev_state_hash: string;
  entry_hash: string;
  rollback_executed_at: string | null;
  created_at: string;
}

export interface ArchitectureLayer {
  id: "L1" | "L2" | "L3" | "L4";
  tier: string;
  name: string;
  subtitle: string;
  status: "healthy" | "degraded" | "critical";
  color_hex: string;
  components: string[];
  invariants: string[];
  metrics: Record<string, string>;
}

export interface KpiSummary {
  protected_annual_flow: string;
  ledger_drift_usd: number;
  autonomous_mttr_sec: number;
  hallucination_leakage_pct: number;
  open_incidents_count: number;
  degraded_partners_count: number;
  quarantined_agents_count: number;
  hash_chain_valid: boolean;
  audit_entries_count: number;
}

export interface TelemetrySnapshot {
  kpis: KpiSummary;
  layers: ArchitectureLayer[];
  partners: Partner[];
  incidents: Incident[];
  meta_ai_agents: MetaAiAgent[];
}

export interface ProbeResponse {
  probed_count: number;
  results: {
    partner_id: string;
    name: string;
    latency_ms: number;
    mtls_verified: boolean;
    checksum_ok: boolean;
    status: string;
    circuit_state: string;
  }[];
  executed_at: string;
}

export interface ChaosInjectResponse {
  incident_id: string;
  severity: string;
  title: string;
  partner_id: string;
  circuit_state: string;
}

export interface RemediateResponse {
  incident_id: string;
  status: string;
  partner_id: string | null;
  audit_entry_hash: string;
  idempotent_replay: boolean;
  message: string;
}

export interface RollbackResponse {
  agent_id: string;
  verdict: string;
  rollback_latency_ms: number;
  audit_entry_hash: string;
  prev_state_hash: string;
  resolved_incident_id: string | null;
  idempotent_replay: boolean;
  message: string;
}

export interface DeflectResponse {
  scenario: "settlement" | "webhook" | "access";
  deflected: boolean;
  hallucination_risk: number;
  latency_ms: number;
  trace_steps: {
    step: number;
    engine: string;
    action: string;
    sql?: string;
    rows_matched?: number;
    result?: Record<string, unknown>;
    verdict?: string;
    verified: boolean;
  }[];
  customer_resolution: string;
}

export interface SqlRunResponse {
  incident_id: string;
  sql: string;
  rows: Record<string, unknown>[];
  row_count: number;
  execution_ms: number;
}
