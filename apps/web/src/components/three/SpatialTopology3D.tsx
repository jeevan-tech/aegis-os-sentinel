"use client";

import React, { Component, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame } from "@react-three/fiber";
import { Html, OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { Compass, RotateCcw, ShieldAlert, ShieldCheck } from "lucide-react";
import type { ArchitectureLayer, Partner } from "@/lib/types";

interface SpatialTopology3DProps {
  layers: ArchitectureLayer[];
  partners: Partner[];
  selectedLayerId: ArchitectureLayer["id"];
  selectedPartnerId: string | null;
  hasActiveFaults: boolean;
  onSelectLayer: (layerId: ArchitectureLayer["id"]) => void;
  onSelectPartner: (partnerId: string) => void;
}

const TIER_COORDS: Record<ArchitectureLayer["id"], number> = {
  L1: 2.7,
  L2: 0.9,
  L3: -0.9,
  L4: -2.7,
};

interface TierSlabProps {
  layer: ArchitectureLayer;
  y: number;
  selected: boolean;
  hasActiveFaults: boolean;
  onSelect: (id: ArchitectureLayer["id"]) => void;
}

function TierSlab({ layer, y, selected, hasActiveFaults, onSelect }: TierSlabProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const [hovered, setHovered] = useState(false);

  const isL3 = layer.id === "L3";
  const baseColor = useMemo(() => {
    if (isL3) return hasActiveFaults ? "#f59e0b" : "#10b981";
    return layer.color_hex;
  }, [isL3, hasActiveFaults, layer.color_hex]);

  const segments = layer.id === "L1" || layer.id === "L4" ? 6 : 8;
  const topRadius = layer.id === "L3" ? 2.55 : layer.id === "L2" ? 2.32 : 2.12;
  const bottomRadius = topRadius + 0.16;

  useFrame(({ clock }, delta) => {
    if (!meshRef.current) return;
    const targetScale = selected ? 1.06 : hovered ? 1.03 : 1.0;
    meshRef.current.scale.lerp(
      new THREE.Vector3(targetScale, 1, targetScale),
      Math.min(1, delta * 8)
    );
    meshRef.current.rotation.y += delta * (layer.id === "L3" ? 0.14 : 0.08);
    if (isL3 && hasActiveFaults) {
      const pulse = 0.45 + Math.sin(clock.elapsedTime * 3.5) * 0.22;
      const mat = meshRef.current.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = pulse;
    }
  });

  return (
    <group position={[0, y, 0]}>
      <mesh
        ref={meshRef}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(layer.id);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          setHovered(false);
          document.body.style.cursor = "auto";
        }}
      >
        <cylinderGeometry args={[topRadius, bottomRadius, 0.3, segments]} />
        <meshStandardMaterial
          color={baseColor}
          emissive={baseColor}
          emissiveIntensity={selected ? 0.55 : hovered ? 0.38 : 0.24}
          transparent
          opacity={0.78}
          roughness={0.22}
          metalness={0.68}
        />
      </mesh>

      {/* Outer Holographic Rim */}
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[bottomRadius + 0.06, 0.022, 12, segments * 4]} />
        <meshBasicMaterial color={baseColor} transparent opacity={selected ? 0.95 : 0.55} />
      </mesh>

      {/* Floating Glass Label */}
      <Html
        position={[bottomRadius + 0.45, 0.05, 0]}
        center={false}
        style={{ pointerEvents: "none" }}
      >
        <div
          className={`whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-mono tracking-tight backdrop-blur-md transition-all ${
            selected
              ? "border border-sky-400/70 bg-slate-900/90 text-white shadow-lg shadow-sky-500/20"
              : "border border-slate-700/60 bg-slate-950/75 text-slate-300"
          }`}
        >
          <span className="font-bold text-sky-300">{layer.id}</span>{" "}
          <span className="text-slate-200">{layer.name.split(" ")[0]}</span>
          {isL3 && (
            <span
              className={`ml-1.5 inline-block h-1.5 w-1.5 rounded-full ${
                hasActiveFaults ? "bg-amber-400" : "bg-emerald-400"
              }`}
            />
          )}
        </div>
      </Html>
    </group>
  );
}

interface OrbitingPartnerNodeProps {
  partner: Partner;
  index: number;
  total: number;
  selected: boolean;
  onSelect: (id: string) => void;
}

function OrbitingPartnerNode({
  partner,
  index,
  total,
  selected,
  onSelect,
}: OrbitingPartnerNodeProps) {
  const nodeRef = useRef<THREE.Mesh>(null);
  const [hovered, setHovered] = useState(false);

  const beamGeo = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array([0, -0.9, 0, 0, -0.9, 0]);
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    return geo;
  }, []);

  const beamMat = useMemo(() => {
    const color =
      partner.status === "down"
        ? "#ef4444"
        : partner.status === "degraded"
          ? "#f59e0b"
          : "#10b981";
    return new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity: partner.status === "healthy" ? 0.35 : 0.72,
    });
  }, [partner.status]);

  const beamLine = useMemo(() => new THREE.Line(beamGeo, beamMat), [beamGeo, beamMat]);

  useEffect(() => {
    return () => {
      beamGeo.dispose();
      beamMat.dispose();
    };
  }, [beamGeo, beamMat]);

  const nodeColor =
    partner.status === "down"
      ? "#ef4444"
      : partner.status === "degraded"
        ? "#f59e0b"
        : "#10b981";

  const baseAngle = (index / Math.max(1, total)) * Math.PI * 2;
  const radius = partner.category === "banking" ? 4.05 : 4.65;
  const yOffset = partner.category === "banking" ? -0.75 : -1.1;

  useFrame(({ clock }) => {
    const t = clock.elapsedTime * 0.24 + baseAngle;
    const x = Math.cos(t) * radius;
    const z = Math.sin(t) * radius;
    const y = yOffset + Math.sin(clock.elapsedTime * 1.4 + index) * 0.14;

    if (nodeRef.current) {
      nodeRef.current.position.set(x, y, z);
      nodeRef.current.rotation.y = clock.elapsedTime * 0.9 + index;
      nodeRef.current.rotation.x = clock.elapsedTime * 0.45;
      const scale = selected ? 1.45 : hovered ? 1.3 : 1.0;
      nodeRef.current.scale.setScalar(scale);
    }

    const posAttr = beamGeo.getAttribute("position") as THREE.BufferAttribute;
    posAttr.setXYZ(0, 0, -0.9, 0);
    posAttr.setXYZ(1, x, y, z);
    posAttr.needsUpdate = true;
  });

  return (
    <group>
      <primitive object={beamLine} />
      <mesh
        ref={nodeRef}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(partner.id);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          setHovered(false);
          document.body.style.cursor = "auto";
        }}
      >
        <octahedronGeometry args={[0.21, 0]} />
        <meshStandardMaterial
          color={nodeColor}
          emissive={nodeColor}
          emissiveIntensity={partner.status !== "healthy" || selected ? 0.9 : 0.45}
          roughness={0.2}
          metalness={0.75}
        />
        {(hovered || selected) && (
          <Html distanceFactor={10} position={[0, 0.36, 0]} center style={{ pointerEvents: "none" }}>
            <div className="whitespace-nowrap rounded-md border border-slate-600/80 bg-slate-950/95 px-2 py-1 text-[10px] font-mono text-slate-100 shadow-xl">
              <div className="font-semibold text-sky-300">{partner.name}</div>
              <div className="text-slate-400">
                {partner.latency_ms}ms • {partner.circuit_state}
              </div>
            </div>
          </Html>
        )}
      </mesh>
    </group>
  );
}

function MetaAiScannerRing() {
  const ringRef = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (!ringRef.current) return;
    const t = clock.elapsedTime;
    ringRef.current.position.y = Math.sin(t * 0.85) * 3.1;
    ringRef.current.rotation.z = t * 0.45;
  });

  return (
    <mesh ref={ringRef} rotation={[Math.PI / 2, 0, 0]}>
      <torusGeometry args={[3.05, 0.032, 16, 96]} />
      <meshBasicMaterial color="#e879f9" transparent opacity={0.78} />
    </mesh>
  );
}

function VerticalDataPackets({ hasActiveFaults }: { hasActiveFaults: boolean }) {
  const count = 64;
  const instancedRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const seeds = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        phase: (i / count) * 6.2,
        speed: 0.9 + (i % 5) * 0.22,
        radius: 0.14 + (i % 4) * 0.08,
        angle: i * 1.15,
      })),
    []
  );

  useFrame(({ clock }) => {
    if (!instancedRef.current) return;
    const t = clock.elapsedTime;
    for (let i = 0; i < count; i++) {
      const s = seeds[i];
      const norm = ((t * s.speed + s.phase) % 6.0) / 6.0; // 0..1
      const y = 2.9 - norm * 5.8;
      const angle = s.angle + t * 1.5;
      dummy.position.set(Math.cos(angle) * s.radius, y, Math.sin(angle) * s.radius);
      dummy.rotation.set(t * 1.2, t * 0.9, 0);
      const scale = 0.055 + (i % 3) * 0.015;
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      instancedRef.current.setMatrixAt(i, dummy.matrix);
    }
    instancedRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={instancedRef} args={[undefined, undefined, count]}>
      <boxGeometry args={[1, 1, 1]} />
      <meshBasicMaterial
        color={hasActiveFaults ? "#fbbf24" : "#38bdf8"}
        transparent
        opacity={0.85}
      />
    </instancedMesh>
  );
}

interface SceneContentProps extends SpatialTopology3DProps {
  autoOrbit: boolean;
  resetCounter: number;
}

function SceneContent({
  layers,
  partners,
  selectedLayerId,
  selectedPartnerId,
  hasActiveFaults,
  onSelectLayer,
  onSelectPartner,
  autoOrbit,
  resetCounter,
}: SceneContentProps) {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const targetVec = useMemo(() => new THREE.Vector3(0, 0, 0), []);

  useEffect(() => {
    if (controlsRef.current && resetCounter > 0) {
      controlsRef.current.object.position.set(0, 2.2, 10.6);
      controlsRef.current.target.set(0, 0, 0);
      controlsRef.current.update();
    }
  }, [resetCounter]);

  useFrame((_, delta) => {
    if (!controlsRef.current) return;
    const desiredY = TIER_COORDS[selectedLayerId] * 0.38;
    targetVec.set(0, desiredY, 0);
    controlsRef.current.target.lerp(targetVec, Math.min(1, delta * 3.5));
    controlsRef.current.update();
  });

  return (
    <>
      <ambientLight intensity={0.65} />
      <pointLight position={[8, 9, 8]} intensity={1.6} color="#38bdf8" />
      <pointLight
        position={[-7, -4, -6]}
        intensity={1.3}
        color={hasActiveFaults ? "#f59e0b" : "#10b981"}
      />
      <pointLight position={[0, 4, -8]} intensity={1.1} color="#e879f9" />

      {/* Central Spine */}
      <mesh position={[0, 0, 0]}>
        <cylinderGeometry args={[0.05, 0.05, 6.2, 16]} />
        <meshBasicMaterial
          color={hasActiveFaults ? "#f59e0b" : "#38bdf8"}
          transparent
          opacity={0.45}
        />
      </mesh>

      <VerticalDataPackets hasActiveFaults={hasActiveFaults} />
      <MetaAiScannerRing />

      {layers.map((layer) => (
        <TierSlab
          key={layer.id}
          layer={layer}
          y={TIER_COORDS[layer.id]}
          selected={selectedLayerId === layer.id}
          hasActiveFaults={hasActiveFaults}
          onSelect={onSelectLayer}
        />
      ))}

      {partners.map((partner, idx) => (
        <OrbitingPartnerNode
          key={partner.id}
          partner={partner}
          index={idx}
          total={partners.length}
          selected={selectedPartnerId === partner.id}
          onSelect={onSelectPartner}
        />
      ))}

      <OrbitControls
        ref={controlsRef}
        enableDamping
        dampingFactor={0.06}
        autoRotate={autoOrbit}
        autoRotateSpeed={0.7}
        minDistance={5.8}
        maxDistance={15.5}
      />
    </>
  );
}

class WebGLErrorBoundary extends Component<
  { children: React.ReactNode; fallback: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode; fallback: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

function TopologyFallback({
  layers,
  partners,
  selectedLayerId,
  hasActiveFaults,
  onSelectLayer,
  onSelectPartner,
}: SpatialTopology3DProps) {
  return (
    <div className="flex h-full w-full flex-col justify-between p-5">
      <div className="flex items-center justify-between text-xs font-mono text-slate-400">
        <span>2D TOPOLOGY FALLBACK (WEBGL CONTEXT UNAVAILABLE)</span>
        <span className={hasActiveFaults ? "text-amber-400" : "text-emerald-400"}>
          {hasActiveFaults ? "L3 FAULT ALERT" : "ALL TIERS NOMINAL"}
        </span>
      </div>
      <div className="my-4 grid gap-2.5">
        {layers.map((layer) => (
          <button
            key={layer.id}
            type="button"
            onClick={() => onSelectLayer(layer.id)}
            className={`flex items-center justify-between rounded-xl border px-4 py-2.5 text-left transition ${
              selectedLayerId === layer.id
                ? "border-sky-400/70 bg-sky-500/15"
                : "border-slate-700/60 bg-slate-900/60 hover:border-slate-500"
            }`}
          >
            <div>
              <span className="font-mono text-xs font-bold text-sky-300">{layer.id}</span>{" "}
              <span className="text-sm font-medium text-white">{layer.name}</span>
            </div>
            <span className="font-mono text-xs uppercase text-slate-300">{layer.status}</span>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {partners.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => onSelectPartner(p.id)}
            className={`rounded-md border px-2 py-1 font-mono text-[11px] ${
              p.status === "healthy"
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                : "border-amber-500/50 bg-amber-500/15 text-amber-300"
            }`}
          >
            {p.name}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function SpatialTopology3D(props: SpatialTopology3DProps) {
  const [autoOrbit, setAutoOrbit] = useState(true);
  const [resetCounter, setResetCounter] = useState(0);
  const [webglReady, setWebglReady] = useState<boolean | null>(null);

  useEffect(() => {
    try {
      const canvas = document.createElement("canvas");
      const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
      setWebglReady(Boolean(gl));
    } catch {
      setWebglReady(false);
    }
  }, []);

  const fallbackUI = <TopologyFallback {...props} />;

  return (
    <div className="glass-panel relative h-[430px] w-full overflow-hidden rounded-2xl">
      {/* Top-Left Status Badge */}
      <div className="pointer-events-none absolute left-4 top-4 z-10 flex items-center gap-2.5">
        <div
          className={`flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-mono backdrop-blur-md ${
            props.hasActiveFaults
              ? "border-amber-400/50 bg-amber-500/15 text-amber-200"
              : "border-emerald-400/50 bg-emerald-500/15 text-emerald-200"
          }`}
        >
          {props.hasActiveFaults ? (
            <ShieldAlert className="h-3.5 w-3.5 text-amber-400" />
          ) : (
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
          )}
          <span>
            {props.hasActiveFaults
              ? "L3 MESH ALERT • AMBER ISOLATION"
              : "ALL RAILS NOMINAL • EMERALD LOCK"}
          </span>
        </div>
        <div className="hidden rounded-full border border-fuchsia-400/40 bg-fuchsia-500/10 px-2.5 py-1 text-[11px] font-mono text-fuchsia-200 sm:block">
          META-AI SCANNER ACTIVE
        </div>
      </div>

      {/* Top-Right Camera Toolbar */}
      <div className="absolute right-4 top-4 z-10 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setAutoOrbit((v) => !v)}
          className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-mono backdrop-blur-md transition ${
            autoOrbit
              ? "border-sky-400/50 bg-sky-500/20 text-sky-200"
              : "border-slate-700 bg-slate-900/80 text-slate-300 hover:border-slate-500"
          }`}
        >
          <Compass className="h-3.5 w-3.5" />
          Auto-Orbit: {autoOrbit ? "ON" : "OFF"}
        </button>
        <button
          type="button"
          onClick={() => {
            props.onSelectLayer("L3");
            setResetCounter((c) => c + 1);
          }}
          className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/80 px-2.5 py-1.5 text-xs font-mono text-slate-200 backdrop-blur-md transition hover:border-sky-400/60"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset View
        </button>
      </div>

      {/* Bottom Legend */}
      <div className="pointer-events-none absolute bottom-3 left-4 right-4 z-10 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-400">
        <span>Drag to Orbit 360° • Scroll to Zoom • Click Tier Slab or Orbiting Rail Node</span>
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-400" /> Healthy
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-amber-400" /> Degraded / Half-Open
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-fuchsia-400" /> Meta-AI Verifier
          </span>
        </div>
      </div>

      {webglReady === false ? (
        fallbackUI
      ) : webglReady === true ? (
        <WebGLErrorBoundary fallback={fallbackUI}>
          <Canvas
            camera={{ position: [0, 2.2, 10.6], fov: 46 }}
            dpr={[1, 2]}
            gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
          >
            <SceneContent
              {...props}
              autoOrbit={autoOrbit}
              resetCounter={resetCounter}
            />
          </Canvas>
        </WebGLErrorBoundary>
      ) : (
        <div className="flex h-full w-full items-center justify-center font-mono text-xs text-slate-400">
          Initializing 3D Spatial Topology Engine...
        </div>
      )}
    </div>
  );
}
