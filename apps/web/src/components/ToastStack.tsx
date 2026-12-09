"use client";

import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import { useAegisStore } from "@/store/useAegisStore";

export default function ToastStack() {
  const toasts = useAegisStore((s) => s.toasts);
  const dismissToast = useAegisStore((s) => s.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2.5 px-4 sm:px-0"
    >
      {toasts.map((t) => {
        const toneStyles = {
          info: "border-sky-400/45 bg-slate-900/90 text-sky-100",
          success: "border-emerald-400/45 bg-slate-900/90 text-emerald-100",
          warning: "border-amber-400/50 bg-slate-900/90 text-amber-100",
          error: "border-rose-500/55 bg-slate-950/95 text-rose-100",
        }[t.tone];

        const Icon =
          t.tone === "success"
            ? CheckCircle2
            : t.tone === "warning"
              ? AlertTriangle
              : t.tone === "error"
                ? XCircle
                : Info;

        const iconColor =
          t.tone === "success"
            ? "text-emerald-400"
            : t.tone === "warning"
              ? "text-amber-400"
              : t.tone === "error"
                ? "text-rose-400"
                : "text-sky-400";

        return (
          <div
            key={t.id}
            className={`flex items-start gap-3 rounded-xl border p-3.5 shadow-2xl backdrop-blur-xl transition-all ${toneStyles}`}
          >
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconColor}`} />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold leading-snug">{t.title}</p>
              {t.detail && (
                <p className="mt-1 font-mono text-[11px] leading-relaxed text-slate-300">
                  {t.detail}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              className="rounded-md p-0.5 text-slate-400 hover:bg-white/10 hover:text-white"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
