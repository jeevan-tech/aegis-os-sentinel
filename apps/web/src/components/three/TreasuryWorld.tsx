"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { fmtUsd } from "@/engine/core";
import { bankTotal, variance } from "@/engine/engine";
import type { Channel, World } from "@/engine/model";
import { useTreasury } from "@/store/useTreasury";

/* ──────────────────────────────────────────────────────────────────────────
 * Treasury World — the portfolio as a living machine.
 *   centre  · the Aegis ledger core (mint when every cent is explained)
 *   ring 1  · bank partner vaults, height ∝ deposits held
 *   ring 2  · associations, coloured by reconciliation state
 *   motes   · real in-flight payments travelling association → bank → ledger
 * ────────────────────────────────────────────────────────────────────────── */

const BANK_R = 5.4;
const ASSOC_R = 10.2;
const CORE_Y = 2.2;

const CHANNEL_COLOR: Record<Channel, string> = {
  ACH: "#8cc8ff",
  Card: "#b9a6ff",
  "Lockbox check": "#e3b567",
  eCheck: "#7fe0c3",
  "Bill pay": "#e6eef2",
};

interface Layout {
  bankPos: Map<string, THREE.Vector3>;
  bankHeight: Map<string, number>;
  assocPos: Map<string, THREE.Vector3>;
}

function useLayout(world: World): Layout {
  // Layout is stable: computed once from bank/association membership.
  return useMemo(() => {
    const bankPos = new Map<string, THREE.Vector3>();
    const bankHeight = new Map<string, number>();
    const assocPos = new Map<string, THREE.Vector3>();
    const n = world.banks.length;
    const totals = world.banks.map((b) => world.associations.filter((a) => a.bankId === b.id).reduce((s, a) => s + bankTotal(a), 0));
    const maxT = Math.max(...totals);
    world.banks.forEach((b, i) => {
      const ang = (i / n) * Math.PI * 2;
      bankPos.set(b.id, new THREE.Vector3(Math.cos(ang) * BANK_R, 0, Math.sin(ang) * BANK_R));
      bankHeight.set(b.id, 1.1 + (totals[i] / maxT) * 2.6);
      const members = world.associations.filter((a) => a.bankId === b.id);
      const sector = (Math.PI * 2) / n;
      members.forEach((a, k) => {
        const t = members.length === 1 ? 0.5 : k / (members.length - 1);
        const aa = ang - sector * 0.38 + t * sector * 0.76;
        const rr = ASSOC_R + (k % 2 === 0 ? 0 : 1.15);
        assocPos.set(a.id, new THREE.Vector3(Math.cos(aa) * rr, 0.15, Math.sin(aa) * rr));
      });
    });
    return { bankPos, bankHeight, assocPos };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [world.banks.length, world.associations.length]);
}

function Controls() {
  const { camera, gl } = useThree();
  const ref = useRef<OrbitControls | null>(null);
  useEffect(() => {
    const c = new OrbitControls(camera, gl.domElement);
    c.enableDamping = true;
    c.dampingFactor = 0.06;
    c.enablePan = false;
    c.autoRotate = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    c.autoRotateSpeed = 0.35;
    c.minDistance = 11;
    c.maxDistance = 30;
    c.minPolarAngle = 0.35;
    c.maxPolarAngle = 1.38;
    c.target.set(0, 1.2, 0);
    // Don't hijack page scrolling: zoom only with a modifier key.
    c.enableZoom = false;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        c.enableZoom = true;
      } else c.enableZoom = false;
    };
    gl.domElement.addEventListener("wheel", onWheel, { passive: true, capture: true });
    ref.current = c;
    return () => {
      gl.domElement.removeEventListener("wheel", onWheel, { capture: true } as EventListenerOptions);
      c.dispose();
    };
  }, [camera, gl]);
  useFrame(() => ref.current?.update());
  return null;
}

/** Frames the world below and right of the headline copy without moving the orbit centre. */
function Framing() {
  const { camera, size } = useThree();
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    const wide = size.width > 1000;
    cam.setViewOffset(size.width, size.height, wide ? -size.width * 0.05 : 0, -size.height * (wide ? 0.13 : 0.08), size.width, size.height);
    cam.updateProjectionMatrix();
    return () => { cam.clearViewOffset(); };
  }, [camera, size]);
  return null;
}

function Core({ breached }: { breached: boolean }) {
  const shell = useRef<THREE.Mesh>(null);
  const ring = useRef<THREE.Mesh>(null);
  const ring2 = useRef<THREE.Mesh>(null);
  const inner = useRef<THREE.MeshStandardMaterial>(null);
  const color = breached ? "#ff7a6b" : "#7fe0c3";
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime;
    if (shell.current) { shell.current.rotation.y += dt * 0.25; shell.current.rotation.x += dt * 0.08; }
    if (ring.current) ring.current.rotation.z += dt * 0.4;
    if (ring2.current) ring2.current.rotation.z -= dt * 0.22;
    if (inner.current) inner.current.emissiveIntensity = (breached ? 1.6 : 1.1) + Math.sin(t * (breached ? 6 : 2)) * 0.35;
  });
  return (
    <group position={[0, CORE_Y, 0]}>
      <mesh>
        <sphereGeometry args={[0.72, 48, 48]} />
        <meshStandardMaterial ref={inner} color={color} emissive={color} emissiveIntensity={1.1} roughness={0.25} metalness={0.1} />
      </mesh>
      <mesh ref={shell}>
        <icosahedronGeometry args={[1.25, 1]} />
        <meshBasicMaterial color={color} wireframe transparent opacity={0.32} />
      </mesh>
      <mesh ref={ring} rotation={[Math.PI / 2.2, 0, 0]}>
        <torusGeometry args={[1.85, 0.018, 8, 128]} />
        <meshBasicMaterial color="#e3b567" transparent opacity={0.75} />
      </mesh>
      <mesh ref={ring2} rotation={[Math.PI / 1.7, 0.4, 0]}>
        <torusGeometry args={[2.15, 0.01, 8, 128]} />
        <meshBasicMaterial color="#e6eef2" transparent opacity={0.3} />
      </mesh>
      <pointLight color={color} intensity={18} distance={14} decay={1.6} />
      <Halo color={color} size={5.2} opacity={0.33} />
      {/* Column to the floor */}
      <mesh position={[0, -CORE_Y / 2 - 0.2, 0]}>
        <cylinderGeometry args={[0.06, 0.24, CORE_Y, 16, 1, true]} />
        <meshBasicMaterial color={color} transparent opacity={0.25} />
      </mesh>
    </group>
  );
}

/** Soft additive glow sprite (no post-processing needed). */
const haloTexture = (() => {
  let tex: THREE.Texture | null = null;
  return () => {
    if (tex) return tex;
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d")!;
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, "rgba(255,255,255,1)");
    grd.addColorStop(0.25, "rgba(255,255,255,0.35)");
    grd.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
    tex = new THREE.CanvasTexture(c);
    return tex;
  };
})();

function Halo({ color, size, opacity }: { color: string; size: number; opacity: number }) {
  const map = useMemo(() => haloTexture(), []);
  return (
    <sprite scale={[size, size, 1]}>
      <spriteMaterial map={map} color={color} transparent opacity={opacity} blending={THREE.AdditiveBlending} depthWrite={false} />
    </sprite>
  );
}

function BankTower({
  id, color, position, height, degraded, hovered, onHover, onSelect,
}: {
  id: string; color: string; position: THREE.Vector3; height: number; degraded: boolean;
  hovered: boolean; onHover: (id: string | null) => void; onSelect: (id: string) => void;
}) {
  const group = useRef<THREE.Group>(null);
  const warn = useRef<THREE.Mesh>(null);
  const slabs = Math.max(3, Math.round(height / 0.28));
  useFrame(({ clock }) => {
    if (group.current) {
      const s = hovered ? 1.08 : 1;
      group.current.scale.lerp(new THREE.Vector3(s, s, s), 0.15);
    }
    if (warn.current) {
      const k = 1 + ((clock.elapsedTime * 1.4) % 1) * 1.6;
      warn.current.scale.set(k, k, 1);
      (warn.current.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - ((clock.elapsedTime * 1.4) % 1));
    }
  });
  return (
    <group position={position}>
      <group
        ref={group}
        onPointerOver={(e) => { e.stopPropagation(); onHover(id); document.body.style.cursor = "pointer"; }}
        onPointerOut={() => { onHover(null); document.body.style.cursor = ""; }}
        onClick={(e) => { e.stopPropagation(); onSelect(id); }}
      >
        {/* Plinth */}
        <mesh position={[0, 0.06, 0]}>
          <cylinderGeometry args={[0.95, 1.05, 0.12, 6]} />
          <meshStandardMaterial color="#16293a" metalness={0.6} roughness={0.4} />
        </mesh>
        {/* Stacked vault slabs — like minted reserves */}
        {Array.from({ length: slabs }, (_, i) => (
          <mesh key={i} position={[0, 0.2 + i * (height / slabs), 0]}>
            <cylinderGeometry args={[0.62 - i * 0.008, 0.62 - i * 0.008, (height / slabs) * 0.72, 6]} />
            <meshStandardMaterial
              color={color}
              emissive={color}
              emissiveIntensity={hovered ? 0.55 : 0.18 + (i / slabs) * 0.22}
              metalness={0.55}
              roughness={0.32}
              transparent
              opacity={0.92}
            />
          </mesh>
        ))}
        <mesh position={[0, height + 0.3, 0]}>
          <octahedronGeometry args={[0.22, 0]} />
          <meshBasicMaterial color={degraded ? "#f4c25b" : color} />
        </mesh>
        <group position={[0, height + 0.3, 0]}>
          <Halo color={degraded ? "#f4c25b" : color} size={hovered ? 2.4 : 1.6} opacity={0.5} />
        </group>
      </group>
      {degraded && (
        <mesh ref={warn} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
          <ringGeometry args={[1.1, 1.22, 48]} />
          <meshBasicMaterial color="#f4c25b" transparent opacity={0.6} side={THREE.DoubleSide} />
        </mesh>
      )}
    </group>
  );
}

function Associations({ layout, world }: { layout: Layout; world: World }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const ids = useMemo(() => world.associations.map((a) => a.id), [world.associations]);
  const tmp = useMemo(() => new THREE.Object3D(), []);
  const col = useMemo(() => new THREE.Color(), []);
  useFrame(({ clock }) => {
    const m = mesh.current;
    const w = useTreasury.getState().world;
    if (!m || !w) return;
    const open = new Set(w.exceptions.filter((e) => e.status === "open").map((e) => e.assocId));
    ids.forEach((id, i) => {
      const a = w.associations[i];
      const p = layout.assocPos.get(id)!;
      const breach = variance(a) !== 0;
      const h = 0.25 + Math.min(1.4, Math.sqrt(a.units) / 26);
      const bob = breach ? Math.sin(clock.elapsedTime * 6 + i) * 0.08 : 0;
      tmp.position.set(p.x, h / 2 + bob, p.z);
      tmp.scale.set(0.34, h, 0.34);
      tmp.rotation.y = Math.atan2(p.x, p.z);
      tmp.updateMatrix();
      m.setMatrixAt(i, tmp.matrix);
      col.set(breach ? "#ff7a6b" : open.has(id) ? "#f4c25b" : "#7fe0c3");
      m.setColorAt(i, col);
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, ids.length]}>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial emissive="#ffffff" emissiveIntensity={0.08} roughness={0.5} metalness={0.3} />
    </instancedMesh>
  );
}

function Links({ layout, world }: { layout: Layout; world: World }) {
  const geo = useMemo(() => {
    const assoc: number[] = [];
    const trunk: number[] = [];
    for (const a of world.associations) {
      const p = layout.assocPos.get(a.id)!;
      const b = layout.bankPos.get(a.bankId)!;
      assoc.push(p.x, 0.05, p.z, b.x, 0.05, b.z);
    }
    for (const b of world.banks) {
      const p = layout.bankPos.get(b.id)!;
      const h = layout.bankHeight.get(b.id)!;
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(p.x, h + 0.3, p.z), new THREE.Vector3(p.x * 0.45, CORE_Y + 2.4, p.z * 0.45), new THREE.Vector3(0, CORE_Y, 0));
      const pts = curve.getPoints(32);
      for (let i = 0; i < pts.length - 1; i++) trunk.push(pts[i].x, pts[i].y, pts[i].z, pts[i + 1].x, pts[i + 1].y, pts[i + 1].z);
    }
    const g1 = new THREE.BufferGeometry();
    g1.setAttribute("position", new THREE.Float32BufferAttribute(assoc, 3));
    const g2 = new THREE.BufferGeometry();
    g2.setAttribute("position", new THREE.Float32BufferAttribute(trunk, 3));
    return { g1, g2 };
  }, [layout, world.associations, world.banks]);
  return (
    <>
      <lineSegments geometry={geo.g1}>
        <lineBasicMaterial color="#8fb3c8" transparent opacity={0.13} />
      </lineSegments>
      <lineSegments geometry={geo.g2}>
        <lineBasicMaterial color="#e3b567" transparent opacity={0.28} />
      </lineSegments>
    </>
  );
}

const MAX_MOTES = 160;

/** Each mote is a real payment from the engine, positioned by its pipeline stage. */
function Motes({ layout }: { layout: Layout }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const tmp = useMemo(() => new THREE.Object3D(), []);
  const col = useMemo(() => new THREE.Color(), []);
  const a = useMemo(() => new THREE.Vector3(), []);
  const ctrl = useMemo(() => new THREE.Vector3(), []);
  const b = useMemo(() => new THREE.Vector3(), []);
  const curve = useMemo(() => new THREE.QuadraticBezierCurve3(new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()), []);
  useFrame(({ clock }) => {
    const m = mesh.current;
    const w = useTreasury.getState().world;
    if (!m || !w) return;
    const now = Date.now();
    let n = 0;
    for (const p of w.payments) {
      if (n >= MAX_MOTES) break;
      if (p.stage === "posted") continue;
      const ap = layout.assocPos.get(p.assocId);
      const bp = layout.bankPos.get(p.bankId);
      const bh = layout.bankHeight.get(p.bankId) ?? 2;
      if (!ap || !bp) continue;
      const age = (now - p.stageTs) / 1000;
      let scale = 0.11;
      if (p.stage === "received") {
        const t = Math.min(1, age / 1.4);
        a.set(ap.x, 0.6, ap.z);
        b.set(bp.x, 0.5 + bh * 0.4, bp.z);
        ctrl.set((a.x + b.x) / 2, 2.2, (a.z + b.z) / 2);
        curve.v0.copy(a); curve.v1.copy(ctrl); curve.v2.copy(b);
        tmp.position.copy(curve.getPoint(t));
        col.set(CHANNEL_COLOR[p.channel]);
      } else if (p.stage === "captured") {
        const t = Math.min(1, age / 1.7);
        a.set(bp.x, bh + 0.3, bp.z);
        ctrl.set(bp.x * 0.45, CORE_Y + 2.4, bp.z * 0.45);
        b.set(0, CORE_Y, 0);
        curve.v0.copy(a); curve.v1.copy(ctrl); curve.v2.copy(b);
        tmp.position.copy(curve.getPoint(t));
        col.set(CHANNEL_COLOR[p.channel]);
      } else if (p.stage === "matched") {
        const ang = clock.elapsedTime * 2 + n;
        tmp.position.set(Math.cos(ang) * 1.85, CORE_Y + Math.sin(ang * 0.7) * 0.4, Math.sin(ang) * 1.85);
        col.set("#7fe0c3");
        scale = 0.08;
      } else if (p.stage === "exception") {
        const ex = w.exceptions.find((e) => e.id === p.exceptionId);
        if (!ex || ex.status !== "open") continue;
        const k = 0.6 + Math.sin(clock.elapsedTime * 5 + n) * 0.25;
        tmp.position.set(ap.x, 1.9 + Math.sin(clock.elapsedTime * 2 + n) * 0.12, ap.z);
        col.set("#ff7a6b");
        scale = 0.16 * k + 0.06;
      }
      tmp.scale.setScalar(scale);
      tmp.updateMatrix();
      m.setMatrixAt(n, tmp.matrix);
      m.setColorAt(n, col);
      n++;
    }
    m.count = n;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, MAX_MOTES]} frustumCulled={false}>
      <sphereGeometry args={[1, 12, 12]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
}

function Floor() {
  const grid = useMemo(() => {
    const g = new THREE.PolarGridHelper(14, 12, 7, 96, "#24465e", "#16304a");
    (g.material as THREE.Material).transparent = true;
    (g.material as THREE.Material).opacity = 0.55;
    return g;
  }, []);
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]}>
        <circleGeometry args={[14.5, 96]} />
        <meshStandardMaterial color="#0a1824" metalness={0.4} roughness={0.85} transparent opacity={0.9} />
      </mesh>
      <primitive object={grid} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]}>
        <ringGeometry args={[BANK_R - 0.02, BANK_R + 0.02, 128]} />
        <meshBasicMaterial color="#e3b567" transparent opacity={0.35} />
      </mesh>
    </>
  );
}

function Dust() {
  const geo = useMemo(() => {
    const n = 700;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const r = 16 + Math.random() * 40;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.random() * Math.PI * 0.5;
      arr[i * 3] = r * Math.cos(th) * Math.sin(ph);
      arr[i * 3 + 1] = r * Math.cos(ph) * 0.8 + 2;
      arr[i * 3 + 2] = r * Math.sin(th) * Math.sin(ph);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(arr, 3));
    return g;
  }, []);
  return (
    <points geometry={geo}>
      <pointsMaterial size={0.07} color="#9fc6dc" transparent opacity={0.5} sizeAttenuation />
    </points>
  );
}

/** Projects the hovered tower to screen and positions the DOM tooltip — no React re-render per frame. */
function TooltipTracker({ target, el }: { target: THREE.Vector3 | null; el: React.RefObject<HTMLDivElement | null> }) {
  const { camera, size } = useThree();
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    if (!el.current) return;
    if (!target) { el.current.style.opacity = "0"; return; }
    v.copy(target).project(camera);
    el.current.style.opacity = "1";
    el.current.style.left = `${((v.x + 1) / 2) * size.width}px`;
    el.current.style.top = `${((1 - v.y) / 2) * size.height}px`;
  });
  return null;
}

function Scene({ world, onHover, hovered, tooltipEl }: { world: World; onHover: (id: string | null) => void; hovered: string | null; tooltipEl: React.RefObject<HTMLDivElement | null> }) {
  const layout = useLayout(world);
  const setFocusBank = useTreasury((s) => s.setFocusBank);
  const setView = useTreasury((s) => s.setView);
  const breached = world.associations.some((a) => variance(a) !== 0);
  const target = hovered ? layout.bankPos.get(hovered)!.clone().setY(layout.bankHeight.get(hovered)! + 0.8) : null;
  return (
    <>
      <color attach="background" args={["#07111b"]} />
      <fog attach="fog" args={["#07111b", 22, 52]} />
      <ambientLight intensity={0.45} />
      <directionalLight position={[8, 14, 6]} intensity={1.1} color="#dfeaf2" />
      <directionalLight position={[-10, 6, -8]} intensity={0.4} color="#7fb4ff" />
      <Controls />
      <Framing />
      <Floor />
      <Dust />
      <Core breached={breached} />
      <Links layout={layout} world={world} />
      {world.banks.map((b) => (
        <BankTower
          key={b.id}
          id={b.id}
          color={b.color}
          position={layout.bankPos.get(b.id)!}
          height={layout.bankHeight.get(b.id)!}
          degraded={b.status !== "operational"}
          hovered={hovered === b.id}
          onHover={onHover}
          onSelect={(id) => { setFocusBank(id); setView("partners"); document.body.style.cursor = ""; }}
        />
      ))}
      <Associations layout={layout} world={world} />
      <Motes layout={layout} />
      <TooltipTracker target={target} el={tooltipEl} />
    </>
  );
}

function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

class SceneBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

function StaticFallback() {
  return (
    <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", color: "var(--text-3)", fontSize: 12 }}>
      <svg viewBox="0 0 400 260" width="70%" aria-hidden style={{ opacity: 0.8 }}>
        <ellipse cx="200" cy="170" rx="180" ry="60" fill="none" stroke="#24465e" />
        <ellipse cx="200" cy="170" rx="100" ry="34" fill="none" stroke="#e3b567" strokeOpacity=".5" />
        <circle cx="200" cy="110" r="22" fill="#7fe0c3" fillOpacity=".85" />
        {Array.from({ length: 6 }, (_, i) => {
          const a = (i / 6) * Math.PI * 2;
          return <rect key={i} x={200 + Math.cos(a) * 100 - 6} y={170 + Math.sin(a) * 34 - 40} width="12" height="40" rx="2" fill="#a5b4fc" fillOpacity=".7" />;
        })}
      </svg>
    </div>
  );
}

export default function TreasuryWorld({ world }: { world: World }) {
  const [hovered, setHovered] = useState<string | null>(null);
  const [gl, setGl] = useState<boolean | null>(null);
  const tooltipEl = useRef<HTMLDivElement>(null);
  useEffect(() => setGl(hasWebGL()), []);
  const bank = hovered ? world.banks.find((b) => b.id === hovered) : null;
  const members = bank ? world.associations.filter((a) => a.bankId === bank.id) : [];
  const deposits = members.reduce((s, a) => s + bankTotal(a), 0);

  return (
    <div className="hero-canvas">
      {gl === false && <StaticFallback />}
      {gl && (
        <SceneBoundary fallback={<StaticFallback />}>
          <Canvas
            dpr={[1, 1.75]}
            camera={{ position: [0, 10.5, 21.5], fov: 40, near: 0.1, far: 200 }}
            gl={{ antialias: true, powerPreference: "high-performance" }}
            onPointerMissed={() => setHovered(null)}
          >
            <Scene world={world} onHover={setHovered} hovered={hovered} tooltipEl={tooltipEl} />
          </Canvas>
        </SceneBoundary>
      )}
      <div ref={tooltipEl} className="tooltip3d glass" style={{ opacity: 0, transition: "opacity .15s" }}>
        {bank && (
          <>
            <div className="row" style={{ gap: 8 }}>
              <span className="dot" style={{ background: bank.color }} />
              <b style={{ fontSize: 13 }}>{bank.name}</b>
            </div>
            <div className="figure" style={{ fontSize: 24, marginTop: 4 }}>{fmtUsd(deposits, { compact: true, decimals: 2 })}</div>
            <div className="muted" style={{ fontSize: 12 }}>
              {members.length} associations · {bank.integration} · {bank.latencyMs} ms
            </div>
            <div style={{ fontSize: 11.5, marginTop: 6 }} className="t-mint">Click to open partner</div>
          </>
        )}
      </div>
    </div>
  );
}
