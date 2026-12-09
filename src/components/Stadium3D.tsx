import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Component, useEffect, useMemo, useRef, type ReactNode, type RefObject } from "react";
import { LocateFixed } from "lucide-react";
import * as THREE from "three";

import { StadiumModel, type SceneApi } from "@/components/stadium3d/StadiumModel";
import { Button } from "@/components/ui/button";
import { COLORS } from "@/components/stadium3d/textures";
import type { Sector, SectorId } from "@/lib/sectors";
import {
  AERIAL,
  PITCH_CENTRE,
  SEAT_FOV,
  aerialBlend,
  aerialPosition,
  divePath,
  hopPath,
  lookAngles,
  pathPoint,
  reversePath,
  seatPosition,
  type Path,
  type Vec3,
} from "@/lib/stadium-geometry";

// Feel of the camera.
const DIVE_SECONDS = 3.4;
const RISE_SECONDS = 2.6;
const HOP_SECONDS = 2;
const DRAG_RADIANS_PER_PX = 0.0045;
const KEY_STEP = 0.12;
const MAX_PITCH = 1.45;
const RECENTRE_RATE = 6;
const TAP_SLOP_PX = 10;
const LED_FRAMES_PER_SECOND = 30;
/** Above this height a flight to a seat is a dive, not a hop between seats. */
const DIVE_FROM_HEIGHT = 60;
const DOWN = -Math.PI / 2;

/** Height in px of the floating card over the bottom of the scene, per view. */
export type Insets = { aerial: number; seat: number };

type Look = {
  /** The user's look-around offsets on top of "facing the pitch centre". */
  yaw: number;
  pitch: number;
  basePitch: number;
  recentre: boolean;
  /** True once the camera sits in a seat: dragging looks around. */
  seated: boolean;
  invalidate: () => void;
};

function ease(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

function smooth(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
}

function shortestTurn(from: number, to: number): number {
  const turn = Math.PI * 2;
  return ((((to - from + Math.PI) % turn) + turn) % turn) - Math.PI;
}

function clampPitch(look: Look) {
  look.pitch = Math.min(
    MAX_PITCH - look.basePitch,
    Math.max(-MAX_PITCH - look.basePitch, look.pitch),
  );
}

function CameraRig({
  seat,
  insets,
  look,
  onReady,
  onArrive,
}: {
  /** Seat to sit in, or null for the aerial view. */
  seat: Vec3 | null;
  insets: Insets;
  look: RefObject<Look>;
  onReady: () => void;
  onArrive: () => void;
}) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const invalidate = useThree((s) => s.invalidate);
  const width = useThree((s) => s.size.width);
  const height = useThree((s) => s.size.height);
  const aerial = useMemo(
    () => aerialPosition(width / height, Math.min(0.4, insets.aerial / height)),
    [width, height, insets.aerial],
  );
  // Looking a little lower from the seat lifts the pitch above the floating card.
  const seatTilt = (Math.min(0.4, insets.seat / height) * 0.5 * SEAT_FOV * Math.PI) / 180;

  const flight = useRef<{
    path: Path;
    t: number;
    seconds: number;
    yaw0: number;
    yaw1: number;
    /** Part of the flight (0..1) in which the camera turns. */
    turn: readonly [number, number];
    pitch0: number;
    toSeat: boolean;
  } | null>(null);
  const baseYaw = useRef(0);
  const previous = useRef<{ seat: Vec3 | null } | null>(null);
  const ready = useRef(false);

  useEffect(() => {
    look.current.invalidate = invalidate;
  }, [look, invalidate]);

  useEffect(() => {
    const l = look.current;
    const to = seat ?? aerial;
    const yaw1 = seat ? lookAngles(seat, PITCH_CENTRE).yaw : 0;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const sameView = previous.current !== null && previous.current.seat === seat;
    if (sameView && seat) return;
    if (previous.current === null || reduced || sameView) {
      // First view, reduced motion or a resized aerial view: no flight.
      camera.position.set(to[0], to[1], to[2]);
      baseYaw.current = yaw1;
      l.yaw = 0;
      l.pitch = 0;
      l.seated = seat !== null;
      flight.current = null;
      onArrive();
    } else {
      const p = camera.position;
      const from: Vec3 = [p.x, p.y, p.z];
      const yaw0 = baseYaw.current + l.yaw;
      const common = { t: 0, yaw0, yaw1, pitch0: l.pitch, toSeat: seat !== null };
      if (!seat) {
        flight.current = {
          ...common,
          path: reversePath(divePath(aerial, from)),
          seconds: RISE_SECONDS,
          turn: [0.35, 1],
        };
      } else if (from[1] > DIVE_FROM_HEIGHT) {
        flight.current = {
          ...common,
          path: divePath(from, seat),
          seconds: DIVE_SECONDS,
          turn: [0, 0.62],
        };
      } else {
        flight.current = {
          ...common,
          path: hopPath(from, seat),
          seconds: HOP_SECONDS,
          turn: [0, 1],
        };
      }
      baseYaw.current = yaw0;
      l.yaw = 0;
      l.seated = false;
    }
    previous.current = { seat };
    l.recentre = false;
    invalidate();
  }, [seat, aerial, camera, invalidate, look, onArrive]);

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const l = look.current;
    const f = flight.current;
    if (f) {
      f.t = Math.min(1, f.t + delta / f.seconds);
      const e = ease(f.t);
      const [x, y, z] = pathPoint(f.path, e);
      camera.position.set(x, y, z);
      const turned = smooth((e - f.turn[0]) / (f.turn[1] - f.turn[0]));
      baseYaw.current = f.yaw0 + shortestTurn(f.yaw0, f.yaw1) * turned;
      // Ease the user's look-around back to "facing the pitch" while flying.
      l.pitch = f.pitch0 * (1 - e);
      if (f.t >= 1) {
        flight.current = null;
        baseYaw.current = f.yaw1;
        l.seated = f.toSeat;
        onArrive();
      }
      invalidate();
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

    // Facing the pitch centre; straight down when high above; a little lower when seated.
    const p = camera.position;
    const high = aerialBlend(p.y, 100, Math.max(160, aerial[1]));
    const toCentre = lookAngles([p.x, p.y, p.z], PITCH_CENTRE).pitch;
    const basePitch =
      toCentre + (DOWN - toCentre) * high - seatTilt * (1 - aerialBlend(p.y, 35, 150));
    l.basePitch = basePitch;
    if (l.seated) clampPitch(l);
    camera.rotation.set(basePitch + l.pitch, baseYaw.current + l.yaw, 0, "YXZ");

    // Wide lens in the seat, longer lens from above.
    const fov = SEAT_FOV + (AERIAL.fov - SEAT_FOV) * aerialBlend(p.y, 45, 220);
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }

    if (!ready.current) {
      ready.current = true;
      onReady();
    }
  });

  return null;
}

/** Keeps the LED ribbons running: a steady, modest frame rate while nothing else moves. */
function Ticker() {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    let last = 0;
    const tick = (now: number) => {
      if (now - last >= 1000 / LED_FRAMES_PER_SECOND) {
        last = now;
        invalidate();
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [invalidate]);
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

export default function Stadium3D({
  sector,
  insets,
  onSelect,
  onHover,
}: {
  /** Sector whose seat the camera sits in; null shows the whole stadium from above. */
  sector: Sector | null;
  insets: Insets;
  onSelect: (id: SectorId) => void;
  onHover: (id: SectorId | null) => void;
}) {
  const wrapper = useRef<HTMLDivElement>(null);
  const look = useRef<Look>({
    yaw: 0,
    pitch: 0,
    basePitch: 0,
    recentre: false,
    seated: false,
    invalidate: () => {},
  });
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const hovered = useRef<SectorId | null>(null);
  const api = useRef<SceneApi | null>(null);
  const view = useRef(sector?.id ?? "aerea");
  view.current = sector?.id ?? "aerea";
  const aerial = sector === null;

  // Stable per sector, so the camera only flies when the sector really changes.
  const seatRef = useRef<{ id: string; seat: Vec3 } | null>(null);
  if (sector && seatRef.current?.id !== sector.id) {
    seatRef.current = { id: sector.id, seat: seatPosition(sector) };
  }
  const seat = sector ? (seatRef.current?.seat ?? null) : null;

  const callbacks = useRef({
    onReady: () => {
      wrapper.current?.setAttribute("data-scene-ready", "true");
    },
    onArrive: () => {
      wrapper.current?.setAttribute("data-seat", view.current);
    },
  }).current;

  const setHover = (id: SectorId | null) => {
    if (hovered.current === id) return;
    hovered.current = id;
    wrapper.current?.setAttribute("data-hover", id ?? "");
    if (wrapper.current) wrapper.current.style.cursor = id ? "pointer" : "";
    look.current.invalidate();
    onHover(id);
  };

  // No sector stays lit once the camera leaves the aerial view.
  const clearHover = useRef(() => {});
  clearHover.current = () => setHover(null);
  useEffect(() => {
    if (!aerial) clearHover.current();
  }, [aerial]);

  const pickAt = (e: React.PointerEvent<HTMLDivElement>): SectorId | null => {
    const box = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * 2 - 1;
    const y = -(((e.clientY - box.top) / box.height) * 2 - 1);
    return api.current?.pick(x, y) ?? null;
  };

  const turn = (dyaw: number, dpitch: number) => {
    const l = look.current;
    if (!l.seated) return;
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
      aria-label={
        sector
          ? `Estádio 3D visto do setor ${sector.name}. Arraste ou use as setas para olhar ao redor.`
          : "Estádio 3D visto de cima. Toque em um setor para ver a vista do lugar."
      }
      className={`relative h-full w-full touch-none overflow-hidden bg-background outline-hidden select-none focus-visible:ring-3 focus-visible:ring-ring ${
        aerial ? "" : "cursor-grab active:cursor-grabbing"
      }`}
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest("button")) return;
        drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
        e.currentTarget.setPointerCapture(e.pointerId);
        if (aerial) setHover(pickAt(e));
      }}
      onPointerMove={(e) => {
        if (aerial) {
          setHover(pickAt(e));
          return;
        }
        const d = drag.current;
        if (!d || d.id !== e.pointerId) return;
        // Grab-and-drag: the scene follows the finger.
        turn((e.clientX - d.x) * DRAG_RADIANS_PER_PX, (e.clientY - d.y) * DRAG_RADIANS_PER_PX);
        d.x = e.clientX;
        d.y = e.clientY;
      }}
      onPointerUp={(e) => {
        const d = drag.current;
        if (d?.id !== e.pointerId) return;
        drag.current = null;
        if (!aerial) return;
        const travelled = Math.hypot(e.clientX - d.x, e.clientY - d.y);
        const id = pickAt(e);
        // A finger leaves no hover behind; a mouse keeps it.
        if (e.pointerType !== "mouse") setHover(null);
        if (id && travelled <= TAP_SLOP_PX) onSelect(id);
      }}
      onPointerCancel={() => {
        drag.current = null;
        setHover(null);
      }}
      onPointerLeave={() => {
        if (!drag.current) setHover(null);
      }}
      onKeyDown={(e) => {
        const step: Record<string, [number, number]> = {
          ArrowLeft: [KEY_STEP, 0],
          ArrowRight: [-KEY_STEP, 0],
          ArrowUp: [0, KEY_STEP],
          ArrowDown: [0, -KEY_STEP],
        };
        const s = step[e.key];
        if (!s || aerial) return;
        e.preventDefault();
        turn(s[0], s[1]);
      }}
    >
      <SceneBoundary>
        <Canvas
          frameloop="demand"
          shadows={{ type: THREE.PCFShadowMap }}
          dpr={[1, 1.55]}
          gl={{ antialias: true, powerPreference: "high-performance" }}
          camera={{ fov: SEAT_FOV, near: 0.3, far: 1600 }}
        >
          <color attach="background" args={[COLORS.sky]} />
          <StadiumModel hovered={hovered} api={api} />
          <CameraRig
            seat={seat}
            insets={insets}
            look={look}
            onReady={callbacks.onReady}
            onArrive={callbacks.onArrive}
          />
          <Ticker />
        </Canvas>
      </SceneBoundary>
      {!aerial && (
        <Button
          variant="ghost"
          type="button"
          onClick={() => {
            look.current.recentre = true;
            look.current.invalidate();
          }}
          className="absolute top-16 right-3 inline-flex items-center gap-1.5 rounded-full border border-border bg-background/75 px-3 py-2 text-xs font-semibold text-foreground outline-hidden backdrop-blur-sm focus-visible:ring-3 focus-visible:ring-ring"
        >
          <LocateFixed className="size-4 text-primary" aria-hidden="true" />
          Olhar para o campo
        </Button>
      )}
    </div>
  );
}
