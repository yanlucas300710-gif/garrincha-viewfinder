import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";

import { SECTORS, formatPrice, ledMessages, type Sector, type SectorId } from "@/lib/sectors";
import {
  BOWL,
  BOXES,
  PITCH,
  RING_SEGMENTS,
  ROOF,
  SCREEN,
  SIDE_ANGLE,
  TIER_SHAPES,
  aerialBlend,
  aisleRails,
  ringLengths,
  ringPoint,
  sectorSeats,
  sectorSpan,
  tierBack,
  type TierShape,
} from "@/lib/stadium-geometry";
import {
  COLORS,
  FIELD,
  fieldTexture,
  glassTexture,
  glowTexture,
  labelTexture,
  ledTexture,
  roofTexture,
  screenTexture,
} from "./textures";

const SEGMENTS = RING_SEGMENTS;
const TAU = Math.PI * 2;

// Look of the night scene.
const LED_METRES_PER_SECOND = 5;
const GLOW_OPACITY = 0.2;
const GLOW_RATE = 9;
const RAIL_HEIGHT = 0.95;
/** Faint sky glow on the stands, as seen from a seat. */
const SKY_LIGHT = 0.5;
/** Extra neutral light in the aerial view only, so the sectors and their chairs read from above. */
const AERIAL_LIGHT = 1.7;

export type SceneApi = {
  /** Sector under a point of the canvas (x, y in -1..1), or null. */
  pick: (x: number, y: number) => SectorId | null;
};

type ProfilePoint = { d: number; y: number; v: number };
type Edge = readonly [ProfilePoint, ProfilePoint];
type PointFn = (theta: number, d: number) => [number, number];
type SweepOptions = {
  /** Texture repeats around the ring. With `lengthAt`, u follows the ring's real length there. */
  uRepeat?: number;
  lengthAt?: number;
  pointFn?: PointFn;
  /** Polygon vertices to cover; the whole ring by default. */
  range?: readonly [number, number];
};

/** Sweeps profile edges around the stadium; one flat quad per edge and segment. */
function sweep(edges: readonly Edge[], options: SweepOptions = {}) {
  const { uRepeat = 1, lengthAt, pointFn = ringPoint, range = [0, SEGMENTS] } = options;
  const [first, last] = range;
  const count = last - first;
  const lengths = lengthAt === undefined ? null : ringLengths(lengthAt);
  const uAt = (i: number) => {
    if (!lengths) return (i / SEGMENTS) * uRepeat;
    const wrapped = ((i % SEGMENTS) + SEGMENTS) % SEGMENTS;
    const turns = Math.floor(i / SEGMENTS);
    return (turns + lengths[wrapped]! / lengths[SEGMENTS]!) * uRepeat;
  };
  const positions = new Float32Array(edges.length * count * 18);
  const uvs = new Float32Array(edges.length * count * 12);
  let p = 0;
  let q = 0;
  const put = (x: number, y: number, z: number, u: number, v: number) => {
    positions[p++] = x;
    positions[p++] = y;
    positions[p++] = z;
    uvs[q++] = u;
    uvs[q++] = v;
  };
  for (let i = first; i < last; i++) {
    const t0 = (i / SEGMENTS) * TAU;
    const t1 = ((i + 1) / SEGMENTS) * TAU;
    const u0 = uAt(i);
    const u1 = i + 1 === SEGMENTS && lengths ? uRepeat : uAt(i + 1);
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

/** Stepped rows of concrete: a riser and a tread per row. The seats stand on the treads. */
function tierEdges(t: TierShape): Edge[] {
  const edges: Edge[] = [];
  for (let r = 0; r < t.rows; r++) {
    const d = t.d0 + r * t.depth;
    const y = t.y0 + r * t.rise;
    edges.push([
      { d, y: y - t.rise, v: 0 },
      { d, y, v: 1 },
    ]);
    edges.push([
      { d, y, v: 0 },
      { d: d + t.depth, y, v: 1 },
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

/** One stadium chair facing +z: seat pan and backrest, 10 triangles. */
function seatGeometry() {
  const w = 0.23;
  const quads: [number, number, number][][] = [
    // Pan: top and front edge.
    [
      [-w, 0.42, 0.4],
      [w, 0.42, 0.4],
      [w, 0.42, -0.02],
      [-w, 0.42, -0.02],
    ],
    [
      [-w, 0.3, 0.4],
      [w, 0.3, 0.4],
      [w, 0.42, 0.4],
      [-w, 0.42, 0.4],
    ],
    // Backrest: front, rear and top.
    [
      [-w, 0.42, -0.02],
      [w, 0.42, -0.02],
      [w, 0.88, -0.02],
      [-w, 0.88, -0.02],
    ],
    [
      [w, 0.12, -0.08],
      [-w, 0.12, -0.08],
      [-w, 0.88, -0.08],
      [w, 0.88, -0.08],
    ],
    [
      [-w, 0.88, -0.02],
      [w, 0.88, -0.02],
      [w, 0.88, -0.08],
      [-w, 0.88, -0.08],
    ],
  ];
  const positions: number[] = [];
  for (const [a, b, c, d] of quads) {
    positions.push(...a!, ...b!, ...c!, ...a!, ...c!, ...d!);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(positions), 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** All the chairs of one sector, one instance per chair. */
function Seats({
  sector,
  geometry,
  material,
}: {
  sector: Sector;
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const seats = useMemo(() => sectorSeats(sector), [sector]);
  const count = seats.length / 4;
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    for (let i = 0; i < count; i++) {
      dummy.position.set(seats[i * 4]!, seats[i * 4 + 1]!, seats[i * 4 + 2]!);
      dummy.rotation.set(0, seats[i * 4 + 3]!, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      // Slightly uneven plastic: no two neighbours exactly the same red.
      const shade = 0.82 + ((((i * 2654435761) >>> 0) % 1000) / 1000) * 0.24;
      mesh.setColorAt(i, color.setScalar(shade));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.computeBoundingBox();
  }, [seats, count]);
  return <instancedMesh ref={ref} args={[geometry, material, count]} />;
}

function Instances({
  count,
  place,
  castShadow = false,
  children,
}: {
  count: number;
  place: (i: number, m: THREE.Object3D) => void;
  castShadow?: boolean;
  children: React.ReactNode;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      dummy.position.set(0, 0, 0);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      place(i, dummy);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [count, place]);
  return (
    <instancedMesh
      ref={ref}
      args={[undefined, undefined, count]}
      frustumCulled={false}
      castShadow={castShadow}
    >
      {children}
    </instancedMesh>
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
        <mesh key={x} position={[x, postH / 2, 0]} castShadow>
          <cylinderGeometry args={[0.1, 0.1, postH, 8]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
      ))}
      <mesh position={[0, postH, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.1, 0.1, half * 2 + 0.2, 8]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
      <mesh position={[0, postH / 2, dir * depth]}>
        <planeGeometry args={[half * 2, postH]} />
        <meshBasicMaterial
          color="#ffffff"
          transparent
          opacity={0.2}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
      <mesh position={[0, postH, (dir * depth) / 2]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[half * 2, depth]} />
        <meshBasicMaterial
          color="#ffffff"
          transparent
          opacity={0.16}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
      {[-half, half].map((x) => (
        <mesh
          key={`n${x}`}
          position={[x, postH / 2, (dir * depth) / 2]}
          rotation={[0, Math.PI / 2, 0]}
        >
          <planeGeometry args={[depth, postH]} />
          <meshBasicMaterial
            color="#ffffff"
            transparent
            opacity={0.16}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      ))}
    </group>
  );
}

/** A big screen hanging from the roof's inner ring behind each goal, showing on both faces. */
function Screen({ z, map }: { z: number; map: THREE.Texture }) {
  return (
    <group position={[0, SCREEN.y, z]}>
      <mesh>
        <boxGeometry args={[SCREEN.width, SCREEN.height, 1]} />
        <meshLambertMaterial color="#1a1d24" />
      </mesh>
      {[1, -1].map((face) => (
        <mesh key={face} position={[0, 0, face * 0.55]} rotation={[0, face === 1 ? 0 : Math.PI, 0]}>
          <planeGeometry args={[SCREEN.width - 1.2, SCREEN.height - 1]} />
          <meshBasicMaterial map={map} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

// Two teams lined up 4-4-2, so the floodlights have something to cast shadows from.
const LINEUP: readonly [number, number][] = [
  [0, 49],
  [-23, 36],
  [-8, 38],
  [8, 38],
  [23, 36],
  [-25, 21],
  [-8, 23],
  [8, 23],
  [25, 21],
  [-7, 7],
  [9, 11],
];
const PLAYER_PARTS = { legs: 0.42, shirt: 1.12, head: 1.66 } as const;
const placePlayer =
  (dir: number, part: keyof typeof PLAYER_PARTS) => (i: number, m: THREE.Object3D) => {
    const [x, z] = LINEUP[i]!;
    m.position.set(dir * x, PLAYER_PARTS[part], dir * z);
  };

function Team({
  dir,
  shirt,
  shorts,
  skin,
}: {
  dir: number;
  shirt: string;
  shorts: string;
  skin: string;
}) {
  const place = useMemo(
    () => ({
      legs: placePlayer(dir, "legs"),
      shirt: placePlayer(dir, "shirt"),
      head: placePlayer(dir, "head"),
    }),
    [dir],
  );
  return (
    <>
      <Instances count={LINEUP.length} place={place.legs} castShadow>
        <cylinderGeometry args={[0.15, 0.11, 0.84, 8]} />
        <meshLambertMaterial color={shorts} />
      </Instances>
      <Instances count={LINEUP.length} place={place.shirt} castShadow>
        <capsuleGeometry args={[0.2, 0.34, 3, 8]} />
        <meshLambertMaterial color={shirt} />
      </Instances>
      <Instances count={LINEUP.length} place={place.head} castShadow>
        <sphereGeometry args={[0.13, 8, 6]} />
        <meshLambertMaterial color={skin} />
      </Instances>
    </>
  );
}

const PILLARS = 144;
const LIGHTS = 72;

const placePillar = (i: number, m: THREE.Object3D) => {
  const a = (i / PILLARS) * TAU;
  m.position.set(Math.cos(a) * (ROOF.outerRadius - 4), 23.5, Math.sin(a) * (ROOF.outerRadius - 4));
};

function lightPosition(i: number): [number, number, number] {
  const a = ((i + 0.5) / LIGHTS) * TAU;
  const [x, z] = ringPoint(a, ROOF.innerOffset + 0.4);
  return [x, ROOF.innerY - 0.9, z];
}

const placeLight = (i: number, m: THREE.Object3D) => {
  const [x, y, z] = lightPosition(i);
  m.position.set(x, y, z);
  m.rotation.set(0, Math.atan2(x, z), 0);
};

/** Plane lying on a sector's slope, readable from above with north at the top of the screen. */
function labelMatrix(sector: Sector): THREE.Matrix4 {
  const shape = TIER_SHAPES[sector.tier];
  const back = tierBack(sector.tier);
  const dMid = (shape.d0 + back.d) / 2;
  const yMid = (shape.y0 + back.y) / 2 + 2.2;
  const [x, z] = ringPoint(SIDE_ANGLE[sector.side], dMid);
  const run = back.d - shape.d0;
  const rise = back.y - shape.y0;
  const len = Math.hypot(run, rise);
  const c = run / len;
  const s = rise / len;
  let right: THREE.Vector3;
  let up: THREE.Vector3;
  if (sector.side === "norte") {
    right = new THREE.Vector3(1, 0, 0);
    up = new THREE.Vector3(0, s, -c);
  } else if (sector.side === "sul") {
    right = new THREE.Vector3(1, 0, 0);
    up = new THREE.Vector3(0, -s, -c);
  } else if (sector.side === "leste") {
    right = new THREE.Vector3(0, 0, -1);
    up = new THREE.Vector3(-c, -s, 0);
  } else {
    right = new THREE.Vector3(0, 0, -1);
    up = new THREE.Vector3(-c, s, 0);
  }
  const normal = new THREE.Vector3().crossVectors(right, up);
  return new THREE.Matrix4().makeBasis(right, up, normal).setPosition(x, yMid, z);
}

export function StadiumModel({
  hovered,
  api,
}: {
  /** Sector to light up in the aerial view. */
  hovered: RefObject<SectorId | null>;
  api: RefObject<SceneApi | null>;
}) {
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);

  const assets = useMemo(() => {
    const lower = TIER_SHAPES.inferior;
    const upper = TIER_SHAPES.superior;
    const lowerBack = tierBack("inferior");
    const upperBack = tierBack("superior");
    const frontTop = lower.y0 - lower.rise;
    const upperFront = upper.y0 - upper.rise;
    const messages = ledMessages();
    const ribbon = (message: string, d: number, y0: number, y1: number) => {
      const { texture, aspect } = ledTexture(message);
      const metres = aspect * (y1 - y0);
      const total = ringLengths(d)[SEGMENTS]!;
      const repeat = Math.max(1, Math.round(total / metres));
      return {
        texture,
        geometry: sweep([flat(d, y0, d, y1)], { uRepeat: repeat, lengthAt: d }),
        // Texture offset per second for the text to run at the same speed on every ring.
        speed: (LED_METRES_PER_SECOND * repeat) / total,
      };
    };
    const rails = [aisleRails("inferior"), aisleRails("superior")];
    const railCount = (rails[0]!.length + rails[1]!.length) / 6;
    const rail = (i: number) => {
      const half = rails[0]!.length / 6;
      const data = i < half ? rails[0]! : rails[1]!;
      const o = (i < half ? i : i - half) * 6;
      return {
        from: new THREE.Vector3(data[o]!, data[o + 1]!, data[o + 2]!),
        to: new THREE.Vector3(data[o + 3]!, data[o + 4]!, data[o + 5]!),
      };
    };
    const lightSpots = new Float32Array(LIGHTS * 3);
    for (let i = 0; i < LIGHTS; i++) lightSpots.set(lightPosition(i), i * 3);
    const halos = new THREE.BufferGeometry();
    halos.setAttribute("position", new THREE.BufferAttribute(lightSpots, 3));
    const starSpots = new Float32Array(500 * 3);
    let seed = 11;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let i = 0; i < 500; i++) {
      const a = rnd() * TAU;
      const e = 0.12 + rnd() * 1.4;
      starSpots.set(
        [Math.cos(a) * Math.cos(e) * 1000, Math.sin(e) * 1000, Math.sin(a) * Math.cos(e) * 1000],
        i * 3,
      );
    }
    const stars = new THREE.BufferGeometry();
    stars.setAttribute("position", new THREE.BufferAttribute(starSpots, 3));

    return {
      railCount,
      placeBar: (i: number, m: THREE.Object3D) => {
        const { from, to } = rail(i);
        m.position.copy(from).add(to).multiplyScalar(0.5);
        m.position.y += RAIL_HEIGHT;
        m.lookAt(to.x, to.y + RAIL_HEIGHT, to.z);
        m.scale.set(1, 1, from.distanceTo(to));
      },
      placePost: (i: number, m: THREE.Object3D) => {
        const { from, to } = rail(i >> 1);
        m.position.copy(i % 2 === 0 ? from : to);
        m.position.y += RAIL_HEIGHT / 2;
      },
      ribbons: [
        ribbon(messages.inferior, 0, 0, frontTop),
        ribbon(messages.camarotes, BOXES.d, lowerBack.y, BOXES.glassBottom),
        ribbon(messages.superior, upper.d0, BOXES.slabTop, upperFront),
      ],
      sectors: SECTORS.map((sector) => {
        const shape = TIER_SHAPES[sector.tier];
        const back = tierBack(sector.tier);
        return {
          sector,
          label: labelTexture(sector.name, formatPrice(sector.price)),
          labelMatrix: labelMatrix(sector),
          // Band floating just above the chairs: lights up on hover and takes the taps.
          glow: sweep([flat(shape.d0 + 0.3, shape.y0 + 1.1, back.d - 0.3, back.y + 1.1)], {
            range: sectorSpan(sector.side),
          }),
        };
      }),
      textures: {
        glass: glassTexture(),
        roof: roofTexture(),
        screen: screenTexture(),
        field: fieldTexture(),
        glow: glowTexture(),
      },
      geometries: {
        seat: seatGeometry(),
        halos,
        stars,
        lower: sweep(tierEdges(lower)),
        upper: sweep(tierEdges(upper)),
        // Middle ring: walkway, slab and the wall behind the upper ring.
        boxesConcrete: sweep([
          flat(lowerBack.d, lowerBack.y, BOXES.d, lowerBack.y),
          flat(BOXES.d, BOXES.glassTop, BOXES.d, BOXES.slabTop),
          flat(BOXES.d, BOXES.slabTop, upper.d0, BOXES.slabTop),
          flat(upperBack.d, upperBack.y, upperBack.d, upperBack.y + 1.3),
        ]),
        boxesGlass: sweep([flat(BOXES.d, BOXES.glassBottom, BOXES.d, BOXES.glassTop)], {
          uRepeat: 110,
        }),
        // Metal guard rails along the front of each ring.
        guards: sweep([
          flat(upper.d0, upperFront + 0.72, upper.d0, upperFront + 0.8),
          flat(upper.d0, upperFront + 0.36, upper.d0, upperFront + 0.4),
          flat(0.05, frontTop + 0.5, 0.05, frontTop + 0.56),
        ]),
        roof: sweep([flat(0, ROOF.innerY, 1, ROOF.outerY)], { uRepeat: 64, pointFn: roofPoint }),
        innerRing: sweep([flat(0, ROOF.innerY - 1.6, 0, ROOF.innerY + 1.2)], {
          pointFn: roofPoint,
        }),
        outerRing: sweep(
          [
            flat(ROOF.outerRadius - 2, ROOF.outerY - 5, ROOF.outerRadius - 2, ROOF.outerY + 1),
            flat(ROOF.outerRadius - 9, ROOF.outerY - 4.4, ROOF.outerRadius - 2, ROOF.outerY - 5),
          ],
          { pointFn: circlePoint },
        ),
      },
    };
  }, []);

  const materials = useMemo(
    () => ({
      seat: new THREE.MeshLambertMaterial({ color: COLORS.seat }),
      roof: new THREE.MeshBasicMaterial({
        map: assets.textures.roof,
        color: "#59627f",
        side: THREE.DoubleSide,
        transparent: true,
      }),
      glows: assets.sectors.map(
        () =>
          new THREE.MeshBasicMaterial({
            color: COLORS.gold,
            transparent: true,
            opacity: 0,
            depthWrite: false,
            side: THREE.DoubleSide,
            blending: THREE.AdditiveBlending,
            toneMapped: false,
          }),
      ),
      labels: assets.sectors.map(
        (s) =>
          new THREE.MeshBasicMaterial({
            map: s.label,
            transparent: true,
            depthWrite: false,
            depthTest: false,
            toneMapped: false,
          }),
      ),
    }),
    [assets],
  );

  useEffect(
    () => () => {
      Object.values(assets.textures).forEach((t) => t.dispose());
      Object.values(assets.geometries).forEach((g) => g.dispose());
      assets.ribbons.forEach((r) => {
        r.texture.dispose();
        r.geometry.dispose();
      });
      assets.sectors.forEach((s) => {
        s.label.dispose();
        s.glow.dispose();
      });
      materials.seat.dispose();
      materials.roof.dispose();
      [...materials.glows, ...materials.labels].forEach((m) => m.dispose());
    },
    [assets, materials],
  );

  // Nothing that casts a shadow moves: render the shadow maps once.
  useEffect(() => {
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
    invalidate();
  }, [gl, invalidate]);

  const glowGroup = useRef<THREE.Group>(null);
  const labelGroup = useRef<THREE.Group>(null);
  const roofMesh = useRef<THREE.Mesh>(null);
  const aerialLight = useRef<THREE.AmbientLight>(null);

  useEffect(() => {
    const raycaster = new THREE.Raycaster();
    const point = new THREE.Vector2();
    api.current = {
      pick: (x, y) => {
        const group = glowGroup.current;
        if (!group) return null;
        point.set(x, y);
        raycaster.setFromCamera(point, camera);
        const hit = raycaster.intersectObjects(group.children, false)[0];
        return (hit?.object.userData["sector"] as SectorId | undefined) ?? null;
      },
    };
    return () => {
      api.current = null;
    };
  }, [api, camera]);

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.1);
    const high = aerialBlend(state.camera.position.y);

    // The roof fades away from above, so the aerial view shows the stands under it.
    materials.roof.opacity = 1 - high;
    materials.roof.depthWrite = high < 0.02;
    if (roofMesh.current) roofMesh.current.visible = high < 0.98;
    if (labelGroup.current) labelGroup.current.visible = high > 0.02;
    for (const m of materials.labels) m.opacity = high;
    if (aerialLight.current) aerialLight.current.intensity = AERIAL_LIGHT * high;

    const seconds = performance.now() / 1000;
    for (const r of assets.ribbons) r.texture.offset.x = (seconds * r.speed) % 1;

    let fading = false;
    const k = 1 - Math.exp(-GLOW_RATE * delta);
    assets.sectors.forEach((s, i) => {
      const m = materials.glows[i]!;
      const target = hovered.current === s.sector.id ? GLOW_OPACITY * high : 0;
      m.opacity += (target - m.opacity) * k;
      if (Math.abs(target - m.opacity) < 0.004) m.opacity = target;
      else fading = true;
    });
    if (fading) state.invalidate();
  });

  const { textures: tx, geometries: geo } = assets;
  const both = THREE.DoubleSide;
  // The floodlights reach across the pitch and fade out before the far stands.
  const spot = { angle: 0.9, penumbra: 0.7, decay: 0, distance: 132, color: "#f1f5ff" } as const;

  return (
    <group>
      {/* Night: a faint sky glow, four banks of floodlights on the pitch and the light it bounces back. */}
      <hemisphereLight args={["#3d4f8c", "#0a0c14", SKY_LIGHT]} />
      <ambientLight ref={aerialLight} color="#ffeee6" intensity={0} />
      <spotLight
        position={[40, ROOF.innerY - 1.5, -58]}
        intensity={2.3}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-near={15}
        shadow-camera-far={220}
        shadow-bias={-0.0006}
        {...spot}
      />
      <spotLight
        position={[-40, ROOF.innerY - 1.5, 58]}
        intensity={2.3}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-near={15}
        shadow-camera-far={220}
        shadow-bias={-0.0006}
        {...spot}
      />
      <spotLight position={[-40, ROOF.innerY - 1.5, -58]} intensity={1.2} {...spot} />
      <spotLight position={[40, ROOF.innerY - 1.5, 58]} intensity={1.2} {...spot} />
      <pointLight position={[0, 9, 0]} color="#cfe9c2" intensity={0.45} decay={0} />

      <points geometry={geo.stars}>
        <pointsMaterial color="#cfd8ff" size={2} sizeAttenuation={false} fog={false} />
      </points>

      {/* Ground outside the pitch and the pitch itself */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]}>
        <circleGeometry args={[320, 48]} />
        <meshLambertMaterial color="#2a2d36" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[FIELD.halfX * 2, FIELD.halfZ * 2]} />
        <meshStandardMaterial map={tx.field} roughness={0.92} metalness={0} />
      </mesh>
      <Goal z={-PITCH.halfLength} />
      <Goal z={PITCH.halfLength} />

      <Team dir={-1} shirt="#f4f4f4" shorts="#1b2a6b" skin="#b98a66" />
      <Team dir={1} shirt="#e0b422" shorts="#14532d" skin="#8a5d40" />

      {/* Stepped concrete of the two rings and the chairs standing on it */}
      <mesh geometry={geo.lower}>
        <meshLambertMaterial color={COLORS.concrete} side={both} />
      </mesh>
      <mesh geometry={geo.upper}>
        <meshLambertMaterial color={COLORS.concrete} side={both} />
      </mesh>
      {assets.sectors.map((s) => (
        <Seats key={s.sector.id} sector={s.sector} geometry={geo.seat} material={materials.seat} />
      ))}

      {/* Handrails on the aisle stairs and guard rails at the front of each ring */}
      <Instances count={assets.railCount} place={assets.placeBar}>
        <boxGeometry args={[0.06, 0.06, 1]} />
        <meshPhongMaterial color={COLORS.steel} specular="#ffffff" shininess={90} />
      </Instances>
      <Instances count={assets.railCount * 2} place={assets.placePost}>
        <boxGeometry args={[0.06, RAIL_HEIGHT, 0.06]} />
        <meshPhongMaterial color={COLORS.steel} specular="#ffffff" shininess={90} />
      </Instances>
      <mesh geometry={geo.guards}>
        <meshBasicMaterial color="#aeb7c4" side={both} />
      </mesh>

      {/* Middle ring (boxes) */}
      <mesh geometry={geo.boxesConcrete}>
        <meshLambertMaterial color={COLORS.concreteLight} side={both} />
      </mesh>
      <mesh geometry={geo.boxesGlass}>
        <meshBasicMaterial map={tx.glass} side={both} />
      </mesh>

      {/* LED ribbons between the rings, text running */}
      {assets.ribbons.map((r, i) => (
        <mesh key={i} geometry={r.geometry}>
          <meshBasicMaterial map={r.texture} side={THREE.BackSide} toneMapped={false} />
        </mesh>
      ))}

      {/* Colonnade, outer ring and the roof with its opening over the pitch */}
      <Instances count={PILLARS} place={placePillar}>
        <cylinderGeometry args={[0.75, 0.75, 47, 8]} />
        <meshLambertMaterial color={COLORS.white} />
      </Instances>
      <mesh geometry={geo.outerRing}>
        <meshLambertMaterial color={COLORS.white} side={both} />
      </mesh>
      <mesh ref={roofMesh} geometry={geo.roof} material={materials.roof} renderOrder={2} />
      <mesh geometry={geo.innerRing}>
        <meshLambertMaterial color="#7d8696" side={both} />
      </mesh>
      <Instances count={LIGHTS} place={placeLight}>
        <boxGeometry args={[2.4, 0.7, 0.5]} />
        <meshBasicMaterial color="#fffdf2" toneMapped={false} />
      </Instances>
      <points geometry={geo.halos} renderOrder={3}>
        <pointsMaterial
          map={tx.glow}
          color="#fff6dc"
          size={6}
          sizeAttenuation
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </points>

      <Screen z={-SCREEN.z} map={tx.screen} />
      <Screen z={SCREEN.z} map={tx.screen} />

      {/* Aerial view: each sector's glow (also the tap target) and its name and price */}
      <group ref={glowGroup}>
        {assets.sectors.map((s, i) => (
          <mesh
            key={s.sector.id}
            geometry={s.glow}
            material={materials.glows[i]!}
            userData={{ sector: s.sector.id }}
            renderOrder={4}
          />
        ))}
      </group>
      <group ref={labelGroup}>
        {assets.sectors.map((s, i) => (
          <mesh
            key={s.sector.id}
            matrix={s.labelMatrix}
            matrixAutoUpdate={false}
            material={materials.labels[i]!}
            renderOrder={5}
          >
            <planeGeometry
              args={[
                s.sector.tier === "superior" ? 52 : 46,
                s.sector.tier === "superior" ? 16.25 : 14.4,
              ]}
            />
          </mesh>
        ))}
      </group>
    </group>
  );
}
