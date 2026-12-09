import type {
  ChaosInjectResponse,
  DeflectResponse,
  ProbeResponse,
  RemediateResponse,
  RollbackResponse,
  SqlRunResponse,
  TelemetrySnapshot,
} from "./types";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "") || "http://localhost:8000";

function generateIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `aegis-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
    cache: "no-store",
  });
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const errBody = await res.json();
      if (errBody?.detail) detail = String(errBody.detail);
    } catch {
      // ignore non-json error bodies
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export const aegisApi = {
  baseUrl: API_BASE,

  getTelemetry(): Promise<TelemetrySnapshot> {
    return requestJson<TelemetrySnapshot>("/api/v1/telemetry");
  },

  probePartners(partnerId = "all"): Promise<ProbeResponse> {
    return requestJson<ProbeResponse>("/api/v1/partners/probe", {
      method: "POST",
      body: JSON.stringify({ partner_id: partnerId }),
    });
  },

  injectChaos(incidentId?: string): Promise<ChaosInjectResponse> {
    return requestJson<ChaosInjectResponse>("/api/v1/chaos/inject", {
      method: "POST",
      body: JSON.stringify(incidentId ? { incident_id: incidentId } : {}),
    });
  },

  remediateIncident(incidentId: string): Promise<RemediateResponse> {
    return requestJson<RemediateResponse>(
      `/api/v1/incidents/${encodeURIComponent(incidentId)}/remediate`,
      {
        method: "POST",
        headers: {
          "Idempotency-Key": generateIdempotencyKey(),
        },
      }
    );
  },

  executeIncidentSql(incidentId: string): Promise<SqlRunResponse> {
    return requestJson<SqlRunResponse>(
      `/api/v1/incidents/${encodeURIComponent(incidentId)}/execute-sql`,
      {
        method: "POST",
      }
    );
  },

  rollbackMetaAi(agentId: string): Promise<RollbackResponse> {
    return requestJson<RollbackResponse>(
      `/api/v1/meta-ai/rollback/${encodeURIComponent(agentId)}`,
      {
        method: "POST",
        headers: {
          "Idempotency-Key": generateIdempotencyKey(),
        },
      }
    );
  },

  deflectScenario(scenario: "settlement" | "webhook" | "access"): Promise<DeflectResponse> {
    return requestJson<DeflectResponse>("/api/v1/deflect", {
      method: "POST",
      body: JSON.stringify({ scenario }),
    });
  },
};
