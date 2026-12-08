import { useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import {
  CEREMONY,
  DUGOUT,
  STRUCTURE,
  ROOF,
  BOXES,
  RUNOFF,
  ringPoint,
} from "@/lib/stadium-geometry";
import flamengoAsset from "@/assets/flamengo-escudo.png.asset.json";
import palmeirasAsset from "@/assets/palmeiras-escudo.png.asset.json";
import { COLORS, canvasTexture, flagTexture } from "./textures";

type V = readonly [number, number, number];

/** Static architecture is batched by material, not hundreds of separate draw calls. */
function combine(parts: THREE.BufferGeometry[]) {
  const merged = mergeGeometries(parts, false) ?? new THREE.BufferGeometry();
  for (const part of parts) part.dispose();
  return merged;
}
function bar(from: V, to: V, radius = 0.08) {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const g = new THREE.CylinderGeometry(radius, radius, a.distanceTo(b), 6);
  const q = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    b.clone().sub(a).normalize(),
  );
  g.applyMatrix4(
    new THREE.Matrix4().compose(a.add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)),
  );
  return g;
}
function box(w: number, h: number, d: number, p: V, yaw = 0) {
  return new THREE.BoxGeometry(w, h, d).rotateY(yaw).translate(...p);
}

export function roofMembrane() {
  const positions: number[] = [];
  const uvs: number[] = [];
  const point = (i: number, j: number): V => {
    const angle = (i / 192) * Math.PI * 2;
    const s = j / 12;
    const [x, z] = ringPoint(angle, ROOF.innerOffset);
    const phi = Math.atan2(z, x);
    const y =
      ROOF.innerY +
      (ROOF.outerY - ROOF.innerY) * s -
      Math.sin(s * Math.PI) * (1.2 + 0.8 * Math.sin(((i % 4) / 4) * Math.PI));
    return [
      x + (Math.cos(phi) * ROOF.outerRadius - x) * s,
      y,
      z + (Math.sin(phi) * ROOF.outerRadius - z) * s,
    ];
  };
  for (let i = 0; i < 192; i++)
    for (let j = 0; j < 12; j++) {
      for (const [a, b] of [
        [i, j],
        [i + 1, j],
        [i + 1, j + 1],
        [i, j],
        [i + 1, j + 1],
        [i, j + 1],
      ]) {
        if (a === undefined || b === undefined) continue;
        positions.push(...point(a, b));
        uvs.push(a / 3, b / 12);
      }
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  return geometry;
}

function architecture() {
  const ribs: THREE.BufferGeometry[] = [];
  const concrete: THREE.BufferGeometry[] = [];
  const glass: THREE.BufferGeometry[] = [];
  const mullions: THREE.BufferGeometry[] = [];
  for (let i = 0; i < STRUCTURE.trusses; i++) {
    const theta = (i / STRUCTURE.trusses) * Math.PI * 2;
    const [x, z] = ringPoint(theta, ROOF.innerOffset);
    const phi = Math.atan2(z, x);
    const outer: V = [
      Math.cos(phi) * (ROOF.outerRadius - 3),
      ROOF.outerY - 0.4,
      Math.sin(phi) * (ROOF.outerRadius - 3),
    ];
    const inner: V = [x, ROOF.innerY - 0.5, z];
    const at = (t: number, drop: number): V => [
      inner[0] + (outer[0] - inner[0]) * t,
      inner[1] + (outer[1] - inner[1]) * t - drop,
      inner[2] + (outer[2] - inner[2]) * t,
    ];
    ribs.push(bar(inner, outer, 0.16), bar(at(0, 1.8), at(1, 1.8), 0.13));
    for (let j = 0; j < 8; j++) {
      ribs.push(bar(at(j / 8, 0), at((j + 1) / 8, 1.8)), bar(at(j / 8, 1.8), at(j / 8, 0)));
    }
  }
  for (let i = 0; i < STRUCTURE.boxes; i++) {
    const theta = ((i + 0.5) / STRUCTURE.boxes) * Math.PI * 2;
    const [x, z] = ringPoint(theta, BOXES.d - STRUCTURE.boxDepth / 2);
    const yaw = Math.atan2(x, z);
    const y = (BOXES.glassBottom + BOXES.glassTop) / 2;
    const w = STRUCTURE.boxWidth;
    const h = BOXES.glassTop - BOXES.glassBottom;
    concrete.push(box(w, h + 0.6, STRUCTURE.boxDepth, [x, y, z], yaw));
    const inward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const p = new THREE.Vector3(x, y, z).addScaledVector(inward, STRUCTURE.boxDepth / 2 + 0.025);
    glass.push(box(w - 0.5, h - 0.5, 0.055, [p.x, p.y, p.z], yaw));
    for (const offset of [-w / 2 + 0.25, 0, w / 2 - 0.25]) {
      const px = p.x + Math.cos(yaw) * offset;
      const pz = p.z - Math.sin(yaw) * offset;
      mullions.push(box(0.1, h - 0.4, 0.12, [px, y, pz], yaw));
    }
  }
  return {
    ribs: combine(ribs),
    concrete: combine(concrete),
    glass: combine(glass),
    mullions: combine(mullions),
  };
}

export function ArchitectureDetails() {
  const geo = useMemo(architecture, []);
  useEffect(() => () => Object.values(geo).forEach((g) => g.dispose()), [geo]);
  return (
    <group>
      <mesh geometry={geo.ribs} castShadow>
        <meshStandardMaterial color={COLORS.steel} roughness={0.45} metalness={0.65} />
      </mesh>
      <mesh geometry={geo.concrete} receiveShadow>
        <meshLambertMaterial color={COLORS.white} />
      </mesh>
      <mesh geometry={geo.glass}>
        <meshStandardMaterial color={COLORS.glass} roughness={0.15} metalness={0.4} />
      </mesh>
      <mesh geometry={geo.mullions}>
        <meshStandardMaterial color={COLORS.steel} metalness={0.6} roughness={0.4} />
      </mesh>
    </group>
  );
}

function dugoutGeometry() {
  const shell = new THREE.Shape();
  shell.moveTo(-DUGOUT.depth / 2, 0.2);
  for (let i = 1; i <= 24; i++) {
    const t = ((i / 24) * Math.PI) / 2;
    shell.lineTo(
      -DUGOUT.depth / 2 + DUGOUT.depth * (1 - Math.cos(t)),
      0.2 + (DUGOUT.height - 0.2) * Math.sin(t),
    );
  }
  shell.lineTo(DUGOUT.depth / 2, 0.2);
  shell.closePath();
  const ends: THREE.BufferGeometry[] = [];
  const frame: THREE.BufferGeometry[] = [];
  const positions: number[] = [];
  const redSeats: THREE.BufferGeometry[] = [];
  const blackSeats: THREE.BufferGeometry[] = [];
  for (const centre of DUGOUT.centresZ) {
    const point = (i: number, end: number): V => {
      const t = ((i / 24) * Math.PI) / 2;
      return [
        DUGOUT.x - DUGOUT.depth / 2 + DUGOUT.depth * (1 - Math.cos(t)),
        0.2 + (DUGOUT.height - 0.2) * Math.sin(t),
        centre + (end * DUGOUT.length) / 2,
      ];
    };
    for (let i = 0; i < 24; i++) {
      positions.push(
        ...point(i, -1),
        ...point(i, 1),
        ...point(i + 1, 1),
        ...point(i, -1),
        ...point(i + 1, 1),
        ...point(i + 1, -1),
      );
      for (const end of [-1, 1]) frame.push(bar(point(i, end), point(i + 1, end), 0.035));
    }
    for (const end of [-1, 1]) {
      ends.push(
        new THREE.ShapeGeometry(shell).translate(DUGOUT.x, 0, centre + (end * DUGOUT.length) / 2),
      );
      frame.push(
        bar(
          [DUGOUT.x + DUGOUT.depth / 2, 0.1, centre + (end * DUGOUT.length) / 2],
          point(24, end),
          0.035,
        ),
      );
    }
    for (const i of [0, 12, 24]) frame.push(bar(point(i, -1), point(i, 1), 0.035));
    for (let row = 0; row < 2; row++)
      for (let i = 0; i < DUGOUT.seats / 2; i++) {
        const z = centre + (i - 4) * DUGOUT.seatSpacing;
        const x = DUGOUT.x - 0.38 + row * 0.86;
        const y = row === 0 ? 0.22 : 0.04;
        const target = i % 3 === 0 ? blackSeats : redSeats;
        target.push(
          box(0.54, 0.16, 0.58, [x, y + 0.48, z]),
          box(0.16, 0.9, 0.58, [x - 0.28, y + 0.86, z]),
        );
        frame.push(box(0.08, 0.45, 0.46, [x - 0.1, y + 0.22, z]));
      }
  }
  const canopy = new THREE.BufferGeometry();
  canopy.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  canopy.computeVertexNormals();
  return {
    canopy,
    ends: combine(ends),
    frame: combine(frame),
    redSeats: combine(redSeats),
    blackSeats: combine(blackSeats),
  };
}

export function Dugouts() {
  const geo = useMemo(dugoutGeometry, []);
  const plate = useMemo(
    () =>
      canvasTexture(
        512,
        128,
        (ctx) => {
          ctx.fillStyle = COLORS.navy;
          ctx.fillRect(0, 0, 512, 128);
          ctx.fillStyle = COLORS.gold;
          ctx.font = "bold 42px Arial";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("ÁREA TÉCNICA", 256, 64);
        },
        false,
      ),
    [],
  );
  useEffect(
    () => () => {
      Object.values(geo).forEach((g) => g.dispose());
      plate.dispose();
    },
    [geo, plate],
  );
  return (
    <group>
      {DUGOUT.centresZ.map((z) => (
        <mesh key={z} position={[DUGOUT.x, 0.05, z]} receiveShadow>
          <boxGeometry args={[DUGOUT.depth, 0.1, DUGOUT.length]} />
          <meshLambertMaterial color={COLORS.black} />
        </mesh>
      ))}
      <mesh geometry={geo.canopy}>
        <meshStandardMaterial
          color={COLORS.skyFill}
          transparent
          opacity={0.25}
          roughness={0.12}
          metalness={0.15}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
      <mesh geometry={geo.ends}>
        <meshStandardMaterial
          color={COLORS.skyFill}
          transparent
          opacity={0.16}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
      <mesh geometry={geo.frame} castShadow>
        <meshStandardMaterial color={COLORS.steel} roughness={0.35} metalness={0.7} />
      </mesh>
      <mesh geometry={geo.redSeats} castShadow>
        <meshStandardMaterial color={COLORS.red} roughness={0.65} />
      </mesh>
      <mesh geometry={geo.blackSeats} castShadow>
        <meshStandardMaterial color={COLORS.black} roughness={0.7} />
      </mesh>
      <mesh position={[DUGOUT.x + 0.8, 0.75, 0]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[DUGOUT.technicalWidth, 0.7]} />
        <meshBasicMaterial map={plate} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

function trophyGeometry() {
  const silver: THREE.BufferGeometry[] = [];
  const gold: THREE.BufferGeometry[] = [];
  const cupPoints = [
    [0.13, 0.25],
    [0.17, 0.55],
    [0.28, 1.15],
    [0.42, 1.85],
  ].map(([r, y]) => new THREE.Vector2(r ?? 0, y ?? 0));
  silver.push(new THREE.LatheGeometry(cupPoints, 48));
  for (const dir of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(dir * 0.36, 1.72, 0),
      new THREE.Vector3(dir * 0.68, 1.75, 0),
      new THREE.Vector3(dir * 0.72, 1.48, 0),
      new THREE.Vector3(dir * 0.45, 0.73, 0),
      new THREE.Vector3(dir * 0.14, 0.3, 0),
    ]);
    silver.push(new THREE.TubeGeometry(curve, 24, 0.045, 8, false));
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const b = ((i + 0.5) / 8) * Math.PI * 2;
    const c = ((i + 1) / 8) * Math.PI * 2;
    const p: V = [Math.cos(b) * 0.45, CEREMONY.trophyHeight, Math.sin(b) * 0.45];
    gold.push(
      bar([Math.cos(a) * 0.43, 1.9, Math.sin(a) * 0.43], p, 0.025),
      bar(p, [Math.cos(c) * 0.43, 1.9, Math.sin(c) * 0.43], 0.025),
      new THREE.SphereGeometry(0.045, 8, 6).translate(...p),
    );
    gold.push(
      bar(
        [Math.cos(a) * 0.13, 0.3, Math.sin(a) * 0.13],
        [Math.cos(a) * 0.43, 1.86, Math.sin(a) * 0.43],
        0.015,
      ),
    );
  }
  gold.push(
    new THREE.TorusGeometry(0.43, 0.025, 8, 48).rotateX(Math.PI / 2).translate(0, 1.88, 0),
    new THREE.SphereGeometry(0.14, 12, 8).translate(0, 1.02, 0.3),
  );
  return { silver: combine(silver), gold: combine(gold) };
}

export function OpeningCeremony() {
  const invalidate = useThree((s) => s.invalidate);
  const flags = useMemo(
    () => [
      flagTexture(flamengoAsset.url, "flamengo", invalidate),
      flagTexture(palmeirasAsset.url, "palmeiras", invalidate),
    ],
    [invalidate],
  );
  const geo = useMemo(trophyGeometry, []);
  useEffect(
    () => () => {
      flags.forEach((t) => t.dispose());
      Object.values(geo).forEach((g) => g.dispose());
    },
    [flags, geo],
  );
  return (
    <group>
      {CEREMONY.flagX.map((x, i) => (
        <mesh key={x} position={[x, 0.035, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <circleGeometry args={[CEREMONY.flagRadius, 64]} />
          <meshStandardMaterial map={flags[i] ?? null} roughness={1} side={THREE.DoubleSide} />
        </mesh>
      ))}
      <mesh position={[0, CEREMONY.pedestalHeight / 2, 0]} castShadow receiveShadow>
        <boxGeometry
          args={[CEREMONY.pedestalWidth, CEREMONY.pedestalHeight, CEREMONY.pedestalWidth]}
        />
        <meshStandardMaterial color={COLORS.gold} metalness={0.7} roughness={0.28} />
      </mesh>
      <group position={[0, CEREMONY.pedestalHeight, 0]}>
        <mesh geometry={geo.silver} castShadow>
          <meshStandardMaterial
            color={COLORS.silver}
            metalness={0.95}
            roughness={0.18}
            side={THREE.DoubleSide}
          />
        </mesh>
        <mesh geometry={geo.gold} castShadow>
          <meshStandardMaterial color={COLORS.gold} metalness={0.86} roughness={0.22} />
        </mesh>
        <mesh position={[0, 0.14, 0]}>
          <cylinderGeometry args={[0.14, 0.45, 0.28, 32]} />
          <meshStandardMaterial color={COLORS.black} metalness={0.7} roughness={0.3} />
        </mesh>
        {[0.03, 0.11].map((y, i) => (
          <mesh key={y} position={[0, y, 0]}>
            <cylinderGeometry args={[0.44 - i * 0.09, 0.44 - i * 0.09, 0.04, 32]} />
            <meshStandardMaterial
              color={i === 0 ? COLORS.yellow : COLORS.palmeiras}
              metalness={0.35}
              roughness={0.3}
            />
          </mesh>
        ))}
      </group>
    </group>
  );
}

export function PerimeterBoards() {
  const geometry = useMemo(() => {
    const pieces: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 96; i++) {
      const a = (i / 96) * Math.PI * 2;
      const b = ((i + 1) / 96) * Math.PI * 2;
      const [x, z] = ringPoint(a, -RUNOFF.boardOffset);
      const [xx, zz] = ringPoint(b, -RUNOFF.boardOffset);
      // The west technical areas remain open rather than fencing off the dugouts.
      if (x < -35 && Math.abs(z) < 22) continue;
      pieces.push(
        box(
          Math.hypot(xx - x, zz - z) * 0.94,
          RUNOFF.boardHeight,
          0.12,
          [(x + xx) / 2, RUNOFF.boardHeight / 2, (z + zz) / 2],
          -Math.atan2(zz - z, xx - x),
        ),
      );
    }
    return combine(pieces);
  }, []);
  const map = useMemo(
    () =>
      canvasTexture(512, 128, (ctx) => {
        ctx.fillStyle = COLORS.navy;
        ctx.fillRect(0, 0, 512, 128);
        ctx.fillStyle = COLORS.gold;
        ctx.font = "900 36px Arial";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("SUPERCOPA REI", 256, 64);
        ctx.fillStyle = COLORS.palmeiras;
        ctx.fillRect(0, 0, 16, 128);
        ctx.fillRect(496, 0, 16, 128);
      }),
    [],
  );
  useEffect(
    () => () => {
      geometry.dispose();
      map.dispose();
    },
    [geometry, map],
  );
  return (
    <mesh geometry={geometry} castShadow>
      <meshBasicMaterial map={map} />
    </mesh>
  );
}

export function AfternoonClouds() {
  const geometry = useMemo(() => {
    const pieces: THREE.BufferGeometry[] = [];
    for (let c = 0; c < 7; c++) {
      const a = c * 0.87;
      for (let i = 0; i < 5; i++)
        pieces.push(
          new THREE.SphereGeometry(1, 12, 8)
            .scale(24 + (i % 3) * 7, 7 + (i % 2) * 5, 13)
            .translate(Math.cos(a) * 440 + i * 18, 200 + c * 11 + (i % 2) * 5, Math.sin(a) * 440),
        );
    }
    return combine(pieces);
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry}>
      <meshBasicMaterial color={COLORS.cloud} />
    </mesh>
  );
}
