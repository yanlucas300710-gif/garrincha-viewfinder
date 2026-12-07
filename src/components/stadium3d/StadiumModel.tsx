import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";

import {
  BOWL,
  BOXES,
  PITCH,
  ROOF,
  TIER_SHAPES,
  ringPoint,
  tierBack,
  type TierShape,
} from "@/lib/stadium-geometry";

// The scene's palette, taken from the reference photos: red seats, pale concrete,
// white roof. Three.js materials take literal colours, not CSS tokens.
const COLORS = {
  seat: "#c9202b",
  seatDark: "#9f1620",
  seatGap: "#7d1018",
  concrete: "#c9c8c1",
  concreteDark: "#8d9093",
  white: "#f1efe9",
  glass: "#16283f",
  steel: "#9aa3ad",
  grassA: "#3f8f3a",
  grassB: "#48a043",
  surround: "#2f7a35",
  line: "#f4f7f2",
  navy: "#0b1a3f",
  gold: "#f2c230",
} as const;

const SEGMENTS = 192;
const TAU = Math.PI * 2;

type ProfilePoint = { d: number; y: number; v: number };
type Edge = readonly [ProfilePoint, ProfilePoint];
type PointFn = (theta: number, d: number) => [number, number];

/** Sweeps profile edges around the stadium; one flat quad per edge and segment. */
function sweep(edges: readonly Edge[], uRepeat: number, pointFn: PointFn = ringPoint) {
  const positions = new Float32Array(edges.length * SEGMENTS * 18);
  const uvs = new Float32Array(edges.length * SEGMENTS * 12);
  let p = 0;
  let q = 0;
  const put = (x: number, y: number, z: number, u: number, v: number) => {
    positions[p++] = x;
    positions[p++] = y;
    positions[p++] = z;
    uvs[q++] = u;
    uvs[q++] = v;
  };
  for (let i = 0; i < SEGMENTS; i++) {
    const t0 = (i / SEGMENTS) * TAU;
    const t1 = ((i + 1) / SEGMENTS) * TAU;
    const u0 = (i / SEGMENTS) * uRepeat;
    const u1 = ((i + 1) / SEGMENTS) * uRepeat;
    for (const [a, b] of edges) {
      const [ax0, az0] = pointFn(t0, a.d);
      const [bx0, bz0] = pointFn(t0, b.d);
      const [ax1, az1] = pointFn(t1, a.d);
      const [bx1, bz1] = pointFn(t1, b.d);
      put(ax0, a.y, az0, u0, a.v);
      put(bx0, b.y, bz0, u0, b.v);
      put(bx1, b.y, bz1, u1, b.v);
      put(ax0, a.y, az0, u0, a.v);
      put(bx1, b.y, bz1, u1, b.v);
      put(ax1, a.y, az1, u1, a.v);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  return geometry;
}

/** Stepped rows: each row is a riser (seat fronts) and a tread (seats seen from above). */
function tierEdges(t: TierShape): Edge[] {
  const edges: Edge[] = [];
  for (let r = 0; r < t.rows; r++) {
    const d = t.d0 + r * t.depth;
    const y = t.y0 + r * t.rise;
    edges.push([
      { d, y: y - t.rise, v: r },
      { d, y, v: r + 0.5 },
    ]);
    edges.push([
      { d, y, v: r + 0.5 },
      { d: d + t.depth, y, v: r + 1 },
    ]);
  }
  return edges;
}

function flat(d0: number, y0: number, d1: number, y1: number): Edge {
  return [
    { d: d0, y: y0, v: 0 },
    { d: d1, y: y1, v: 1 },
  ];
}

/** Roof surface: from the oval opening over the pitch out to the circular outer ring. */
const roofPoint: PointFn = (theta, s) => {
  const [ix, iz] = ringPoint(theta, ROOF.innerOffset);
  const phi = Math.atan2(iz, ix);
  const ox = ROOF.outerRadius * Math.cos(phi);
  const oz = ROOF.outerRadius * Math.sin(phi);
  return [ix + (ox - ix) * s, iz + (oz - iz) * s];
};

const circlePoint: PointFn = (theta, r) => [r * Math.cos(theta), r * Math.sin(theta)];

function canvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
  repeat = true,
) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) draw(ctx);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  if (repeat) {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
  }
  return texture;
}

/** One block of seats between two aisles. Top half: treads; bottom half: risers. */
function seatTexture() {
  const texture = canvasTexture(512, 256, (ctx) => {
    ctx.scale(4, 4);
    ctx.fillStyle = COLORS.seat;
    ctx.fillRect(0, 0, 128, 32);
    ctx.fillStyle = COLORS.seatDark;
    ctx.fillRect(0, 32, 128, 32);
    for (let x = 10; x < 128; x += 8) {
      ctx.fillStyle = COLORS.seatGap;
      ctx.fillRect(x, 0, 1.5, 64);
      ctx.fillStyle = "#e23641";
      ctx.fillRect(x + 2.5, 36, 5, 22);
    }
    ctx.fillStyle = COLORS.concreteDark;
    ctx.fillRect(10, 0, 118, 6);
    // Aisle
    ctx.fillStyle = COLORS.concrete;
    ctx.fillRect(0, 0, 10, 64);
    ctx.fillStyle = "#a9a9a3";
    ctx.fillRect(0, 30, 10, 3);
  });
  // Half a block of offset keeps the aisles off the axes, where the camera seats are.
  texture.offset.x = 0.5;
  return texture;
}

function glassTexture() {
  return canvasTexture(64, 64, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, "#24405f");
    g.addColorStop(1, COLORS.glass);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = COLORS.white;
    ctx.fillRect(0, 0, 5, 64);
    ctx.fillStyle = "#f4d98a";
    ctx.fillRect(14, 8, 40, 5);
  });
}

function roofTexture() {
  return canvasTexture(128, 256, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, "#e9e3d6");
    g.addColorStop(1, "#fbf9f4");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 256);
    ctx.strokeStyle = "#a9a59b";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(1.5, 0);
    ctx.lineTo(1.5, 256);
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.strokeStyle = "#c4bfb3";
    for (const y of [40, 96, 152, 208]) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(128, y);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(128, 96);
    ctx.moveTo(128, 96);
    ctx.lineTo(0, 208);
    ctx.stroke();
  });
}

function boardTexture() {
  return canvasTexture(512, 32, (ctx) => {
    ctx.fillStyle = COLORS.navy;
    ctx.fillRect(0, 0, 512, 32);
    ctx.fillStyle = COLORS.gold;
    ctx.font = "bold 20px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("SUPERCOPA REI", 256, 17);
    ctx.fillRect(0, 0, 512, 2);
  });
}

function screenTexture() {
  return canvasTexture(
    512,
    256,
    (ctx) => {
      const g = ctx.createLinearGradient(0, 0, 0, 256);
      g.addColorStop(0, "#13295f");
      g.addColorStop(1, COLORS.navy);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 256);
      ctx.strokeStyle = COLORS.gold;
      ctx.lineWidth = 6;
      ctx.strokeRect(10, 10, 492, 236);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 62px sans-serif";
      ctx.fillText("SUPERCOPA", 256, 100);
      ctx.fillStyle = COLORS.gold;
      ctx.font = "bold 78px sans-serif";
      ctx.fillText("REI", 256, 178);
    },
    false,
  );
}

/** Whole floor inside the bowl: surround, mowing stripes and the pitch markings. */
const FIELD = { halfX: 46, halfZ: 64, pxPerM: 11 } as const;

function fieldTexture() {
  const w = FIELD.halfX * 2 * FIELD.pxPerM;
  const h = FIELD.halfZ * 2 * FIELD.pxPerM;
  return canvasTexture(
    w,
    h,
    (ctx) => {
      const s = FIELD.pxPerM;
      ctx.fillStyle = COLORS.surround;
      ctx.fillRect(0, 0, w, h);
      ctx.translate(w / 2, h / 2);
      const hw = PITCH.halfWidth * s;
      const hl = PITCH.halfLength * s;
      const bands = 20;
      for (let i = 0; i < bands; i++) {
        ctx.fillStyle = i % 2 === 0 ? COLORS.grassA : COLORS.grassB;
        ctx.fillRect(-hw - 3 * s, -hl - 3 * s + (i * (2 * hl + 6 * s)) / bands, 2 * hw + 6 * s, (2 * hl + 6 * s) / bands + 1);
      }
      ctx.strokeStyle = COLORS.line;
      ctx.fillStyle = COLORS.line;
      ctx.lineWidth = 0.28 * s;
      ctx.strokeRect(-hw, -hl, 2 * hw, 2 * hl);
      ctx.beginPath();
      ctx.moveTo(-hw, 0);
      ctx.lineTo(hw, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 9.15 * s, 0, TAU);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 0.35 * s, 0, TAU);
      ctx.fill();
      for (const dir of [-1, 1]) {
        const goalLine = dir * hl;
        ctx.strokeRect(-20.16 * s, Math.min(goalLine, goalLine - dir * 16.5 * s), 40.32 * s, 16.5 * s);
        ctx.strokeRect(-9.16 * s, Math.min(goalLine, goalLine - dir * 5.5 * s), 18.32 * s, 5.5 * s);
        const spot = goalLine - dir * 11 * s;
        ctx.beginPath();
        ctx.arc(0, spot, 0.35 * s, 0, TAU);
        ctx.fill();
        // Penalty arc: the part of the 9.15 m circle outside the box.
        const a = Math.acos(5.5 / 9.15);
        ctx.beginPath();
        if (dir === 1) ctx.arc(0, spot, 9.15 * s, -Math.PI / 2 - a, -Math.PI / 2 + a);
        else ctx.arc(0, spot, 9.15 * s, Math.PI / 2 - a, Math.PI / 2 + a);
        ctx.stroke();
        for (const side of [-1, 1]) {
          ctx.beginPath();
          const start = dir === 1 ? (side === 1 ? Math.PI : -Math.PI / 2) : side === 1 ? Math.PI / 2 : 0;
          ctx.arc(side * hw, goalLine, 1 * s, start, start + Math.PI / 2);
          ctx.stroke();
        }
      }
    },
    false,
  );
}

function Goal({ z }: { z: number }) {
  const dir = Math.sign(z);
  const postH = 2.44;
  const half = 3.66;
  const depth = 2;
  return (
    <group position={[0, 0, z]}>
      {[-half, half].map((x) => (
        <mesh key={x} position={[x, postH / 2, 0]}>
          <cylinderGeometry args={[0.09, 0.09, postH, 8]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
      ))}
      <mesh position={[0, postH, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.09, 0.09, half * 2 + 0.18, 8]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
      <mesh position={[0, postH / 2, dir * depth]}>
        <planeGeometry args={[half * 2, postH]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.28} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <mesh position={[0, postH, (dir * depth) / 2]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[half * 2, depth]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.22} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      {[-half, half].map((x) => (
        <mesh key={`n${x}`} position={[x, postH / 2, (dir * depth) / 2]} rotation={[0, Math.PI / 2, 0]}>
          <planeGeometry args={[depth, postH]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.22} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

/** A big screen hanging from the roof's inner ring behind each goal, showing on both faces. */
function Screen({ z, map }: { z: number; map: THREE.Texture }) {
  return (
    <group position={[0, 38.6, z]}>
      <mesh>
        <boxGeometry args={[21, 8.6, 1]} />
        <meshLambertMaterial color="#2a2e35" />
      </mesh>
      {[1, -1].map((face) => (
        <mesh key={face} position={[0, 0, face * 0.55]} rotation={[0, face === 1 ? 0 : Math.PI, 0]}>
          <planeGeometry args={[19.8, 7.6]} />
          <meshBasicMaterial map={map} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

const PILLARS = 144;
const LIGHTS = 72;

function Instances({
  count,
  place,
  children,
}: {
  count: number;
  place: (i: number, m: THREE.Object3D) => void;
  children: React.ReactNode;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      place(i, dummy);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [count, place]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} frustumCulled={false}>
      {children}
    </instancedMesh>
  );
}

const placePillar = (i: number, m: THREE.Object3D) => {
  const a = (i / PILLARS) * TAU;
  m.position.set(Math.cos(a) * (ROOF.outerRadius - 4), 23.5, Math.sin(a) * (ROOF.outerRadius - 4));
  m.rotation.set(0, 0, 0);
};

const placeLight = (i: number, m: THREE.Object3D) => {
  const a = ((i + 0.5) / LIGHTS) * TAU;
  const [x, z] = ringPoint(a, ROOF.innerOffset + 0.4);
  m.position.set(x, ROOF.innerY - 0.9, z);
  m.rotation.set(0, Math.atan2(x, z), 0);
};

export function StadiumModel() {
  const assets = useMemo(() => {
    const lower = TIER_SHAPES.inferior;
    const upper = TIER_SHAPES.superior;
    const lowerBack = tierBack("inferior");
    const upperBack = tierBack("superior");
    const frontTop = lower.y0 - lower.rise;
    const upperFront = upper.y0 - upper.rise;
    return {
      textures: {
        seats: seatTexture(),
        glass: glassTexture(),
        roof: roofTexture(),
        board: boardTexture(),
        screen: screenTexture(),
        field: fieldTexture(),
      },
      geometries: {
        lower: sweep(tierEdges(lower), 44),
        upper: sweep(tierEdges(upper), 60),
        board: sweep([flat(0, 0, 0, frontTop)], 22),
        // Middle ring: walkway, parapet, slab and the fascia under the upper ring.
        boxesConcrete: sweep(
          [
            flat(lowerBack.d, lowerBack.y, BOXES.d, lowerBack.y),
            flat(BOXES.d, lowerBack.y, BOXES.d, BOXES.glassBottom),
            flat(BOXES.d, BOXES.glassTop, BOXES.d, BOXES.slabTop),
            flat(BOXES.d, BOXES.slabTop, upper.d0, BOXES.slabTop),
            flat(upper.d0, BOXES.slabTop, upper.d0, upperFront),
            flat(upperBack.d, upperBack.y, upperBack.d, upperBack.y + 1.3),
          ],
          1,
        ),
        boxesGlass: sweep([flat(BOXES.d, BOXES.glassBottom, BOXES.d, BOXES.glassTop)], 110),
        roof: sweep([flat(0, ROOF.innerY, 1, ROOF.outerY)], 64, roofPoint),
        innerRing: sweep([flat(0, ROOF.innerY - 1.6, 0, ROOF.innerY + 1.2)], 1, roofPoint),
        outerRing: sweep(
          [
            flat(ROOF.outerRadius - 2, ROOF.outerY - 5, ROOF.outerRadius - 2, ROOF.outerY + 1),
            flat(ROOF.outerRadius - 9, ROOF.outerY - 4.4, ROOF.outerRadius - 2, ROOF.outerY - 5),
          ],
          1,
          circlePoint,
        ),
      },
    };
  }, []);

  useEffect(
    () => () => {
      Object.values(assets.textures).forEach((t) => t.dispose());
      Object.values(assets.geometries).forEach((g) => g.dispose());
    },
    [assets],
  );

  const { textures: tx, geometries: geo } = assets;
  const both = THREE.DoubleSide;

  return (
    <group>
      <hemisphereLight args={["#ffffff", "#8a7f78", 1.55]} />
      <directionalLight position={[60, 140, 40]} intensity={1.5} />

      {/* Ground outside the pitch and the pitch itself */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]}>
        <circleGeometry args={[260, 48]} />
        <meshLambertMaterial color={COLORS.concreteDark} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[FIELD.halfX * 2, FIELD.halfZ * 2]} />
        <meshLambertMaterial map={tx.field} />
      </mesh>
      <Goal z={-PITCH.halfLength} />
      <Goal z={PITCH.halfLength} />

      {/* Anel Inferior, Anel Intermediário (camarotes) e Anel Superior */}
      <mesh geometry={geo.board}>
        <meshBasicMaterial map={tx.board} side={both} toneMapped={false} />
      </mesh>
      <mesh geometry={geo.lower}>
        <meshLambertMaterial map={tx.seats} side={both} />
      </mesh>
      <mesh geometry={geo.boxesConcrete}>
        <meshLambertMaterial color={COLORS.white} side={both} />
      </mesh>
      <mesh geometry={geo.boxesGlass}>
        <meshBasicMaterial map={tx.glass} side={both} />
      </mesh>
      <mesh geometry={geo.upper}>
        <meshLambertMaterial map={tx.seats} side={both} />
      </mesh>

      {/* Colonnade, outer ring and the white roof with its opening over the pitch */}
      <Instances count={PILLARS} place={placePillar}>
        <cylinderGeometry args={[0.75, 0.75, 47, 8]} />
        <meshLambertMaterial color={COLORS.white} />
      </Instances>
      <mesh geometry={geo.outerRing}>
        <meshLambertMaterial color={COLORS.white} side={both} />
      </mesh>
      <mesh geometry={geo.roof}>
        <meshBasicMaterial map={tx.roof} side={both} />
      </mesh>
      <mesh geometry={geo.innerRing}>
        <meshLambertMaterial color={COLORS.steel} side={both} />
      </mesh>
      <Instances count={LIGHTS} place={placeLight}>
        <boxGeometry args={[2.4, 0.7, 0.5]} />
        <meshBasicMaterial color="#fffbe8" toneMapped={false} />
      </Instances>

      <Screen z={-(BOWL.b - 1)} map={tx.screen} />
      <Screen z={BOWL.b - 1} map={tx.screen} />
    </group>
  );
}
