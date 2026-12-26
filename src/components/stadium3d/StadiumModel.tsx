import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import {
  AccessTunnels,
  AfternoonClouds,
  ArchitectureDetails,
  Dugouts,
  OpeningCeremony,
  PerimeterBoards,
  roofMembrane,
} from "./StadiumDetails";

import { SECTORS, formatPrice, ledMessages, type Sector, type SectorId } from "@/lib/sectors";
import {
  AFTERNOON,
  BOXES,
  PITCH,
  RING_SEGMENTS,
  ROOF,
  SCREEN,
  SIDE_ANGLE,
  TIER_SHAPES,
  roofOpening,
  accessOpening,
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
  labelTexture,
  ledTexture,
  roofTexture,
  microSurface,
  turfMaps,
  screenTexture,
} from "./textures";

const SEGMENTS = RING_SEGMENTS;
const TAU = Math.PI * 2;

// Daylight scene; LED messages and sector picking stay independent of lighting.
const LED_METRES_PER_SECOND = 5;
const GLOW_OPACITY = 0.2;
const GLOW_RATE = 9;
const RAIL_HEIGHT = 0.95;
/** Faint sky glow on the stands, as seen from a seat. */
const SKY_LIGHT = 1.1;
/** Extra neutral light in the aerial view only, so the sectors and their chairs read from above. */
const AERIAL_LIGHT = 0.15;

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
  tier?: "inferior" | "superior";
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
    for (const [edgeIndex, [a, b]] of edges.entries()) {
      if (options.tier && accessOpening(options.tier, Math.floor(edgeIndex / 2), i + 0.5)) continue;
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
  geometry.setAttribute("position", new THREE.BufferAttribute(positions.slice(0, p), 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs.slice(0, q), 2));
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
  const [ix, iz] = roofOpening(theta);
  return [ix + (ROOF.outerRadius * Math.cos(theta) - ix) * s,
    iz + (ROOF.outerRadius * Math.sin(theta) - iz) * s];
};

const circlePoint: PointFn = (theta, r) => [r * Math.cos(theta), r * Math.sin(theta)];

/** Contoured folding shell, lip and brackets, shared by all 50,000 seats. */
function seatGeometry() {
  const parts: THREE.BufferGeometry[] = [];
  const shell = (back: boolean) => {
    const vertices: number[] = [], uv: number[] = [];
    const point = (i: number, j: number): [number, number, number] => {
      const u = i / 3, v = j / 2, x = (u - 0.5) * 0.46;
      return back ? [x * (1 - v * 0.08), 0.43 + v * 0.47, -0.065 - v * 0.08 + (1 - (2 * u - 1) ** 2) * 0.05]
        : [x, 0.42 - Math.sin(u * Math.PI) * 0.025 + v * 0.015, 0.38 - v * 0.44];
    };
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) for (const [a, b] of [[i,j],[i+1,j],[i+1,j+1],[i,j],[i+1,j+1],[i,j+1]]) {
      if (a === undefined || b === undefined) continue;
      vertices.push(...point(a,b)); uv.push(a / 3,b / 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g;
  };
  parts.push(shell(true), shell(false),
    new THREE.BoxGeometry(0.44, 0.045, 0.05).toNonIndexed().translate(0, 0.405, 0.36),
    new THREE.BoxGeometry(0.055, 0.32, 0.12).toNonIndexed().translate(0, 0.2, -0.06));
  const g = mergeGeometries(parts, false) ?? new THREE.BufferGeometry();
  parts.forEach((p) => p.dispose()); return g;
}

/** Every red chair in the stadium in one instanced draw call. */
function Seats({
  seats,
  geometry,
  material,
}: {
  seats: Float32Array;
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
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
  return <instancedMesh ref={ref} args={[geometry, material, count]} receiveShadow castShadow={false} />;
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
function Screen({ x, z, map }: { x: number; z: number; map: THREE.Texture }) {
  const hangerHeight = ROOF.innerY - (SCREEN.y + SCREEN.height / 2) + 1.2;
  return (
    <group position={[x, SCREEN.y, z]} rotation={[0, SCREEN.yaw, 0]}>
      {[-SCREEN.width / 3, SCREEN.width / 3].map((dx) => (
        <mesh key={dx} position={[dx, SCREEN.height / 2 + hangerHeight / 2, 0]}>
          <boxGeometry args={[0.14, hangerHeight, 0.14]} />
          <meshStandardMaterial color={COLORS.steel} metalness={0.6} roughness={0.4} />
        </mesh>
      ))}
      <mesh position={[0, SCREEN.height / 2 + 0.18, 0]}>
        <boxGeometry args={[SCREEN.width + 1.2, 0.18, 0.35]} />
        <meshStandardMaterial color={COLORS.steel} metalness={0.6} roughness={0.4} />
      </mesh>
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

const PILLARS = 144;
const LIGHTS = 72;

const placePillar = (i: number, m: THREE.Object3D) => {
  const a = (i / PILLARS) * TAU;
  m.position.set(Math.cos(a) * (ROOF.outerRadius - 4), 23.5, Math.sin(a) * (ROOF.outerRadius - 4));
};

function lightPosition(i: number): [number, number, number] {
  const a = ((i + 0.5) / LIGHTS) * TAU;
  const [x, z] = roofOpening(a);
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
  const scene = useThree((s) => s.scene);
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
    const seatsBySector = SECTORS.map((sector) => sectorSeats(sector));
    const seats = new Float32Array(seatsBySector.reduce((sum, data) => sum + data.length, 0));
    let seatOffset = 0;
    for (const data of seatsBySector) {
      seats.set(data, seatOffset);
      seatOffset += data.length;
    }
    return {
      seats,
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
        screen: screenTexture(invalidate),
        field: fieldTexture(invalidate),
        ...turfMaps(invalidate),
        micro: microSurface(),
      },
      geometries: {
        seat: seatGeometry(),
        lower: sweep(tierEdges(lower), { tier: "inferior" }),
        upper: sweep(tierEdges(upper), { tier: "superior" }),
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
        roof: roofMembrane(),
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
  }, [invalidate]);

  const materials = useMemo(
    () => ({
          seat: new THREE.MeshStandardMaterial({
      color: "#a81822",
      roughness: 0.58,
      metalness: 0.12,
      bumpMap: assets.textures.micro,
      bumpScale: 0.004,
      side: THREE.DoubleSide,
    }),

      roof: new THREE.MeshStandardMaterial({
        map: assets.textures.roof,
        color: COLORS.white,
        roughness: 0.65,
        metalness: 0.05,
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

  // Static solar shadows, including the roof even when hidden for the aerial cutaway.
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const environment = pmrem.fromScene(room, 0.04);
    scene.environment = environment.texture;
    scene.environmentIntensity = 0.45;
    scene.traverse((object) => {
      if (object instanceof THREE.DirectionalLight) object.shadow.camera.updateProjectionMatrix();
    });
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
    invalidate();
    return () => {
      scene.environment = null;
      environment.dispose();
      room.dispose();
      pmrem.dispose();
    };
  }, [gl, scene, invalidate]);

  const glowGroup = useRef<THREE.Group>(null);
  const labelGroup = useRef<THREE.Group>(null);
  const roofMesh = useRef<THREE.Mesh>(null);
  const aerialLight = useRef<THREE.AmbientLight>(null);
  const shadowWarmup = useRef(0);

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
    // R3F completes light/shadow configuration after the first mounted frame.
    // Refresh once after that, then keep the expensive static map frozen.
    if (shadowWarmup.current < 3) {
      shadowWarmup.current += 1;
      gl.shadowMap.needsUpdate = true;
      state.invalidate();
    }
    const delta = Math.min(rawDelta, 0.1);
    const high = aerialBlend(state.camera.position.y);

    // The roof fades away from above, so the aerial view shows the stands under it.
    materials.roof.opacity = 1 - high * 0.92;
    materials.roof.depthWrite = high < 0.02;
    if (roofMesh.current) roofMesh.current.visible = true;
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
  return (
    <group>
      <hemisphereLight args={[COLORS.skyFill, COLORS.groundFill, SKY_LIGHT]} />
      <ambientLight ref={aerialLight} color={COLORS.sunlight} intensity={0} />
      <directionalLight
        position={[...AFTERNOON.sun]}
        color={COLORS.sunlight}
        intensity={2.5}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-160}
        shadow-camera-right={160}
        shadow-camera-top={160}
        shadow-camera-bottom={-160}
        shadow-camera-near={1}
        shadow-camera-far={500}
        shadow-bias={-0.0002}
        shadow-normalBias={0.06}
      />
      <AfternoonClouds />

      {/* Ground outside the pitch and the pitch itself */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]}>
        <circleGeometry args={[320, 48]} />
        <meshLambertMaterial color={COLORS.plaza} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[FIELD.halfX * 2, FIELD.halfZ * 2]} />
        <meshStandardMaterial map={tx.field} normalMap={tx.normal} normalScale={new THREE.Vector2(0.28, 0.28)} roughnessMap={tx.roughness} roughness={0.95} metalness={0} />
      </mesh>
      <Goal z={-PITCH.halfLength} />
      <Goal z={PITCH.halfLength} />

      <PerimeterBoards />
      <Dugouts />
      <OpeningCeremony />
      <AccessTunnels />

      {/* Stepped concrete of the two rings and the chairs standing on it */}
      <mesh geometry={geo.lower} receiveShadow>
        <meshStandardMaterial color={COLORS.concrete} bumpMap={tx.micro} bumpScale={0.025} roughness={0.88} side={both} />
      </mesh>
      <mesh geometry={geo.upper} receiveShadow>
        <meshStandardMaterial color={COLORS.concrete} bumpMap={tx.micro} bumpScale={0.025} roughness={0.88} side={both} />
      </mesh>
      <Seats seats={assets.seats} geometry={geo.seat} material={materials.seat} />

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
      <ArchitectureDetails />
      <mesh geometry={geo.boxesConcrete}>
        <meshLambertMaterial color={COLORS.concreteLight} side={both} />
      </mesh>
      <mesh geometry={geo.boxesGlass}>
        <meshStandardMaterial map={tx.glass} metalness={0.45} roughness={0.12} side={both} />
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
      {/* Invisible to the colour pass; always casts the physical roof shadow. */}
      <mesh geometry={geo.roof} castShadow renderOrder={100}>
        <meshBasicMaterial colorWrite={false} depthWrite={false} side={both} />
        <meshDepthMaterial
          attach="customDepthMaterial"
          depthWrite
          side={both}
          depthPacking={THREE.RGBADepthPacking}
        />
      </mesh>
      <mesh
        ref={roofMesh}
        geometry={geo.roof}
        material={materials.roof}
        renderOrder={2}
        castShadow
      />
      <mesh geometry={geo.innerRing}>
        <meshStandardMaterial color={COLORS.white} metalness={0.35} roughness={0.45} side={both} />
      </mesh>
      <Instances count={LIGHTS} place={placeLight}>
        <boxGeometry args={[2.4, 0.7, 0.5]} />
        <meshBasicMaterial color="#fffdf2" toneMapped={false} />
      </Instances>
      <Screen x={-SCREEN.x} z={-SCREEN.z} map={tx.screen} />
      <Screen x={SCREEN.x} z={SCREEN.z} map={tx.screen} />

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
