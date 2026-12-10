"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { fmtUsd } from "@/engine/core";
import { uninsured } from "@/engine/engine";
import { FDIC_LIMIT, type World } from "@/engine/model";
import { useTreasury } from "@/store/useTreasury";

/* ──────────────────────────────────────────────────────────────────────────
 * Cash City — every association is a building.
 *   mint base    · insured at the bank (≤ $250K)
 *   coral body   · uninsured exposure above the limit
 *   violet crown · placed in reciprocal network (fully insured)
 * A translucent plane marks the $250K insurance line.
 * ────────────────────────────────────────────────────────────────────────── */

/** Square-root height scale keeps $50K and $8M associations both legible. */
const f = (cents: number) => 0.62 * Math.sqrt(Math.max(0, cents) / 10_000_000);

function Orbit() {
  const { camera, gl } = useThree();
  const ref = useRef<OrbitControls | null>(null);
  useEffect(() => {
    const c = new OrbitControls(camera, gl.domElement);
    c.enableDamping = true;
    c.enablePan = false;
    c.enableZoom = false;
    c.autoRotate = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    c.autoRotateSpeed = 0.25;
    c.minPolarAngle = 0.4;
    c.maxPolarAngle = 1.35;
    c.target.set(0, 1.1, 0);
    ref.current = c;
    return () => c.dispose();
  }, [camera, gl]);
  useFrame(() => ref.current?.update());
  return null;
}

function Building({
  x, z, parts, onHover, hovered, id,
}: {
  x: number; z: number; id: string; hovered: boolean;
  parts: { h: number; color: string; emissive: number }[];
  onHover: (id: string | null) => void;
}) {
  const g = useRef<THREE.Group>(null);
  useFrame(() => {
    if (!g.current) return;
    g.current.scale.y = THREE.MathUtils.lerp(g.current.scale.y, 1, 0.06);
  });
  let y = 0;
  return (
    <group
      ref={g}
      position={[x, 0, z]}
      scale={[1, 0.001, 1]}
      onPointerOver={(e) => { e.stopPropagation(); onHover(id); document.body.style.cursor = "pointer"; }}
      onPointerOut={() => { onHover(null); document.body.style.cursor = ""; }}
    >
      {parts.map((p, i) => {
        if (p.h <= 0.001) return null;
        const cy = y + p.h / 2;
        y += p.h;
        return (
          <mesh key={i} position={[0, cy, 0]}>
            <boxGeometry args={[0.62, p.h, 0.62]} />
            <meshStandardMaterial color={p.color} emissive={p.color} emissiveIntensity={hovered ? 0.6 : p.emissive} metalness={0.35} roughness={0.4} />
          </mesh>
        );
      })}
    </group>
  );
}

function City({ world, hovered, onHover, el }: { world: World; hovered: string | null; onHover: (id: string | null) => void; el: React.RefObject<HTMLDivElement | null> }) {
  const cols = 7;
  const list = world.associations;
  const rows = Math.ceil(list.length / cols);
  const pos = useMemo(
    () => list.map((_, i) => [((i % cols) - (cols - 1) / 2) * 1.25, (Math.floor(i / cols) - (rows - 1) / 2) * 1.25] as const),
    [list, rows],
  );
  const limitY = f(FDIC_LIMIT);
  const { camera, size } = useThree();
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    if (!el.current) return;
    const i = hovered ? list.findIndex((a) => a.id === hovered) : -1;
    if (i < 0) { el.current.style.opacity = "0"; return; }
    const a = list[i];
    v.set(pos[i][0], f(a.operating + a.reserve + a.reciprocal) + 0.4, pos[i][1]).project(camera);
    el.current.style.opacity = "1";
    el.current.style.left = `${((v.x + 1) / 2) * size.width}px`;
    el.current.style.top = `${((1 - v.y) / 2) * size.height}px`;
  });

  return (
    <>
      <color attach="background" args={["#07111b"]} />
      <fog attach="fog" args={["#07111b", 16, 34]} />
      <ambientLight intensity={0.5} />
      <directionalLight position={[6, 12, 8]} intensity={1.2} />
      <directionalLight position={[-8, 5, -6]} intensity={0.35} color="#8cc8ff" />
      <Orbit />
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[cols * 1.25 + 2, rows * 1.25 + 2]} />
        <meshStandardMaterial color="#0b1824" />
      </mesh>
      <gridHelper args={[Math.max(cols, rows) * 1.25 + 2, Math.max(cols, rows) + 2, "#1d3a50", "#132a3c"]} position={[0, 0.002, 0]} />
      {/* $250K insurance line */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, limitY, 0]}>
        <planeGeometry args={[cols * 1.25 + 1.2, rows * 1.25 + 1.2]} />
        <meshBasicMaterial color="#e3b567" transparent opacity={0.07} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <lineSegments position={[0, limitY, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <edgesGeometry args={[new THREE.PlaneGeometry(cols * 1.25 + 1.2, rows * 1.25 + 1.2)]} />
        <lineBasicMaterial color="#e3b567" transparent opacity={0.6} />
      </lineSegments>
      {list.map((a, i) => {
        const atBank = a.operating + a.reserve;
        const insured = Math.min(atBank, FDIC_LIMIT);
        return (
          <Building
            key={a.id}
            id={a.id}
            x={pos[i][0]}
            z={pos[i][1]}
            hovered={hovered === a.id}
            onHover={onHover}
            parts={[
              { h: f(insured), color: "#7fe0c3", emissive: 0.12 },
              { h: f(atBank) - f(insured), color: "#ff7a6b", emissive: 0.35 },
              { h: f(atBank + a.reciprocal) - f(atBank), color: "#b9a6ff", emissive: 0.15 },
            ]}
          />
        );
      })}
    </>
  );
}

export default function CashCity({ world }: { world: World }) {
  const [hovered, setHovered] = useState<string | null>(null);
  const [ok, setOk] = useState<boolean | null>(null);
  const el = useRef<HTMLDivElement>(null);
  const setFocusAssoc = useTreasury((s) => s.setFocusAssoc);
  useEffect(() => {
    try {
      const c = document.createElement("canvas");
      setOk(!!(c.getContext("webgl2") || c.getContext("webgl")));
    } catch { setOk(false); }
  }, []);
  const a = hovered ? world.associations.find((x) => x.id === hovered) : null;
  return (
    <div style={{ position: "relative", height: 460, borderRadius: 14, overflow: "hidden", border: "1px solid var(--line)" }} onClick={() => hovered && setFocusAssoc(hovered)}>
      {ok && (
        <Canvas dpr={[1, 1.75]} camera={{ position: [7.2, 6.4, 10.2], fov: 40 }} onPointerMissed={() => setHovered(null)}>
          <City world={world} hovered={hovered} onHover={setHovered} el={el} />
        </Canvas>
      )}
      {ok === false && <div className="empty">3D view needs WebGL. The table below has every figure.</div>}
      <div ref={el} className="tooltip3d glass" style={{ opacity: 0 }}>
        {a && (
          <>
            <b style={{ fontSize: 13 }}>{a.name}</b>
            <div className="figure" style={{ fontSize: 22 }}>{fmtUsd(a.operating + a.reserve + a.reciprocal, { compact: true, decimals: 2 })}</div>
            <div style={{ fontSize: 12 }} className={uninsured(a) ? "t-coral" : "t-mint"}>
              {uninsured(a) ? `${fmtUsd(uninsured(a), { compact: true, decimals: 1 })} above the insurance limit` : "Fully insured"}
            </div>
          </>
        )}
      </div>
      <div className="hero-legend" style={{ left: 14, bottom: 12 }}>
        <span className="row" style={{ gap: 6 }}><i className="legend-sw" style={{ background: "#b9a6ff" }} /> Reciprocal network</span>
        <span className="row" style={{ gap: 6 }}><i className="legend-sw" style={{ background: "#7fe0c3" }} /> Insured at bank</span>
        <span className="row" style={{ gap: 6 }}><i className="legend-sw" style={{ background: "#ff7a6b" }} /> Uninsured</span>
        <span className="row" style={{ gap: 6 }}><i className="legend-sw" style={{ background: "#e3b567" }} /> $250K line</span>
      </div>
    </div>
  );
}
