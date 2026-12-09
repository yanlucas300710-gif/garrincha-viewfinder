// Pure geometry of the 3D stadium (metres, no three.js): the bowl shape, the three rings
// and the seat/camera position of each sector. The 3D scene only draws what this describes.
import type { Sector, Side, Tier } from "@/lib/sectors";

export type Vec3 = readonly [x: number, y: number, z: number];

/** Pitch half sizes: 68 m wide (x, west-east) by 105 m long (z, north-south). North is -z. */
export const PITCH = { halfWidth: 34, halfLength: 52.5 } as const;

/** Rounded rectangle offset from the whole pitch, not an ellipse cutting its corners.
 * Straight boundaries leave 5 m; the rounded corners leave 5–5.42 m. */
export const BOWL = { a: 39, b: 57.5, cornerRadius: 4 } as const;
export const RUNOFF = { margin: 5, boardOffset: 0.6, boardHeight: 0.85 } as const;

/** West touchline: two low shelters, with a clear gap at halfway. */
export const DUGOUT = {
  x: -36.6,
  centresZ: [-12, 12],
  length: 16,
  depth: 2.4,
  height: 2.5,
  seats: 18,
  seatSpacing: 0.78,
  technicalWidth: 2.6,
} as const;
export const CEREMONY = {
  /** Giant number-10 shirts, Flamengo north and Palmeiras south. */
  shirtWidth: 30,
  shirtLength: 26,
  shirtZ: [-18, 18],
  /** Vertical fronts face west; a shirt's neck also points west after it lies flat. */
  facingYaw: -Math.PI / 2,
  shirtYaw: Math.PI / 2,
  pedestalHeight: 1.1,
  pedestalWidth: 1.1,
  trophyHeight: 2.2,
  archX: 1.35,
  archRadius: 3.5,
  archHeight: 5.5,
  archDepth: 0.35,
  playerX: 4.4,
  playerHeight: 2.1,
  flagWidth: 2.4,
  flagHeight: 1.5,
  flagPoleHeight: 3.25,
} as const;
/** Fixed artistic approximation of west/north-west sun at 16h (not an ephemeris). */
export const AFTERNOON = { hour: 16, sun: [-150, 90, -90] } as const;
export const STRUCTURE = { boxes: 64, boxWidth: 6.5, boxDepth: 3, trusses: 48 } as const;
export const PRESS = { x: -91, y: 40, length: 44, height: 4, depth: 7 } as const;
export const ACCESS = { firstRow: 8, lastRow: 12, halfSpan: 0.6, playerHalfWidth: 2.5, playerLastRow: 5 } as const;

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

export const ROOF = { innerOffset: -3, innerX: 48, innerZ: 66, innerY: 43.5, outerRadius: 132, outerY: 51 } as const;

/** True ellipse, independent from the pitch-clearance shape of the seating bowl. */
export function roofOpening(theta: number): [number, number] {
  return [ROOF.innerX * Math.cos(theta), ROOF.innerZ * Math.sin(theta)];
}

/** Radial tensioned membrane panel, continuous at every seam. */
export function roofSurface(theta: number, s: number): Vec3 {
  const [x, z] = roofOpening(theta);
  const panel = (theta / (Math.PI * 2)) * STRUCTURE.trusses;
  const across = Math.sin((panel - Math.floor(panel)) * Math.PI);
  return [x + (ROOF.outerRadius * Math.cos(theta) - x) * s,
    ROOF.innerY + (ROOF.outerY - ROOF.innerY) * s - Math.sin(s * Math.PI) * (0.9 + across * 0.7),
    z + (ROOF.outerRadius * Math.sin(theta) - z) * s];
}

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

/** Ground point at angle theta, d metres outside the bowl's inner edge. */
export function ringPoint(theta: number, d: number): [x: number, z: number] {
  const cx = Math.cos(theta);
  const cz = Math.sin(theta);
  const ax = Math.abs(cx);
  const az = Math.abs(cz);
  const a = BOWL.a + d;
  const b = BOWL.b + d;
  const r = Math.max(0.05, BOWL.cornerRadius + d);
  let distance = Math.min(a / Math.max(ax, 1e-12), b / Math.max(az, 1e-12));
  if (distance * ax > a - r && distance * az > b - r) {
    const dot = ax * (a - r) + az * (b - r);
    const c = (a - r) ** 2 + (b - r) ** 2 - r ** 2;
    distance = dot + Math.sqrt(Math.max(0, dot * dot - c));
  }
  return [distance * cx, distance * cz];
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

// ---------------------------------------------------------------------------------------
// Ring polygon, seats, aisles and handrails
// ---------------------------------------------------------------------------------------

const TAU = Math.PI * 2;

/** The rings are drawn as a polygon with this many sides; seats sit on the same polygon. */
export const RING_SEGMENTS = 192;

/** Polygon vertex at the middle of each side. A sector spans 24 vertices to each side of it. */
export const SIDE_VERTEX: Record<Side, number> = { leste: 0, sul: 48, oeste: 96, norte: 144 };
export const SECTOR_HALF_SPAN = RING_SEGMENTS / 8;

/** Aisles (stairs) per side; they start on the sector borders, so no aisle crosses a camera seat. */
export const AISLES_PER_SIDE = 9;
const AISLE_STEP = (SECTOR_HALF_SPAN * 2) / AISLES_PER_SIDE;

export function accessOpening(tier: Tier, row: number, vertex: number): boolean {
  const nearest = Math.round((vertex - SECTOR_HALF_SPAN) / (AISLE_STEP * 3));
  const centre = SECTOR_HALF_SPAN + nearest * AISLE_STEP * 3;
  const vomitory = row >= ACCESS.firstRow && row <= ACCESS.lastRow && Math.abs(vertex - centre) <= ACCESS.halfSpan;
  const westDistance = Math.abs((((vertex - SIDE_VERTEX.oeste + RING_SEGMENTS / 2) % RING_SEGMENTS) + RING_SEGMENTS) % RING_SEGMENTS - RING_SEGMENTS / 2);
  return vomitory || (tier === "inferior" && row <= ACCESS.playerLastRow && westDistance < 1.25);
}

export function accessCentres(): number[] {
  return Array.from({ length: 12 }, (_, i) => SECTOR_HALF_SPAN + i * AISLE_STEP * 3);
}

/** Four diagonal lower-bowl vomitories next to the corner flags. */
export const CORNER_ACCESS_VERTICES = [24, 72, 120, 168] as const;

export const SEAT = { pitch: 0.56, aisleWidth: 1.4, rowOffset: 0.62 } as const;

/** Level big screens hanging from the roof's inner ring behind each goal. */
export const SCREEN = { x: 0, z: ROOF.innerZ + 0.8, y: 38.6, width: 21, height: 8.6, yaw: 0 } as const;

export function ringVertex(i: number, d: number): [x: number, z: number] {
  return ringPoint((i / RING_SEGMENTS) * TAU, d);
}

/** Point of the ring polygon at fractional vertex `t`, with the unit tangent (growing t). */
export function ringAt(t: number, d: number): { x: number; z: number; tx: number; tz: number } {
  const i = Math.floor(t);
  const f = t - i;
  const [x0, z0] = ringVertex(i, d);
  const [x1, z1] = ringVertex(i + 1, d);
  const len = Math.hypot(x1 - x0, z1 - z0) || 1;
  return { x: x0 + (x1 - x0) * f, z: z0 + (z1 - z0) * f, tx: (x1 - x0) / len, tz: (z1 - z0) / len };
}

/** Length of the ring polygon up to each vertex, `d` metres outside the bowl edge. */
export function ringLengths(d: number): Float32Array {
  const out = new Float32Array(RING_SEGMENTS + 1);
  let [px, pz] = ringVertex(0, d);
  for (let i = 1; i <= RING_SEGMENTS; i++) {
    const [x, z] = ringVertex(i, d);
    out[i] = out[i - 1]! + Math.hypot(x - px, z - pz);
    px = x;
    pz = z;
  }
  return out;
}

/** Vertex range [from, to] of a side's sector. */
export function sectorSpan(side: Side): [from: number, to: number] {
  const c = SIDE_VERTEX[side];
  return [c - SECTOR_HALF_SPAN, c + SECTOR_HALF_SPAN];
}

/** Every seat of a sector as [x, y, z, yaw] (yaw turns the seat to face the pitch). */
export function sectorSeats(sector: Pick<Sector, "tier" | "side">): Float32Array {
  const shape = TIER_SHAPES[sector.tier];
  const [from] = sectorSpan(sector.side);
  const out: number[] = [];
  for (let r = 0; r < shape.rows; r++) {
    const d = shape.d0 + (r + SEAT.rowOffset) * shape.depth;
    const y = shape.y0 + r * shape.rise;
    for (let b = 0; b < AISLES_PER_SIDE; b++) {
      const t0 = from + b * AISLE_STEP;
      const t1 = t0 + AISLE_STEP;
      // The block of seats between two aisles follows the polygon's edges.
      const ts = [t0];
      for (let i = Math.floor(t0 + 1e-6) + 1; i < t1 - 1e-6; i++) ts.push(i);
      ts.push(t1);
      const pts = ts.map((t): [number, number] => {
        const p = ringAt(t, d);
        return [p.x, p.z];
      });
      const cum = [0];
      for (let i = 1; i < pts.length; i++) {
        cum.push(
          cum[i - 1]! + Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]),
        );
      }
      const total = cum[cum.length - 1]!;
      const n = Math.floor((total - SEAT.aisleWidth) / SEAT.pitch);
      const start = (total - n * SEAT.pitch) / 2;
      let j = 1;
      for (let k = 0; k < n; k++) {
        const s = start + (k + 0.5) * SEAT.pitch;
        while (j < cum.length - 1 && cum[j]! < s) j++;
        const a = pts[j - 1]!;
        const c = pts[j]!;
        const seg = cum[j]! - cum[j - 1]! || 1;
        const f = (s - cum[j - 1]!) / seg;
        const tx = (c[0] - a[0]) / seg;
        const tz = (c[1] - a[1]) / seg;
        const vertex = (ts[j - 1] ?? t0) + ((ts[j] ?? t1) - (ts[j - 1] ?? t0)) * f;
        if (accessOpening(sector.tier, r, vertex)) continue;
        out.push(a[0] + (c[0] - a[0]) * f, y, a[1] + (c[1] - a[1]) * f, Math.atan2(-tz, tx));
      }
    }
  }
  return new Float32Array(out);
}

/** Handrails on the aisle stairs of a ring: [x0, y0, z0, x1, y1, z1] per rail, at step level. */
export function aisleRails(tier: Tier): Float32Array {
  const shape = TIER_SHAPES[tier];
  const out: number[] = [];
  const runs: [number, number][] = [
    [1, 8],
    [11, 18],
    [21, 28],
  ];
  for (let a = 0; a < AISLES_PER_SIDE * 4; a++) {
    const t = SECTOR_HALF_SPAN + a * AISLE_STEP;
    for (const [ra, rb] of runs) {
      const p0 = ringAt(t, shape.d0 + (ra + 0.5) * shape.depth);
      const p1 = ringAt(t, shape.d0 + (rb + 0.5) * shape.depth);
      out.push(p0.x, shape.y0 + ra * shape.rise, p0.z, p1.x, shape.y0 + rb * shape.rise, p1.z);
    }
  }
  return new Float32Array(out);
}

// ---------------------------------------------------------------------------------------
// Where things are, for the camera
// ---------------------------------------------------------------------------------------

/** How far outside the bowl's inner edge a ground point is (negative: over the pitch). */
export function ringDistance(x: number, z: number): number {
  const qx = Math.abs(x) - (BOWL.a - BOWL.cornerRadius);
  const qz = Math.abs(z) - (BOWL.b - BOWL.cornerRadius);
  return (
    Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - BOWL.cornerRadius
  );
}

/** Height of the stands' floor at a ground point (0 over the pitch). */
export function standHeight(x: number, z: number): number {
  const d = ringDistance(x, z);
  if (d < 0) return 0;
  const lower = TIER_SHAPES.inferior;
  const upper = TIER_SHAPES.superior;
  const lowerBack = tierBack("inferior");
  const upperBack = tierBack("superior");
  if (d >= upperBack.d) return upperBack.y + 1.3;
  if (d >= upper.d0) return upper.y0 + Math.floor((d - upper.d0) / upper.depth) * upper.rise;
  if (d >= lowerBack.d) return lowerBack.y;
  return lower.y0 + Math.floor(d / lower.depth) * lower.rise;
}

/** True where the roof (not its opening over the pitch) is overhead. */
export function underRoof(x: number, z: number): boolean {
  return (x / ROOF.innerX) ** 2 + (z / ROOF.innerZ) ** 2 > 1;
}

// ---------------------------------------------------------------------------------------
// Aerial view and camera flights
// ---------------------------------------------------------------------------------------

export const SEAT_FOV = 72;
/** Top-down view of the whole stadium: lens and the half sizes that must fit on screen. */
export const AERIAL = { fov: 50, halfX: 102, halfZ: 122, top: 45 } as const;

/** Camera position of the top-down view. `bottomInset` is the share of the screen's height
 *  covered by the floating card; the stadium is centred in what is left. */
export function aerialPosition(aspect: number, bottomInset = 0): Vec3 {
  const tan = Math.tan((AERIAL.fov * Math.PI) / 360);
  const free = 1 - bottomInset;
  const h = Math.max(AERIAL.halfZ / (tan * free), AERIAL.halfX / (tan * aspect)) + AERIAL.top;
  return [0, Math.round(h * 100) / 100, Math.round(bottomInset * h * tan * 100) / 100];
}

/** 0 at seat height, 1 high above the stadium: drives the lens, the roof fade and the labels. */
export function aerialBlend(y: number, from = 55, to = 150): number {
  const t = Math.min(1, Math.max(0, (y - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

/** Bézier flight path: any number of control points, first and last are the two ends. */
export type Path = readonly Vec3[];

export function pathPoint(path: Path, t: number): Vec3 {
  const pts = path.map((p) => [p[0], p[1], p[2]]);
  for (let n = pts.length - 1; n > 0; n--) {
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) pts[i]![k] = pts[i]![k]! * (1 - t) + pts[i + 1]![k]! * t;
    }
  }
  return [pts[0]![0]!, pts[0]![1]!, pts[0]![2]!];
}

/** Shape of the dive: how far towards the seat each control point sits, and how high. */
export const DIVE = {
  pullA: 0,
  yA: 70,
  pullB: 0.12,
  yB: 14,
  pullC: 0.5,
  yCScale: 0.78,
  yCLift: 2.5,
} as const;

/** Dive from above into a seat: drops through the roof's opening over the pitch, then glides
 *  in low over the grass and rises into the stand, under the roof and the big screens. */
export function divePath(from: Vec3, seat: Vec3): Path {
  return [
    from,
    [seat[0] * DIVE.pullA, DIVE.yA, seat[2] * DIVE.pullA],
    [seat[0] * DIVE.pullB, DIVE.yB, seat[2] * DIVE.pullB],
    [seat[0] * DIVE.pullC, seat[1] * DIVE.yCScale + DIVE.yCLift, seat[2] * DIVE.pullC],
    seat,
  ];
}

/** Flight between two seats, over the pitch (same curve as `flightControl`). */
export function hopPath(from: Vec3, to: Vec3): Path {
  const c = flightControl(from, to);
  const third = (p: Vec3): Vec3 => [
    p[0] + ((c[0] - p[0]) * 2) / 3,
    p[1] + ((c[1] - p[1]) * 2) / 3,
    p[2] + ((c[2] - p[2]) * 2) / 3,
  ];
  return [from, third(from), third(to), to];
}

export function reversePath(path: Path): Path {
  return [...path].reverse();
}
