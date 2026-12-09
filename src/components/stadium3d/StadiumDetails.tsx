import { useLoader, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone as cloneSkeleton } from "three/addons/utils/SkeletonUtils.js";
import {
  CEREMONY,
  DUGOUT,
  STRUCTURE,
  ROOF,
  BOXES,
  RUNOFF,
  ringPoint,
  ringAt,
  roofOpening,
  roofSurface,
  PRESS,
  ACCESS,
  TIER_SHAPES,
  accessCentres,
  CORNER_ACCESS_VERTICES,
} from "@/lib/stadium-geometry";
import flamengoAsset from "@/assets/flamengo-escudo.png.asset.json";
import palmeirasAsset from "@/assets/palmeiras-escudo.png.asset.json";
import brazilPlayerModel from "@/assets/models/brazil-player.glb.asset.json";
import { COLORS, canvasTexture, jerseyTexture, brazilFlagTexture } from "./textures";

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
  const point = (i: number, j: number): V => roofSurface((i / 384) * Math.PI * 2, j / 16);
  for (let i = 0; i < 384; i++)
    for (let j = 0; j < 16; j++) {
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
        uvs.push(a / 8, b / 16);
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
    const [x, z] = roofOpening(theta);
    const phi = theta;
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
    const tangent = ringAt(((i + 0.5) / STRUCTURE.boxes) * 192, BOXES.d);
    const yaw = Math.atan2(-tangent.tz, tangent.tx);
    const y = (BOXES.glassBottom + BOXES.glassTop) / 2;
    const w = STRUCTURE.boxWidth;
    const h = BOXES.glassTop - BOXES.glassBottom;
    concrete.push(box(w, h + 0.6, STRUCTURE.boxDepth, [x, y, z], yaw));
    const inward = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const p = new THREE.Vector3(x, y, z).addScaledVector(inward, STRUCTURE.boxDepth / 2 + 0.025);
    glass.push(box(w - 0.5, h - 0.5, 0.055, [p.x, p.y, p.z], yaw));
    for (const offset of [-w / 2 + 0.25, 0, w / 2 - 0.25]) {
      const px = p.x + Math.cos(yaw) * offset;
      const pz = p.z - Math.sin(yaw) * offset;
      mullions.push(box(0.1, h - 0.4, 0.12, [px, y, pz], yaw));
    }
  }
  // Horizontal suspended west press gallery: front faces east towards the pitch.
  concrete.push(box(PRESS.depth, 0.5, PRESS.length, [PRESS.x, PRESS.y - PRESS.height / 2, 0]),
    box(PRESS.depth, 0.45, PRESS.length, [PRESS.x, PRESS.y + PRESS.height / 2, 0]),
    box(0.35, PRESS.height, PRESS.length, [PRESS.x - PRESS.depth / 2, PRESS.y, 0]));
  glass.push(box(0.08, PRESS.height - 0.45, PRESS.length, [PRESS.x + PRESS.depth / 2, PRESS.y, 0]));
  for (let z = -PRESS.length / 2; z <= PRESS.length / 2; z += 4) {
    mullions.push(box(0.15, PRESS.height, 0.12, [PRESS.x + PRESS.depth / 2, PRESS.y, z]));
    ribs.push(bar([PRESS.x, PRESS.y + 2, z], [PRESS.x, ROOF.outerY - 2, z], 0.09));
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
      <mesh geometry={geo.ribs}>
        <meshStandardMaterial color={COLORS.white} roughness={0.38} metalness={0.3} />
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
      <mesh geometry={geo.frame}>
        <meshStandardMaterial color={COLORS.steel} roughness={0.35} metalness={0.7} />
      </mesh>
      <mesh geometry={geo.redSeats}>
        <meshStandardMaterial color={COLORS.red} roughness={0.65} />
      </mesh>
      <mesh geometry={geo.blackSeats}>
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

function jerseyGeometry() {
  const w = CEREMONY.shirtWidth;
  const h = CEREMONY.shirtLength;
  const shape = new THREE.Shape();
  shape.moveTo(-2.6, h / 2);
  shape.lineTo(-w * 0.28, h / 2 - 0.6);
  shape.lineTo(-w / 2, h * 0.27);
  shape.lineTo(-w * 0.42, h * 0.02);
  shape.lineTo(-w * 0.27, h * 0.15);
  shape.lineTo(-w * 0.27, -h / 2);
  shape.lineTo(w * 0.27, -h / 2);
  shape.lineTo(w * 0.27, h * 0.15);
  shape.lineTo(w * 0.42, h * 0.02);
  shape.lineTo(w / 2, h * 0.27);
  shape.lineTo(w * 0.28, h / 2 - 0.6);
  shape.lineTo(2.6, h / 2);
  shape.quadraticCurveTo(0, h / 2 - 2.2, -2.6, h / 2);
  const geometry = new THREE.ShapeGeometry(shape, 8);
  const position = geometry.getAttribute("position");
  const uv = geometry.getAttribute("uv");
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, position.getX(i) / w + 0.5, position.getY(i) / h + 0.5);
  }
  uv.needsUpdate = true;
  return geometry;
}

function ceremonyArchGeometry() {
  const gold: THREE.BufferGeometry[] = [];
  const green: THREE.BufferGeometry[] = [];
  const yellow: THREE.BufferGeometry[] = [];
  const addArch = (target: THREE.BufferGeometry[], radius: number, tube: number) => {
    const legHeight = CEREMONY.archHeight - CEREMONY.archRadius;
    target.push(
      new THREE.TorusGeometry(radius, tube, 8, 64, Math.PI)
        .translate(0, legHeight, 0),
    );
    for (const side of [-1, 1]) {
      target.push(box(tube * 2, legHeight, CEREMONY.archDepth, [side * radius, legHeight / 2, 0]));
      target.push(box(0.72, 0.2, 0.72, [side * radius, 0.1, 0]));
    }
  };
  addArch(gold, CEREMONY.archRadius, 0.2);
  addArch(green, CEREMONY.archRadius - 0.4, 0.11);
  addArch(yellow, CEREMONY.archRadius - 0.2, 0.065);
  return { gold: combine(gold), green: combine(green), yellow: combine(yellow) };
}

/** CC0 Kenney base, adapted into a small stylised Brazil player with tied hair. */
function BrazilPlayer() {
  const gltf = useLoader(GLTFLoader, brazilPlayerModel.url);
  const flag = useMemo(brazilFlagTexture, []);
  const adapted = useMemo(() => {
    const object = cloneSkeleton(gltf.scene);
    object.traverse((child) => {
      if (child.name === "antenna") child.removeFromParent();
    });
    const meshMaterials: THREE.MeshStandardMaterial[] = [];
    object.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        for (const material of materials) {
          if (material instanceof THREE.MeshStandardMaterial) meshMaterials.push(material);
        }
      }
    });
    const source = meshMaterials.find((material) => material.map)?.map ?? null;
    let texture: THREE.Texture | null = null;
    if (source?.image) {
      const image = source.image as { width: number; height: number };
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(source.image as CanvasImageSource, 0, 0);
        const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
        for (let i = 0; i < pixels.data.length; i += 4) {
          const r = pixels.data[i]!, g = pixels.data[i + 1]!, b = pixels.data[i + 2]!;
          if (r > 155 && b > 135 && g < 190) {
          pixels.data.set([253, 214, 49, 255], i);
          } else if (Math.max(r, g, b) < 125 && Math.max(r, g, b) - Math.min(r, g, b) < 65) {
            pixels.data.set([30, 67, 155, 255], i);
          }
        }
        ctx.putImageData(pixels, 0, 0);
        texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.flipY = source.flipY;
      }
    }
    const material = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.68, side: THREE.DoubleSide });
    object.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.material = material;
        child.castShadow = false;
        child.receiveShadow = true;
      }
    });
    const initial = new THREE.Box3().setFromObject(object);
    const size = initial.getSize(new THREE.Vector3());
    object.scale.setScalar(CEREMONY.playerHeight / Math.max(size.y, 0.001));
    object.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(object);
    const centre = bounds.getCenter(new THREE.Vector3());
    object.position.x -= centre.x;
    object.position.y -= bounds.min.y;
    object.position.z -= centre.z;
    return { object, material, texture };
  }, [gltf.scene]);
  useEffect(() => () => {
    flag.dispose();
    adapted.material.dispose();
    adapted.texture?.dispose();
  }, [flag, adapted]);
  return (
    <group position={[CEREMONY.playerX, 0.03, 0]} rotation={[0, CEREMONY.facingYaw, 0]}>
      <primitive object={adapted.object} />
      <mesh position={[0, CEREMONY.playerHeight * 0.87, -0.12]} scale={[0.24, 0.18, 0.22]}>
        <sphereGeometry args={[1, 16, 10]} />
        <meshStandardMaterial color="#2b1712" roughness={0.9} />
      </mesh>
      <mesh position={[0, CEREMONY.playerHeight * 0.76, -0.32]} rotation={[0.35, 0, 0]}>
        <capsuleGeometry args={[0.1, 0.3, 4, 8]} />
        <meshStandardMaterial color="#2b1712" roughness={0.9} />
      </mesh>
      <mesh position={[0.55, CEREMONY.flagPoleHeight / 2, 0]}>
        <cylinderGeometry args={[0.025, 0.025, CEREMONY.flagPoleHeight, 8]} />
        <meshStandardMaterial color={COLORS.silver} metalness={0.65} roughness={0.35} />
      </mesh>
      <mesh position={[0.55 + CEREMONY.flagWidth / 2, CEREMONY.flagPoleHeight - CEREMONY.flagHeight / 2 - 0.08, 0]}>
        <planeGeometry args={[CEREMONY.flagWidth, CEREMONY.flagHeight, 12, 6]} />
        <meshStandardMaterial map={flag} side={THREE.DoubleSide} roughness={0.85} />
      </mesh>
      <mesh position={[0.55, 1.45, 0]}>
        <sphereGeometry args={[0.105, 10, 8]} />
        <meshStandardMaterial color="#d99a72" roughness={0.8} />
      </mesh>
    </group>
  );
}

export function OpeningCeremony() {
  const invalidate = useThree((s) => s.invalidate);
  const shirts = useMemo(
    () => [
      jerseyTexture(flamengoAsset.url, "flamengo", invalidate),
      jerseyTexture(palmeirasAsset.url, "palmeiras", invalidate),
    ],
    [invalidate],
  );
  const geo = useMemo(trophyGeometry, []);
  const shirt = useMemo(jerseyGeometry, []);
  const arch = useMemo(ceremonyArchGeometry, []);
  useEffect(
    () => () => {
      shirts.forEach((t) => t.dispose());
      Object.values(geo).forEach((g) => g.dispose());
      Object.values(arch).forEach((g) => g.dispose());
      shirt.dispose();
    },
    [shirts, geo, arch, shirt],
  );
  return (
    <group>
      {CEREMONY.shirtZ.map((z, i) => (
        <group key={z} position={[0, 0.045, z]} rotation={[0, CEREMONY.shirtYaw, 0]}>
          <mesh geometry={shirt} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <meshStandardMaterial map={shirts[i] ?? null} roughness={0.95} side={THREE.DoubleSide} />
          </mesh>
        </group>
      ))}
      <group position={[CEREMONY.archX, 0, 0]} rotation={[0, CEREMONY.facingYaw, 0]}>
        <mesh geometry={arch.gold}>
          <meshStandardMaterial color={COLORS.gold} metalness={0.72} roughness={0.28} />
        </mesh>
        <mesh geometry={arch.green}>
          <meshStandardMaterial color={COLORS.palmeiras} metalness={0.25} roughness={0.42} />
        </mesh>
        <mesh geometry={arch.yellow}>
          <meshStandardMaterial color={COLORS.yellow} metalness={0.35} roughness={0.35} />
        </mesh>
      </group>
      <mesh position={[0, CEREMONY.pedestalHeight / 2, 0]} receiveShadow>
        <boxGeometry args={[CEREMONY.pedestalWidth, CEREMONY.pedestalHeight, CEREMONY.pedestalWidth]} />
        <meshStandardMaterial color={COLORS.gold} metalness={0.7} roughness={0.28} />
      </mesh>
      <group position={[0, CEREMONY.pedestalHeight, 0]} rotation={[0, CEREMONY.facingYaw, 0]}>
        <mesh geometry={geo.silver}>
          <meshStandardMaterial color={COLORS.silver} metalness={0.95} roughness={0.18} side={THREE.DoubleSide} />
        </mesh>
        <mesh geometry={geo.gold}>
          <meshStandardMaterial color={COLORS.gold} metalness={0.86} roughness={0.22} />
        </mesh>
        <mesh position={[0, 0.14, 0]}>
          <cylinderGeometry args={[0.14, 0.45, 0.28, 32]} />
          <meshStandardMaterial color={COLORS.black} metalness={0.7} roughness={0.3} />
        </mesh>
        {[0.03, 0.11].map((y, i) => (
          <mesh key={y} position={[0, y, 0]}>
            <cylinderGeometry args={[0.44 - i * 0.09, 0.44 - i * 0.09, 0.04, 32]} />
            <meshStandardMaterial color={i === 0 ? COLORS.yellow : COLORS.palmeiras} metalness={0.35} roughness={0.3} />
          </mesh>
        ))}
      </group>
      <Suspense fallback={null}>
        <BrazilPlayer />
      </Suspense>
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
    <mesh geometry={geometry}>
      <meshBasicMaterial map={map} />
    </mesh>
  );
}

/** Recessed tunnel interiors and pale concrete lintels, batched by material. */
export function AccessTunnels() {
  const geo = useMemo(() => {
    const dark: THREE.BufferGeometry[] = [];
    const edges: THREE.BufferGeometry[] = [];
    for (const tier of ["inferior", "superior"] as const) {
      const shape = TIER_SHAPES[tier];
      for (const vertex of accessCentres()) {
        const d = shape.d0 + ACCESS.firstRow * shape.depth;
        const p = ringAt(vertex, d);
        const yaw = Math.atan2(-p.tz, p.tx);
        const y = shape.y0 + ACCESS.firstRow * shape.rise;
        const h = (ACCESS.lastRow - ACCESS.firstRow + 1) * shape.rise;
        const width = Math.hypot(ringAt(vertex + ACCESS.halfSpan, d).x - ringAt(vertex - ACCESS.halfSpan, d).x,
          ringAt(vertex + ACCESS.halfSpan, d).z - ringAt(vertex - ACCESS.halfSpan, d).z);
        const depth = (ACCESS.lastRow - ACCESS.firstRow + 1) * shape.depth;
        const inwardX = Math.sin(yaw), inwardZ = Math.cos(yaw);
        const back: V = [p.x - inwardX * depth, y + h / 2, p.z - inwardZ * depth];
        dark.push(box(width, h, 0.15, back, yaw));
        if (tier === "inferior" && CORNER_ACCESS_VERTICES.some((corner) => corner === vertex)) {
          edges.push(box(width, 0.12, depth, [p.x - inwardX * depth / 2, y + 0.06, p.z - inwardZ * depth / 2], yaw));
        }
        edges.push(box(width + 0.45, 0.35, depth, [p.x - inwardX * depth / 2, y + h, p.z - inwardZ * depth / 2], yaw));
        for (const side of [-1, 1]) edges.push(box(0.22, h, depth,
          [p.x + p.tx * side * width / 2 - inwardX * depth / 2, y + h / 2, p.z + p.tz * side * width / 2 - inwardZ * depth / 2], yaw));
      }
    }
    // Players' central west tunnel runs beneath the lower bowl, between the dugouts.
    const x = ringPoint(Math.PI, 0)[0];
    dark.push(box(0.1, 3.5, ACCESS.playerHalfWidth * 2, [x - 5, 1.7, 0]));
    edges.push(box(6, 0.4, ACCESS.playerHalfWidth * 2 + 0.5, [x - 2, 3.5, 0]));
    for (const z of [-ACCESS.playerHalfWidth, ACCESS.playerHalfWidth]) edges.push(box(6, 3.5, 0.3, [x - 2, 1.7, z]));
    return { dark: combine(dark), edges: combine(edges) };
  }, []);
  useEffect(() => () => Object.values(geo).forEach((g) => g.dispose()), [geo]);
  return <group>
    <mesh geometry={geo.dark}><meshBasicMaterial color={COLORS.black} side={THREE.DoubleSide} /></mesh>
    <mesh geometry={geo.edges} receiveShadow><meshStandardMaterial color={COLORS.concreteLight} roughness={0.85} side={THREE.DoubleSide} /></mesh>
  </group>;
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
