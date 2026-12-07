// Pure geometry of the 3D stadium (metres, no three.js): the bowl shape, the three rings
// and the seat/camera position of each sector. The 3D scene only draws what this describes.
import type { Sector, Side, Tier } from "@/lib/sectors";

export type Vec3 = readonly [x: number, y: number, z: number];

/** Pitch half sizes: 68 m wide (x, west-east) by 105 m long (z, north-south). North is -z. */
export const PITCH = { halfWidth: 34, halfLength: 52.5 } as const;

/** Inner edge of the lower ring: a superellipse around the pitch. */
export const BOWL = { a: 45, b: 63.5, exponent: 2.5 } as const;

export type TierShape = {
  /** Distance of the first row from the bowl's inner edge. */
  d0: number;
  /** Height of the first row's floor. */
  y0: number;
  rows: number;
  /** Depth and rise of each row. */
  depth: number;
  rise: number;
};

export const TIER_SHAPES: Record<Tier, TierShape> = {
  inferior: { d0: 0, y0: 1.6, rows: 30, depth: 0.87, rise: 0.38 },
  superior: { d0: 25, y0: 20.5, rows: 30, depth: 0.9, rise: 0.72 },
};

/** Middle ring (boxes) between the two seating rings. */
export const BOXES = { d: 29.5, glassBottom: 13.8, glassTop: 17.2, slabTop: 18.2 } as const;

export const ROOF = { innerOffset: -3, innerY: 43.5, outerRadius: 132, outerY: 51 } as const;

/** Angle of each side around the bowl (0 = east, growing towards south). */
export const SIDE_ANGLE: Record<Side, number> = {
  leste: 0,
  sul: Math.PI / 2,
  oeste: Math.PI,
  norte: -Math.PI / 2,
};

/** Row the camera sits in (0 = first row). */
export const SEAT_ROW = 14;
export const EYE_HEIGHT = 1.15;
export const PITCH_CENTRE: Vec3 = [0, 0, 0];

function spow(value: number, exponent: number): number {
  return Math.sign(value) * Math.abs(value) ** exponent;
}

/** Ground point at angle theta, d metres outside the bowl's inner edge. */
export function ringPoint(theta: number, d: number): [x: number, z: number] {
  const e = 2 / BOWL.exponent;
  return [(BOWL.a + d) * spow(Math.cos(theta), e), (BOWL.b + d) * spow(Math.sin(theta), e)];
}

export function tierBack(tier: Tier): { d: number; y: number } {
  const t = TIER_SHAPES[tier];
  return { d: t.d0 + t.rows * t.depth, y: t.y0 + (t.rows - 1) * t.rise };
}

/** Eye position of a spectator sitting in the middle of the sector. */
export function seatPosition(sector: Pick<Sector, "tier" | "side">): Vec3 {
  const t = TIER_SHAPES[sector.tier];
  const d = t.d0 + (SEAT_ROW + 0.5) * t.depth;
  const y = t.y0 + SEAT_ROW * t.rise + EYE_HEIGHT;
  const [x, z] = ringPoint(SIDE_ANGLE[sector.side], d);
  // Round away the floating point dust of cos/sin on the axes.
  return [Math.round(x * 100) / 100, Math.round(y * 100) / 100, Math.round(z * 100) / 100];
}

/** Control point of the camera's flight between two seats: pulled over the pitch and lifted,
 *  so the camera never cuts through a stand. */
export function flightControl(from: Vec3, to: Vec3): Vec3 {
  return [
    ((from[0] + to[0]) / 2) * 0.55,
    Math.min(Math.max(from[1], to[1]) + 8, 38),
    ((from[2] + to[2]) / 2) * 0.55,
  ];
}

/** Yaw and pitch (YXZ order) that make a camera at `from` look at `target`. */
export function lookAngles(from: Vec3, target: Vec3): { yaw: number; pitch: number } {
  const dx = target[0] - from[0];
  const dy = target[1] - from[1];
  const dz = target[2] - from[2];
  const len = Math.hypot(dx, dy, dz) || 1;
  return { yaw: Math.atan2(-dx, -dz), pitch: Math.asin(dy / len) };
}
