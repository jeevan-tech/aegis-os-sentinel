"use client";

import { useEffect } from "react";
import { useTreasury } from "@/store/useTreasury";
import { BrandMark, CommandPalette, Rail, Toasts, Topbar } from "./shell";
import CommandView from "./views/CommandView";
import LiquidityView from "./views/LiquidityView";
import PartnersView from "./views/PartnersView";
import PaymentsView from "./views/PaymentsView";
import ReconView from "./views/ReconView";
import RiskView from "./views/RiskView";
import VaultView from "./views/VaultView";

const TICK_MS = 1400;

/**
 * Aegis runs its treasury engine in the browser, so the interface is never
 * blank or "reconnecting": if a backend is slow or down, the model keeps
 * reconciling and every view stays live.
 */
export default function AegisApp() {
  const ready = useTreasury((s) => s.world !== null);
  const view = useTreasury((s) => s.view);

  useEffect(() => {
    useTreasury.getState().boot();
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") useTreasury.getState().tick();
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [view]);

  if (!ready) {
    return (
      <div className="boot">
        <div className="boot-inner">
          <BrandMark />
          <div className="spin" />
          <span>Opening the vault…</span>
        </div>
      </div>
    );
  }

  return (
    <div className="app">
      <Rail />
      <div className="main">
        <Topbar />
        <main className="content fade-in" key={view}>
          {view === "command" && <CommandView />}
          {view === "liquidity" && <LiquidityView />}
          {view === "payments" && <PaymentsView />}
          {view === "recon" && <ReconView />}
          {view === "partners" && <PartnersView />}
          {view === "risk" && <RiskView />}
          {view === "vault" && <VaultView />}
        </main>
      </div>
      <CommandPalette />
      <Toasts />
    </div>
  );
}
