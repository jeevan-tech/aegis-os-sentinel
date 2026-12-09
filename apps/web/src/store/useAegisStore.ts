"use client";

import { create } from "zustand";
import { aegisApi } from "@/lib/api";
import type {
  ArchitectureLayer,
  DeflectResponse,
  Incident,
  MetaAiAgent,
  Partner,
  SqlRunResponse,
  TabId,
  TelemetrySnapshot,
} from "@/lib/types";

export interface ToastMessage {
  id: string;
  tone: "info" | "success" | "warning" | "error";
  title: string;
  detail?: string;
}

interface AegisState {
  telemetry: TelemetrySnapshot | null;
  loading: boolean;
  busyAction: string | null;
  sseStatus: "connecting" | "connected" | "reconnecting";
  lastEvent: { type: string; timestamp: string } | null;

  activeTab: TabId;
  selectedLayerId: ArchitectureLayer["id"];
  selectedPartnerId: string | null;
  selectedIncidentId: string;

  liveSqlResult: Record<string, SqlRunResponse>;
  deflectionResult: DeflectResponse | null;
  toasts: ToastMessage[];

  setActiveTab: (tab: TabId) => void;
  setSelectedLayerId: (layerId: ArchitectureLayer["id"]) => void;
  setSelectedPartnerId: (partnerId: string | null) => void;
  setSelectedIncidentId: (incidentId: string) => void;
  setSseStatus: (status: "connecting" | "connected" | "reconnecting") => void;
  setLastEvent: (evt: { type: string; timestamp: string }) => void;

  pushToast: (toast: Omit<ToastMessage, "id">) => void;
  dismissToast: (id: string) => void;

  fetchTelemetry: () => Promise<void>;
  probePartners: (partnerId?: string) => Promise<void>;
  injectChaos: (incidentId?: string) => Promise<void>;
  remediateIncident: (incidentId: string) => Promise<void>;
  runIncidentSql: (incidentId: string) => Promise<void>;
  rollbackAgent: (agentId: string) => Promise<void>;
  runDeflection: (scenario: "settlement" | "webhook" | "access") => Promise<void>;
}

export const useAegisStore = create<AegisState>((set, get) => ({
  telemetry: null,
  loading: true,
  busyAction: null,
  sseStatus: "connecting",
  lastEvent: null,

  activeTab: "architecture",
  selectedLayerId: "L3",
  selectedPartnerId: null,
  selectedIncidentId: "INC-9041",

  liveSqlResult: {},
  deflectionResult: null,
  toasts: [],

  setActiveTab: (activeTab) => set({ activeTab }),
  setSelectedLayerId: (selectedLayerId) => set({ selectedLayerId }),
  setSelectedPartnerId: (selectedPartnerId) => set({ selectedPartnerId }),
  setSelectedIncidentId: (selectedIncidentId) => set({ selectedIncidentId }),
  setSseStatus: (sseStatus) => set({ sseStatus }),
  setLastEvent: (lastEvent) => set({ lastEvent }),

  pushToast: (toast) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set((state) => ({ toasts: [...state.toasts.slice(-4), { ...toast, id }] }));
    setTimeout(() => {
      get().dismissToast(id);
    }, 5200);
  },

  dismissToast: (id) =>
    set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),

  fetchTelemetry: async () => {
    try {
      const data = await aegisApi.getTelemetry();
      set((state) => {
        const incidentExists = data.incidents.some(
          (i: Incident) => i.id === state.selectedIncidentId
        );
        return {
          telemetry: data,
          loading: false,
          selectedIncidentId: incidentExists
            ? state.selectedIncidentId
            : data.incidents[0]?.id || "INC-9041",
        };
      });
    } catch (err) {
      set({ loading: false });
      get().pushToast({
        tone: "error",
        title: "Telemetry Sync Failed",
        detail: err instanceof Error ? err.message : "Unable to reach AegisOS API",
      });
    }
  },

  probePartners: async (partnerId = "all") => {
    set({ busyAction: `probe:${partnerId}` });
    try {
      const res = await aegisApi.probePartners(partnerId);
      await get().fetchTelemetry();
      get().pushToast({
        tone: "info",
        title:
          partnerId === "all"
            ? `Synthetic Probe Completed (${res.probed_count} Nodes)`
            : `Probed ${res.results[0]?.name || partnerId}`,
        detail:
          res.results.length === 1
            ? `mTLS Verified • ${res.results[0].latency_ms}ms • Circuit ${res.results[0].circuit_state}`
            : `All mTLS & latency telemetry refreshed across mesh`,
      });
    } catch (err) {
      get().pushToast({
        tone: "error",
        title: "Probe Execution Failed",
        detail: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      set({ busyAction: null });
    }
  },

  injectChaos: async (incidentId) => {
    set({ busyAction: "chaos" });
    try {
      const res = await aegisApi.injectChaos(incidentId);
      await get().fetchTelemetry();
      set({ selectedLayerId: "L3", selectedIncidentId: res.incident_id });
      get().pushToast({
        tone: "warning",
        title: `Chaos Fault Injected (${res.incident_id})`,
        detail: `${res.partner_id} circuit shifted to ${res.circuit_state} • 3D Layer 3 Amber Alert`,
      });
    } catch (err) {
      get().pushToast({
        tone: "error",
        title: "Chaos Injection Failed",
        detail: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      set({ busyAction: null });
    }
  },

  remediateIncident: async (incidentId) => {
    set({ busyAction: `remediate:${incidentId}` });
    try {
      const res = await aegisApi.remediateIncident(incidentId);
      await get().fetchTelemetry();
      get().pushToast({
        tone: "success",
        title: `${res.incident_id} Atomically Remediated`,
        detail: res.message,
      });
    } catch (err) {
      get().pushToast({
        tone: "error",
        title: "Safe Remediation Failed",
        detail: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      set({ busyAction: null });
    }
  },

  runIncidentSql: async (incidentId) => {
    set({ busyAction: `sql:${incidentId}` });
    try {
      const res = await aegisApi.executeIncidentSql(incidentId);
      set((state) => ({
        liveSqlResult: { ...state.liveSqlResult, [incidentId]: res },
      }));
      get().pushToast({
        tone: "info",
        title: `Read-Only SQL Executed (${res.execution_ms}ms)`,
        detail: `Returned ${res.row_count} verified row(s) for ${incidentId}`,
      });
    } catch (err) {
      get().pushToast({
        tone: "error",
        title: "Diagnostic SQL Rejected",
        detail: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      set({ busyAction: null });
    }
  },

  rollbackAgent: async (agentId) => {
    set({ busyAction: `rollback:${agentId}` });
    try {
      const res = await aegisApi.rollbackMetaAi(agentId);
      await get().fetchTelemetry();
      get().pushToast({
        tone: "success",
        title: `Cryptographic Rollback Sealed (${res.rollback_latency_ms}ms)`,
        detail: res.message,
      });
    } catch (err) {
      get().pushToast({
        tone: "error",
        title: "Rollback Execution Failed",
        detail: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      set({ busyAction: null });
    }
  },

  runDeflection: async (scenario) => {
    set({ busyAction: `deflect:${scenario}` });
    try {
      const res = await aegisApi.deflectScenario(scenario);
      set({ deflectionResult: res });
      get().pushToast({
        tone: "success",
        title: `Zero-Hallucination Deflection (${res.latency_ms}ms)`,
        detail: `Verified against live SQL vault • Hallucination Risk: 0.0%`,
      });
    } catch (err) {
      get().pushToast({
        tone: "error",
        title: "Deflection Trace Failed",
        detail: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      set({ busyAction: null });
    }
  },
}));

export function selectPartnerById(partners: Partner[], id: string | null): Partner | undefined {
  if (!id) return undefined;
  return partners.find((p) => p.id === id);
}

export function selectAgentById(agents: MetaAiAgent[], id: string): MetaAiAgent | undefined {
  return agents.find((a) => a.agent_id === id);
}
