import { createContext, useContext, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, ContactShadows } from "@react-three/drei";
import { Pause, Play, RotateCcw } from "lucide-react";
import type { Group } from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type { BodySystemId } from "@/lib/bodyverse/data";
import { BODY_SYSTEMS } from "@/lib/bodyverse/data";

export const SYSTEM_COLORS: Record<BodySystemId, string> = {
  nervous: "#38bdf8",
  cardiovascular: "#f87171",
  respiratory: "#4ade80",
  muscular: "#fbbf24",
  skeletal: "#e2e8f0",
  digestive: "#fb923c",
};

/* ------------------------------------------------------------------ */
/* Geometry primitives described as data                              */
/* ------------------------------------------------------------------ */

type GeoTag = "sphere" | "box" | "cylinder" | "capsule" | "torus" | "torusKnot";

type PartDef = {
  g: GeoTag;
  args: number[];
  pos?: [number, number, number];
  rot?: [number, number, number];
  scale?: [number, number, number];
};

function geo(tag: GeoTag, args: number[]) {
  switch (tag) {
    case "sphere":
      return <sphereGeometry args={args as [number, number, number]} />;
    case "box":
      return <boxGeometry args={args as [number, number, number]} />;
    case "cylinder":
      return (
        <cylinderGeometry args={args as [number, number, number, number]} />
      );
    case "capsule":
      return <capsuleGeometry args={args as [number, number, number, number]} />;
    case "torus":
      return <torusGeometry args={args as [number, number, number, number]} />;
    case "torusKnot":
      return (
        <torusKnotGeometry
          args={args as [number, number, number, number, number, number]}
        />
      );
  }
}

const DEG = Math.PI / 180;

/* ------------------------------------------------------------------ */
/* Per-system part definitions (units: body ~2.4 tall, y-up)          */
/* ------------------------------------------------------------------ */

const SKELETAL: PartDef[] = [
  { g: "sphere", args: [0.15, 20, 20], pos: [0, 1.62, 0], scale: [1, 1.12, 1.02] },
  { g: "sphere", args: [0.13, 16, 16], pos: [0, 1.6, -0.02] },
  { g: "box", args: [0.16, 0.07, 0.14], pos: [0, 1.52, 0.04] },
  { g: "box", args: [0.1, 0.03, 0.08], pos: [0, 1.45, 0] },
  { g: "box", args: [0.1, 0.03, 0.08], pos: [0, 1.41, 0] },
  { g: "box", args: [0.09, 0.035, 0.09], pos: [0, 1.36, -0.07] },
  { g: "box", args: [0.09, 0.035, 0.09], pos: [0, 1.3, -0.07] },
  { g: "box", args: [0.09, 0.035, 0.09], pos: [0, 1.24, -0.07] },
  { g: "box", args: [0.09, 0.035, 0.09], pos: [0, 1.18, -0.07] },
  { g: "box", args: [0.09, 0.035, 0.09], pos: [0, 1.12, -0.07] },
  { g: "box", args: [0.09, 0.035, 0.09], pos: [0, 1.06, -0.07] },
  { g: "box", args: [0.09, 0.035, 0.09], pos: [0, 1.0, -0.07] },
  { g: "box", args: [0.09, 0.035, 0.09], pos: [0, 0.94, -0.07] },
  { g: "torus", args: [0.15, 0.012, 8, 20], pos: [0, 1.28, -0.02], rot: [90 * DEG, 0, 0], scale: [1, 1, 0.7] },
  { g: "torus", args: [0.155, 0.012, 8, 20], pos: [0, 1.19, -0.02], rot: [90 * DEG, 0, 0], scale: [1, 1, 0.72] },
  { g: "torus", args: [0.15, 0.012, 8, 20], pos: [0, 1.1, -0.02], rot: [90 * DEG, 0, 0], scale: [1, 1, 0.72] },
  { g: "torus", args: [0.14, 0.012, 8, 20], pos: [0, 1.01, -0.02], rot: [90 * DEG, 0, 0], scale: [1, 1, 0.7] },
  { g: "capsule", args: [0.015, 0.2, 4, 8], pos: [-0.12, 1.32, 0.04], rot: [0, 0, 1.4] },
  { g: "capsule", args: [0.015, 0.2, 4, 8], pos: [0.12, 1.32, 0.04], rot: [0, 0, -1.4] },
  { g: "sphere", args: [0.05, 10, 10], pos: [-0.25, 1.3, 0] },
  { g: "sphere", args: [0.05, 10, 10], pos: [0.25, 1.3, 0] },
  { g: "capsule", args: [0.022, 0.5, 4, 8], pos: [-0.27, 1.03, 0], rot: [0, 0, 0.12] },
  { g: "capsule", args: [0.022, 0.5, 4, 8], pos: [0.27, 1.03, 0], rot: [0, 0, -0.12] },
  { g: "sphere", args: [0.04, 10, 10], pos: [-0.3, 0.77, 0] },
  { g: "sphere", args: [0.04, 10, 10], pos: [0.3, 0.77, 0] },
  { g: "capsule", args: [0.02, 0.42, 4, 8], pos: [-0.32, 0.55, 0], rot: [0, 0, 0.06] },
  { g: "capsule", args: [0.02, 0.42, 4, 8], pos: [0.32, 0.55, 0], rot: [0, 0, -0.06] },
  { g: "box", args: [0.07, 0.12, 0.05], pos: [-0.34, 0.3, 0] },
  { g: "box", args: [0.07, 0.12, 0.05], pos: [0.34, 0.3, 0] },
  { g: "torus", args: [0.13, 0.03, 8, 20], pos: [0, 0.84, 0], rot: [90 * DEG, 0, 0], scale: [1, 1, 0.66] },
  { g: "capsule", args: [0.028, 0.58, 4, 8], pos: [-0.11, 0.5, 0] },
  { g: "capsule", args: [0.028, 0.58, 4, 8], pos: [0.11, 0.5, 0] },
  { g: "sphere", args: [0.04, 10, 10], pos: [-0.11, 0.2, 0] },
  { g: "sphere", args: [0.04, 10, 10], pos: [0.11, 0.2, 0] },
  { g: "capsule", args: [0.024, 0.6, 4, 8], pos: [-0.11, -0.12, 0] },
  { g: "capsule", args: [0.024, 0.6, 4, 8], pos: [0.11, -0.12, 0] },
  { g: "box", args: [0.09, 0.06, 0.22], pos: [-0.11, -0.48, 0.06] },
  { g: "box", args: [0.09, 0.06, 0.22], pos: [0.11, -0.48, 0.06] },
];

const MUSCULAR: PartDef[] = [
  { g: "capsule", args: [0.2, 0.2, 6, 16], pos: [0, 1.18, 0], scale: [1.15, 1, 0.72] },
  { g: "capsule", args: [0.17, 0.18, 6, 16], pos: [0, 0.95, 0], scale: [1.1, 1, 0.68] },
  { g: "sphere", args: [0.09, 14, 14], pos: [-0.25, 1.28, 0] },
  { g: "sphere", args: [0.09, 14, 14], pos: [0.25, 1.28, 0] },
  { g: "capsule", args: [0.06, 0.22, 6, 12], pos: [-0.29, 1.0, 0], rot: [0, 0, 0.12] },
  { g: "capsule", args: [0.06, 0.22, 6, 12], pos: [0.29, 1.0, 0], rot: [0, 0, -0.12] },
  { g: "capsule", args: [0.05, 0.2, 6, 12], pos: [-0.33, 0.55, 0], rot: [0, 0, 0.06] },
  { g: "capsule", args: [0.05, 0.2, 6, 12], pos: [0.33, 0.55, 0], rot: [0, 0, -0.06] },
  { g: "capsule", args: [0.09, 0.42, 6, 14], pos: [-0.11, 0.5, 0] },
  { g: "capsule", args: [0.09, 0.42, 6, 14], pos: [0.11, 0.5, 0] },
  { g: "capsule", args: [0.07, 0.4, 6, 12], pos: [-0.11, -0.12, 0] },
  { g: "capsule", args: [0.07, 0.4, 6, 12], pos: [0.11, -0.12, 0] },
];

const NERVOUS: PartDef[] = [
  { g: "sphere", args: [0.13, 18, 18], pos: [0, 1.66, 0], scale: [1, 0.92, 1.08] },
  { g: "sphere", args: [0.12, 16, 16], pos: [0, 1.63, -0.03] },
  { g: "sphere", args: [0.07, 12, 12], pos: [0, 1.56, -0.08] },
  { g: "cylinder", args: [0.03, 0.035, 0.14, 10], pos: [0, 1.47, 0] },
  { g: "cylinder", args: [0.016, 0.016, 0.52, 8], pos: [0, 1.18, -0.06] },
  { g: "cylinder", args: [0.01, 0.01, 0.5, 6], pos: [-0.28, 1.0, -0.03], rot: [0, 0, 0.12] },
  { g: "cylinder", args: [0.01, 0.01, 0.5, 6], pos: [0.28, 1.0, -0.03], rot: [0, 0, -0.12] },
  { g: "cylinder", args: [0.01, 0.01, 0.6, 6], pos: [-0.11, 0.45, -0.04] },
  { g: "cylinder", args: [0.01, 0.01, 0.6, 6], pos: [0.11, 0.45, -0.04] },
];

const CARDIOVASCULAR: PartDef[] = [
  { g: "sphere", args: [0.1, 16, 16], pos: [0.05, 1.17, 0.02], scale: [1, 1.15, 0.95] },
  { g: "sphere", args: [0.06, 12, 12], pos: [0.05, 1.26, 0.02] },
  { g: "torus", args: [0.09, 0.02, 8, 16], pos: [0, 1.24, 0], rot: [-0.35, 0, 0] },
  { g: "cylinder", args: [0.012, 0.012, 0.46, 6], pos: [-0.28, 1.05, 0.02], rot: [0, 0, 0.12] },
  { g: "cylinder", args: [0.012, 0.012, 0.46, 6], pos: [0.28, 1.05, 0.02], rot: [0, 0, -0.12] },
  { g: "cylinder", args: [0.012, 0.012, 0.56, 6], pos: [-0.11, 0.5, 0] },
  { g: "cylinder", args: [0.012, 0.012, 0.56, 6], pos: [0.11, 0.5, 0] },
];

const RESPIRATORY: PartDef[] = [
  { g: "cylinder", args: [0.03, 0.03, 0.18, 10], pos: [0, 1.4, 0.03] },
  { g: "cylinder", args: [0.02, 0.02, 0.1, 8], pos: [-0.06, 1.29, 0.02], rot: [0, 0, 0.55] },
  { g: "cylinder", args: [0.02, 0.02, 0.1, 8], pos: [0.06, 1.29, 0.02], rot: [0, 0, -0.55] },
  { g: "sphere", args: [0.12, 16, 16], pos: [-0.1, 1.14, -0.01], scale: [0.85, 1.35, 0.85] },
  { g: "sphere", args: [0.12, 16, 16], pos: [0.1, 1.14, -0.01], scale: [0.85, 1.35, 0.85] },
  { g: "sphere", args: [0.1, 14, 14], pos: [-0.11, 1.31, -0.01], scale: [0.8, 0.9, 0.8] },
  { g: "sphere", args: [0.1, 14, 14], pos: [0.11, 1.31, -0.01], scale: [0.8, 0.9, 0.8] },
];

const DIGESTIVE: PartDef[] = [
  { g: "cylinder", args: [0.02, 0.02, 0.26, 8], pos: [0, 1.18, 0.03] },
  { g: "sphere", args: [0.1, 16, 16], pos: [-0.07, 1.0, 0.02], scale: [1.1, 0.9, 0.9] },
  { g: "box", args: [0.16, 0.1, 0.12], pos: [0.08, 1.05, 0] },
  { g: "torusKnot", args: [0.1, 0.032, 48, 8, 2, 3], pos: [0, 0.9, 0.03] },
  { g: "torus", args: [0.13, 0.028, 8, 20], pos: [0, 0.9, 0], rot: [90 * DEG, 0, 0], scale: [1, 1, 0.6] },
];

const SYSTEMS: Record<BodySystemId, PartDef[]> = {
  skeletal: SKELETAL,
  muscular: MUSCULAR,
  nervous: NERVOUS,
  cardiovascular: CARDIOVASCULAR,
  respiratory: RESPIRATORY,
  digestive: DIGESTIVE,
};

/* ------------------------------------------------------------------ */
/* Material context                                                   */
/* ------------------------------------------------------------------ */

type MatContext = { active: boolean; dimmed: boolean; color: string };
const MatCtx = createContext<MatContext>({
  active: false,
  dimmed: true,
  color: "#38bdf8",
});

function Parts({ defs }: { defs: PartDef[] }) {
  const { active, dimmed, color } = useContext(MatCtx);
  return (
    <>
      {defs.map((d, i) => (
        <mesh
          key={i}
          {...(d.pos ? { position: d.pos } : {})}
          {...(d.rot ? { rotation: d.rot } : {})}
          {...(d.scale ? { scale: d.scale } : {})}
        >
          {geo(d.g, d.args)}
          <meshStandardMaterial
            color={color}
            emissive={color}
            emissiveIntensity={active ? 1.4 : dimmed ? 0.04 : 0.45}
            transparent
            opacity={active ? 0.95 : dimmed ? 0.05 : 0.5}
            roughness={0.3}
            metalness={0.25}
            depthWrite={active}
          />
        </mesh>
      ))}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Scene                                                              */
/* ------------------------------------------------------------------ */

function Anatomy({
  selected,
  paused,
}: {
  selected: BodySystemId;
  paused: boolean;
}) {
  const group = useRef<Group>(null);

  useFrame((_, delta) => {
    if (group.current && !paused) group.current.rotation.y += delta * 0.25;
  });

  return (
    <group ref={group} position={[0, -0.35, 0]}>
      {(Object.keys(SYSTEMS) as BodySystemId[]).map((id) => (
        <MatCtx.Provider
          key={id}
          value={{ active: id === selected, dimmed: id !== selected, color: SYSTEM_COLORS[id] }}
        >
          <Parts defs={SYSTEMS[id]} />
        </MatCtx.Provider>
      ))}
    </group>
  );
}

function Scene({
  selected,
  paused,
  controlsRef,
}: {
  selected: BodySystemId;
  paused: boolean;
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
}) {
  const color = SYSTEM_COLORS[selected];
  return (
    <>
      <ambientLight intensity={0.55} />
      <directionalLight position={[3, 5, 4]} intensity={1.3} />
      <pointLight position={[2, 2, 3]} intensity={1.4} color={color} />
      <pointLight position={[-2, 0, 2]} intensity={0.7} color={color} />
      <Anatomy selected={selected} paused={paused} />
      <ContactShadows
        position={[0, -1.55, 0]}
        opacity={0.45}
        scale={6}
        blur={2.6}
        far={4}
        color={color}
      />
      <OrbitControls
        ref={controlsRef}
        enablePan={false}
        minDistance={2.2}
        maxDistance={7}
        minPolarAngle={0.4}
        maxPolarAngle={2.2}
        target={[0, 0.2, 0]}
        makeDefault
      />
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Public viewer                                                      */
/* ------------------------------------------------------------------ */

type Props = {
  systemId: BodySystemId;
  className?: string;
  paused?: boolean;
};

export function AnatomyViewer({ systemId, className, paused: pausedProp }: Props) {
  const system = BODY_SYSTEMS.find((s) => s.id === systemId)!;
  const [paused, setPaused] = useState(pausedProp ?? false);
  const controlsRef = useRef<OrbitControlsImpl | null>(null);

  const handleReset = () => {
    const controls = controlsRef.current;
    if (!controls) return;
    controls.reset();
  };

  return (
    <div className={className}>
      <div className="relative h-full w-full overflow-hidden rounded-2xl border border-white/10 bg-[radial-gradient(circle_at_50%_20%,oklch(0.2_0.05_250)_0%,oklch(0.1_0.02_260)_70%)]">
        <div className="pointer-events-none absolute inset-0 bv-grid-bg opacity-40" />
        <div
          className="pointer-events-none absolute left-1/2 top-1/2 h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-30 blur-[80px]"
          style={{ backgroundColor: SYSTEM_COLORS[systemId] }}
        />
        <div className="absolute left-4 top-4 z-10 flex items-center gap-2 rounded-full border border-white/10 bg-black/40 px-3 py-1.5 backdrop-blur">
          <span
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: SYSTEM_COLORS[systemId], boxShadow: `0 0 8px ${SYSTEM_COLORS[systemId]}` }}
          />
          <span className="text-xs font-semibold text-white">{system.name}</span>
        </div>
        <div className="absolute right-4 top-4 z-10 flex items-center gap-2">
          <button
            onClick={() => setPaused((p) => !p)}
            title={paused ? "Resume rotation" : "Pause rotation"}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-black/40 text-slate-300 backdrop-blur transition hover:bg-white/10 hover:text-white"
          >
            {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
          </button>
          <button
            onClick={handleReset}
            title="Reset view"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-black/40 text-slate-300 backdrop-blur transition hover:bg-white/10 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        <Canvas
          camera={{ position: [0, 0.4, 4.6], fov: 42 }}
          dpr={[1, 2]}
          gl={{ antialias: true, alpha: true }}
        >
          <Scene selected={systemId} paused={paused} controlsRef={controlsRef} />
        </Canvas>

        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-cyan-500/10 to-transparent" />
        <div className="pointer-events-none absolute bottom-3 left-1/2 z-10 -translate-x-1/2 rounded-full border border-white/10 bg-black/40 px-3 py-1 text-[10px] text-slate-300 backdrop-blur">
          Drag to rotate · Scroll to zoom
        </div>
      </div>
    </div>
  );
}
