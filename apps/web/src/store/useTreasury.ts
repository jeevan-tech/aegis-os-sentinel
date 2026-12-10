"use client";

import { create } from "zustand";
import { createRng } from "@/engine/core";
import * as E from "@/engine/engine";
import type { EventTone, Toast, World } from "@/engine/model";

export type ViewId = "command" | "liquidity" | "payments" | "recon" | "partners" | "risk" | "vault";

interface TreasuryState {
  world: World | null;
  version: number;
  view: ViewId;
  paused: boolean;
  paletteOpen: boolean;
  focusBank: string | null;
  focusAssoc: string | null;
  toasts: Toast[];
  lastVerdict: E.ChainVerdict | null;

  boot: () => void;
  tick: () => void;
  setView: (v: ViewId) => void;
  togglePause: () => void;
  setPalette: (open: boolean) => void;
  setFocusBank: (id: string | null) => void;
  setFocusAssoc: (id: string | null) => void;
  toast: (tone: EventTone, title: string, detail?: string) => void;
  dismiss: (id: string) => void;

  resolve: (id: string) => void;
  autoResolve: () => void;
  deepReconcile: () => void;
  decideRisk: (id: string, d: "approved" | "blocked") => void;
  sweep: (assocId: string) => void;
  sweepAll: () => void;
  resync: (bankId: string) => void;
  outage: (bankId: string) => void;
  verify: () => E.ChainVerdict | null;
  tamper: () => void;
  restore: () => void;
}

const rng = createRng(0xae615);

export const useTreasury = create<TreasuryState>((set, get) => {
  /** Run a mutation against the world, then publish a new version. */
  const mutate = <T,>(fn: (w: World) => T): T | undefined => {
    const w = get().world;
    if (!w) return undefined;
    w.now = Date.now();
    const out = fn(w);
    set((s) => ({ version: s.version + 1 }));
    return out;
  };
  const actor = () => get().world?.operator ?? "operator";

  return {
    world: null,
    version: 0,
    view: "command",
    paused: false,
    paletteOpen: false,
    focusBank: null,
    focusAssoc: null,
    toasts: [],
    lastVerdict: null,

    boot: () => {
      if (get().world) return;
      const world = E.createWorld();
      // Warm the pipeline so the first frame is already alive.
      let t = Date.now() - 40 * 1400;
      for (let i = 0; i < 40; i++) E.step(world, rng, (t += 1400));
      world.tick = 1;
      set({ world, version: 1, lastVerdict: E.verifyChain(world) });
    },
    tick: () => {
      if (get().paused) return;
      mutate((w) => E.step(w, rng, Date.now()));
    },
    setView: (view) => set({ view, paletteOpen: false }),
    togglePause: () => set((s) => ({ paused: !s.paused })),
    setPalette: (paletteOpen) => set({ paletteOpen }),
    setFocusBank: (focusBank) => set({ focusBank }),
    setFocusAssoc: (focusAssoc) => set({ focusAssoc }),
    toast: (tone, title, detail) => {
      const id = Math.random().toString(36).slice(2);
      set((s) => ({ toasts: [...s.toasts.slice(-3), { id, tone, title, detail }] }));
      setTimeout(() => get().dismiss(id), 4200);
    },
    dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

    resolve: (id) => {
      const ex = mutate((w) => E.resolveException(w, id, actor()));
      if (ex) get().toast("good", "Exception resolved", ex.resolution);
    },
    autoResolve: () => {
      const n = mutate((w) => E.autoResolveHighConfidence(w, 90)) ?? 0;
      get().toast(n ? "ai" : "info", n ? `Aegis AI cleared ${n} exception${n > 1 ? "s" : ""}` : "Nothing above 90% confidence", n ? "Each decision hash-chained to the audit vault" : "Remaining items need a human decision");
    },
    deepReconcile: () => {
      const found = mutate((w) => E.deepReconcile(w, actor())) ?? [];
      get().toast(found.length ? "warn" : "good", found.length ? `${found.length} hidden variance${found.length > 1 ? "s" : ""} traced` : "Zero-leak confirmed", found.length ? "Now explained & queued for one-click correction" : "bank = ledger + in-flight + held, for every association");
    },
    decideRisk: (id, d) => {
      const r = mutate((w) => E.decideRisk(w, id, d, actor()));
      if (r) get().toast(d === "blocked" ? "good" : "info", d === "blocked" ? "Blocked & reported" : "Approved", r.title);
    },
    sweep: (assocId) => {
      const amt = mutate((w) => E.sweepToReciprocal(w, assocId, actor())) ?? 0;
      if (amt) get().toast("good", "Fully insured", "Excess placed in reciprocal deposit network");
    },
    sweepAll: () => {
      const amt = mutate((w) => E.sweepAll(w, actor())) ?? 0;
      get().toast("good", amt ? "Portfolio fully insured" : "Already fully insured", amt ? "All balances above the $250K limit swept" : undefined);
    },
    resync: (bankId) => {
      mutate((w) => E.forceResync(w, bankId, actor()));
      get().toast("good", "Bank resynchronised");
    },
    outage: (bankId) => {
      mutate((w) => E.simulateOutage(w, bankId));
      get().toast("warn", "Outage injected", "Watch the circuit breaker fail over — nothing is dropped");
    },
    verify: () => {
      const v = mutate((w) => E.verifyChain(w)) ?? null;
      set({ lastVerdict: v });
      if (v) get().toast(v.valid ? "good" : "bad", v.valid ? "Audit chain intact" : `Tampering detected at entry #${v.brokenAt}`, `${v.checked} entries re-hashed in ${v.ms.toFixed(1)} ms`);
      return v;
    },
    tamper: () => {
      mutate((w) => E.tamperAudit(w));
      get().toast("warn", "A historical entry was silently edited", "Run verification to see what happens");
    },
    restore: () => {
      mutate((w) => E.restoreAudit(w));
      get().verify();
    },
  };
});

/** Subscribe to the live world; re-renders on every engine tick. */
export function useWorld() {
  useTreasury((s) => s.version);
  return useTreasury.getState().world as World;
}
