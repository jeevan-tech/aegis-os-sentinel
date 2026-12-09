"use client";

import { useEffect } from "react";
import { aegisApi } from "./api";
import { useAegisStore } from "@/store/useAegisStore";

const SSE_EVENTS = [
  "CONNECTED",
  "HEARTBEAT",
  "FAULT_INJECTED",
  "INCIDENT_REMEDIATED",
  "PROBE_COMPLETED",
  "ROLLBACK_EXECUTED",
] as const;

export function useTelemetryStream() {
  const fetchTelemetry = useAegisStore((s) => s.fetchTelemetry);
  const setSseStatus = useAegisStore((s) => s.setSseStatus);
  const setLastEvent = useAegisStore((s) => s.setLastEvent);

  useEffect(() => {
    let source: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let disposed = false;

    void fetchTelemetry();

    const connect = () => {
      if (disposed) return;
      setSseStatus("connecting");
      source = new EventSource(`${aegisApi.baseUrl}/api/v1/telemetry/stream`);

      source.onopen = () => {
        if (!disposed) setSseStatus("connected");
      };

      for (const evtName of SSE_EVENTS) {
        source.addEventListener(evtName, (evt) => {
          if (disposed) return;
          setSseStatus("connected");
          try {
            const parsed = JSON.parse((evt as MessageEvent).data);
            setLastEvent({
              type: parsed.type || evtName,
              timestamp: parsed.timestamp || new Date().toISOString(),
            });
          } catch {
            setLastEvent({ type: evtName, timestamp: new Date().toISOString() });
          }

          if (
            evtName === "FAULT_INJECTED" ||
            evtName === "INCIDENT_REMEDIATED" ||
            evtName === "PROBE_COMPLETED" ||
            evtName === "ROLLBACK_EXECUTED"
          ) {
            void fetchTelemetry();
          }
        });
      }

      source.onerror = () => {
        if (disposed) return;
        setSseStatus("reconnecting");
        source?.close();
        if (!reconnectTimer) {
          reconnectTimer = setTimeout(() => {
            reconnectTimer = null;
            connect();
          }, 2500);
        }
      };
    };

    connect();

    return () => {
      disposed = true;
      source?.close();
      if (reconnectTimer) clearTimeout(reconnectTimer);
    };
  }, [fetchTelemetry, setSseStatus, setLastEvent]);
}
