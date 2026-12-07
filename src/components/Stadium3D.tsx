import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Component, useEffect, useRef, type ReactNode } from "react";
import { LocateFixed } from "lucide-react";
import * as THREE from "three";

import { StadiumModel } from "@/components/stadium3d/StadiumModel";
import type { Sector } from "@/lib/sectors";
import {
  PITCH_CENTRE,
  flightControl,
  lookAngles,
  seatPosition,
  type Vec3,
} from "@/lib/stadium-geometry";

// Feel of the camera.
const FLIGHT_SECONDS = 2;
const DRAG_RADIANS_PER_PX = 0.0045;
const KEY_STEP = 0.12;
const MAX_PITCH = 1.45;
const RECENTRE_RATE = 6;
const FOV = 72;
const SKY = "#a9cdee";

type Look = {
  /** The user's look-around offsets on top of "facing the pitch centre". */
  yaw: number;
  pitch: number;
  basePitch: number;
  recentre: boolean;
  invalidate: () => void;
};

function ease(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

function clampPitch(look: Look) {
  look.pitch = Math.min(MAX_PITCH - look.basePitch, Math.max(-MAX_PITCH - look.basePitch, look.pitch));
}

function SeatCamera({
  seat,
  look,
  onReady,
  onArrive,
}: {
  seat: Vec3;
  look: React.RefObject<Look>;
  onReady: () => void;
  onArrive: () => void;
}) {
  const camera = useThree((s) => s.camera);
  const invalidate = useThree((s) => s.invalidate);
  const flight = useRef<{
    from: THREE.Vector3;
    ctrl: THREE.Vector3;
    to: THREE.Vector3;
    t: number;
    yaw0: number;
    pitch0: number;
  } | null>(null);
  const started = useRef(false);
  const ready = useRef(false);

  useEffect(() => {
    look.current.invalidate = invalidate;
  }, [look, invalidate]);

  useEffect(() => {
    const to = new THREE.Vector3(...seat);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!started.current || reduced) {
      // First view (or reduced motion): start in the seat, no flight.
      started.current = true;
      camera.position.copy(to);
      look.current.yaw = 0;
      look.current.pitch = 0;
      flight.current = null;
      onArrive();
    } else {
      const from = camera.position.clone();
      const ctrl = new THREE.Vector3(...flightControl([from.x, from.y, from.z], seat));
      flight.current = { from, ctrl, to, t: 0, yaw0: look.current.yaw, pitch0: look.current.pitch };
    }
    look.current.recentre = false;
    invalidate();
  }, [seat, camera, invalidate, look, onArrive]);

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const l = look.current;
    const f = flight.current;
    if (f) {
      f.t = Math.min(1, f.t + delta / FLIGHT_SECONDS);
      const e = ease(f.t);
      const a = (1 - e) * (1 - e);
      const b = 2 * (1 - e) * e;
      const c = e * e;
      camera.position.set(
        a * f.from.x + b * f.ctrl.x + c * f.to.x,
        a * f.from.y + b * f.ctrl.y + c * f.to.y,
        a * f.from.z + b * f.ctrl.z + c * f.to.z,
      );
      // Ease the user's look-around back to "facing the pitch" while flying.
      l.yaw = f.yaw0 * (1 - e);
      l.pitch = f.pitch0 * (1 - e);
      if (f.t >= 1) {
        flight.current = null;
        onArrive();
      } else {
        invalidate();
      }
    } else if (l.recentre) {
      const k = Math.exp(-RECENTRE_RATE * delta);
      l.yaw *= k;
      l.pitch *= k;
      if (Math.abs(l.yaw) + Math.abs(l.pitch) < 0.002) {
        l.yaw = 0;
        l.pitch = 0;
        l.recentre = false;
      } else {
        invalidate();
      }
    }
    const p = camera.position;
    const base = lookAngles([p.x, p.y, p.z], PITCH_CENTRE);
    l.basePitch = base.pitch;
    clampPitch(l);
    camera.rotation.set(base.pitch + l.pitch, base.yaw + l.yaw, 0, "YXZ");
    if (!ready.current) {
      ready.current = true;
      onReady();
    }
  });

  return null;
}

class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    if (this.state.failed) {
      return (
        <div className="flex h-full items-center justify-center px-6 text-center text-sm text-muted-foreground">
          Não foi possível abrir o estádio 3D neste aparelho.
        </div>
      );
    }
    return this.props.children;
  }
}

export default function Stadium3D({ sector }: { sector: Sector }) {
  const wrapper = useRef<HTMLDivElement>(null);
  const look = useRef<Look>({ yaw: 0, pitch: 0, basePitch: 0, recentre: false, invalidate: () => {} });
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const sectorId = useRef(sector.id);
  sectorId.current = sector.id;

  // Stable per sector, so the camera only flies when the sector really changes.
  const seatRef = useRef<{ id: string; seat: Vec3 } | null>(null);
  if (seatRef.current?.id !== sector.id) {
    seatRef.current = { id: sector.id, seat: seatPosition(sector) };
  }
  const seat = seatRef.current.seat;

  const callbacks = useRef({
    onReady: () => {
      wrapper.current?.setAttribute("data-scene-ready", "true");
    },
    onArrive: () => {
      wrapper.current?.setAttribute("data-seat", sectorId.current);
    },
  }).current;

  const turn = (dyaw: number, dpitch: number) => {
    const l = look.current;
    l.recentre = false;
    l.yaw += dyaw;
    l.pitch += dpitch;
    clampPitch(l);
    l.invalidate();
  };

  return (
    <div
      ref={wrapper}
      data-testid="stadium-3d"
      role="application"
      tabIndex={0}
      aria-label={`Estádio 3D visto do setor ${sector.name}. Arraste ou use as setas para olhar ao redor.`}
      className="relative h-[26rem] w-full cursor-grab touch-none overflow-hidden bg-stand outline-hidden select-none focus-visible:ring-3 focus-visible:ring-ring active:cursor-grabbing sm:h-[34rem]"
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest("button")) return;
        drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d || d.id !== e.pointerId) return;
        // Grab-and-drag: the scene follows the finger.
        turn((e.clientX - d.x) * DRAG_RADIANS_PER_PX, (e.clientY - d.y) * DRAG_RADIANS_PER_PX);
        d.x = e.clientX;
        d.y = e.clientY;
      }}
      onPointerUp={(e) => {
        if (drag.current?.id === e.pointerId) drag.current = null;
      }}
      onPointerCancel={() => {
        drag.current = null;
      }}
      onKeyDown={(e) => {
        const step: Record<string, [number, number]> = {
          ArrowLeft: [KEY_STEP, 0],
          ArrowRight: [-KEY_STEP, 0],
          ArrowUp: [0, KEY_STEP],
          ArrowDown: [0, -KEY_STEP],
        };
        const s = step[e.key];
        if (!s) return;
        e.preventDefault();
        turn(s[0], s[1]);
      }}
    >
      <SceneBoundary>
        <Canvas
          frameloop="demand"
          dpr={[1, 1.75]}
          gl={{ antialias: true, powerPreference: "high-performance" }}
          camera={{ fov: FOV, near: 0.3, far: 700, position: [seat[0], seat[1], seat[2]] }}
        >
          <color attach="background" args={[SKY]} />
          <StadiumModel />
          <SeatCamera seat={seat} look={look} onReady={callbacks.onReady} onArrive={callbacks.onArrive} />
        </Canvas>
      </SceneBoundary>
      <button
        type="button"
        onClick={() => {
          look.current.recentre = true;
          look.current.invalidate();
        }}
        className="absolute right-3 bottom-3 inline-flex items-center gap-1.5 rounded-full border border-border bg-background/85 px-3 py-2 text-xs font-semibold text-foreground outline-hidden backdrop-blur-sm focus-visible:ring-3 focus-visible:ring-ring"
      >
        <LocateFixed className="size-4 text-primary" aria-hidden="true" />
        Olhar para o campo
      </button>
    </div>
  );
}
