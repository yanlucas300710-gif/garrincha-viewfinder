// Canvas-drawn textures of the 3D stadium. Three.js materials take literal colours, not CSS tokens.
import * as THREE from "three";

import { PITCH } from "@/lib/stadium-geometry";
import grassDiffuse from "@/assets/grass-diffuse.jpg.asset.json";
import grassNormal from "@/assets/grass-normal.jpg.asset.json";
import grassRoughness from "@/assets/grass-roughness.jpg.asset.json";
import logoAsset from "@/assets/supercopa-rei-logo.jpg.asset.json";

const TAU = Math.PI * 2;

export const COLORS = {
  seat: "#cf202e",
  concrete: "#a5a7a4",
  concreteLight: "#c8c9c3",
  white: "#f2f1e9",
  glass: "#16283f",
  steel: "#c9d1dc",
  grassA: "#397735",
  grassB: "#508e43",
  surround: "#1d5a2b",
  line: "#f4f7f2",
  navy: "#050b1f",
  gold: "#ffcf3a",
  sky: "#8ac8ee",
  cloud: "#ffffff",
  sunlight: "#fff1d5",
  skyFill: "#c8e6ff",
  groundFill: "#8a927a",
  silver: "#e4e8ee",
  black: "#16181c",
  red: "#ba1e25",
  palmeiras: "#006437",
  yellow: "#fbd631",
  plaza: "#8a8d88",
} as const;

export function canvasTexture(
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

/** Lit box windows at night. */
export function glassTexture() {
  return canvasTexture(128, 128, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, COLORS.skyFill); g.addColorStop(0.45, COLORS.glass); g.addColorStop(1, COLORS.black);
    ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = COLORS.steel; ctx.fillRect(0, 0, 4, 128);
    ctx.fillRect(0, 124, 128, 4);
  });
}

export function microSurface(size = 256) {
  const tx = canvasTexture(size, size, (ctx) => {
    const pixels = ctx.createImageData(size, size);
    let seed = 123;
    for (let i = 0; i < pixels.data.length; i += 4) {
      seed = (seed * 16807) % 2147483647;
      const n = 120 + (seed % 24);
      pixels.data.set([n, n, n, 255], i);
    }
    ctx.putImageData(pixels, 0, 0);
  });
  tx.colorSpace = THREE.NoColorSpace;
  return tx;
}

export function roofTexture() {
  return canvasTexture(256, 512, (ctx) => {
    ctx.fillStyle = COLORS.white; ctx.fillRect(0, 0, 256, 512);
    ctx.strokeStyle = "rgba(100,105,100,0.07)";
    for (let x = 0; x < 256; x += 4) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 512); ctx.stroke(); }
    for (let y = 0; y < 512; y += 4) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke(); }
    ctx.strokeStyle = "rgba(100,105,100,0.22)"; ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, 256, 512);
  });
}

export function turfMaps(onLoaded: () => void) {
  const loader = new THREE.TextureLoader();
  const normal = loader.load(grassNormal.url, onLoaded);
  const roughness = loader.load(grassRoughness.url, onLoaded);
  for (const tx of [normal, roughness]) {
    tx.wrapS = tx.wrapT = THREE.RepeatWrapping;
    tx.repeat.set(FIELD.halfX / 2, FIELD.halfZ / 2);
    tx.anisotropy = 8;
  }
  return { normal, roughness };
}

const LED_FONT = "900 44px 'Arial Narrow', 'Helvetica Neue', Arial, sans-serif";
const LED_HEIGHT = 64;

/** One LED ribbon message with a dot-matrix look. `aspect` is its width / height. */
export function ledTexture(message: string): { texture: THREE.Texture; aspect: number } {
  const probe = document.createElement("canvas").getContext("2d");
  let textWidth = message.length * 26;
  if (probe) {
    probe.font = LED_FONT;
    textWidth = probe.measureText(message).width;
  }
  const gap = 150;
  const width = Math.ceil((textWidth + gap) / 4) * 4;
  const texture = canvasTexture(width, LED_HEIGHT, (ctx) => {
    ctx.fillStyle = COLORS.navy;
    ctx.fillRect(0, 0, width, LED_HEIGHT);
    ctx.font = LED_FONT;
    ctx.textBaseline = "middle";
    ctx.shadowColor = "#ffb300";
    ctx.shadowBlur = 10;
    // Words in gold, the price (from "R$") in white.
    const split = message.indexOf("R$");
    const head = split < 0 ? message : message.slice(0, split);
    const tail = split < 0 ? "" : message.slice(split);
    let x = gap / 2;
    ctx.fillStyle = COLORS.gold;
    ctx.fillText(head, x, LED_HEIGHT / 2 + 2);
    x += ctx.measureText(head).width;
    ctx.shadowColor = "#ffffff";
    ctx.fillStyle = "#ffffff";
    ctx.fillText(tail, x, LED_HEIGHT / 2 + 2);
    ctx.shadowBlur = 0;
    // Green block between repeats.
    ctx.fillStyle = "#35e06a";
    ctx.fillRect(width - 22, LED_HEIGHT / 2 - 7, 14, 14);
    ctx.fillRect(8, LED_HEIGHT / 2 - 7, 14, 14);
    // Dot matrix: dark grid over everything.
    ctx.fillStyle = "rgba(2, 5, 14, 0.5)";
    for (let gx = 0; gx < width; gx += 4) ctx.fillRect(gx, 0, 1, LED_HEIGHT);
    for (let gy = 0; gy < LED_HEIGHT; gy += 4) ctx.fillRect(0, gy, width, 1);
    ctx.fillStyle = "#1b2a55";
    ctx.fillRect(0, 0, width, 2);
    ctx.fillRect(0, LED_HEIGHT - 2, width, 2);
  });
  return { texture, aspect: width / LED_HEIGHT };
}

export function screenTexture(onLoaded: () => void) {
  const texture = canvasTexture(
    1024,
    512,
    (ctx) => {
      ctx.fillStyle = COLORS.black;
      ctx.fillRect(0, 0, 1024, 512);
    },
    false,
  );
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.onload = () => {
    const canvas = texture.image as HTMLCanvasElement;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = COLORS.black;
    ctx.fillRect(0, 0, 1024, 512);
    const height = 480;
    const width = (height * image.width) / image.height;
    ctx.drawImage(image, (1024 - width) / 2, 16, width, height);
    texture.needsUpdate = true;
    onLoaded();
  };
  image.src = logoAsset.url;
  return texture;
}

/** Number-10 shirt cloth with the original club crest and subtle stitched folds. */
export function jerseyTexture(url: string, club: "flamengo" | "palmeiras", onLoaded: () => void) {
  const size = 768;
  const texture = canvasTexture(size, size, () => {}, false);
  const canvas = texture.image as HTMLCanvasElement;
  const ctx = canvas.getContext("2d");
  if (!ctx) return texture;
  if (club === "flamengo") {
    for (let y = 0; y < size; y += 96) {
      ctx.fillStyle = y % 192 === 0 ? COLORS.red : COLORS.black;
      ctx.fillRect(0, y, size, 96);
    }
  } else {
    ctx.fillStyle = COLORS.palmeiras;
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    for (let x = 0; x < size; x += 96) ctx.fillRect(x, 0, 48, size);
  }
  // Collar, cuffs and the competition's large white squad number.
  ctx.strokeStyle = club === "flamengo" ? COLORS.black : COLORS.white;
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.arc(size / 2, 42, 72, 0, Math.PI);
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "900 330px Arial, sans-serif";
  ctx.lineJoin = "round";
  ctx.strokeStyle = club === "flamengo" ? "rgba(0,0,0,0.8)" : "rgba(0,45,25,0.65)";
  ctx.lineWidth = 20;
  ctx.strokeText("10", size / 2, 425);
  ctx.fillStyle = COLORS.white;
  ctx.fillText("10", size / 2, 425);
  for (let i = 0; i < 40; i++) {
    const x = i * 20;
    ctx.fillStyle = "rgba(255,255,255,0.035)";
    ctx.fillRect(x, 0, 3, size);
    ctx.fillStyle = "rgba(0,0,0,0.035)";
    ctx.fillRect(x + 10, 0, 3, size);
  }
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.onload = () => {
    ctx.drawImage(image, 518, 125, 118, 118);
    texture.needsUpdate = true;
    onLoaded();
  };
  image.src = url;
  texture.needsUpdate = true;
  return texture;
}

/** Brazilian flag held by the ceremony player, drawn locally with no image request. */
export function brazilFlagTexture() {
  return canvasTexture(768, 512, (ctx) => {
    ctx.fillStyle = "#159447";
    ctx.fillRect(0, 0, 768, 512);
    ctx.fillStyle = COLORS.yellow;
    ctx.beginPath();
    ctx.moveTo(384, 42);
    ctx.lineTo(704, 256);
    ctx.lineTo(384, 470);
    ctx.lineTo(64, 256);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#17458f";
    ctx.beginPath();
    ctx.arc(384, 256, 126, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = COLORS.white;
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.arc(388, 322, 158, Math.PI * 1.12, Math.PI * 1.82);
    ctx.stroke();
    ctx.fillStyle = COLORS.white;
    ctx.font = "700 20px Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("ORDEM E PROGRESSO", 384, 246);
    for (let i = 0; i < 18; i++) {
      const a = i * 2.4;
      ctx.beginPath();
      ctx.arc(384 + Math.cos(a) * (65 + (i % 3) * 15), 276 + Math.sin(a) * 70, 3, 0, TAU);
      ctx.fill();
    }
  }, false);
}

/** Label lying on a sector in the aerial view. */
export function labelTexture(name: string, price: string) {
  return canvasTexture(
    512,
    160,
    (ctx) => {
      ctx.fillStyle = "rgba(4, 9, 26, 0.78)";
      ctx.strokeStyle = COLORS.gold;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(6, 6, 500, 148, 34);
      ctx.fill();
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#ffffff";
      ctx.font = "800 54px 'Arial Narrow', 'Helvetica Neue', Arial, sans-serif";
      ctx.fillText(name.toUpperCase(), 256, 56, 470);
      ctx.fillStyle = COLORS.gold;
      ctx.font = "800 50px 'Arial Narrow', 'Helvetica Neue', Arial, sans-serif";
      ctx.fillText(price, 256, 112, 470);
    },
    false,
  );
}

/** Soft round glow for the floodlights. */
export function glowTexture() {
  return canvasTexture(
    64,
    64,
    (ctx) => {
      const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, "rgba(255,255,255,1)");
      g.addColorStop(0.25, "rgba(255,246,214,0.55)");
      g.addColorStop(1, "rgba(255,240,200,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
    },
    false,
  );
}

/** Whole floor inside the bowl: surround, mown stripes with grass grain, and the markings. */
export const FIELD = { halfX: 46, halfZ: 64, pxPerM: 24 } as const;

export function fieldTexture(onLoaded: () => void) {
  const w = FIELD.halfX * 2 * FIELD.pxPerM;
  const h = FIELD.halfZ * 2 * FIELD.pxPerM;
  const texture = canvasTexture(
    w,
    h,
    (ctx) => {
      const s = FIELD.pxPerM;
      ctx.fillStyle = COLORS.surround;
      ctx.fillRect(0, 0, w, h);
      const hw = PITCH.halfWidth * s;
      const hl = PITCH.halfLength * s;
      const margin = 0;
      const x0 = w / 2 - hw - margin;
      const y0 = h / 2 - hl - margin;
      const gw = 2 * (hw + margin);
      const gh = 2 * (hl + margin);
      // Mown stripes across the pitch, each split in two along its length (mower passes).
      const bands = 18;
      for (let i = 0; i < bands; i++) {
        ctx.fillStyle = i % 2 === 0 ? COLORS.grassA : COLORS.grassB;
        ctx.fillRect(x0, y0 + (i * gh) / bands, gw, gh / bands + 1);
      }
      const columns = 12;
      for (let i = 0; i < columns; i += 2) {
        ctx.fillStyle = "rgba(255,255,255,0.045)";
        ctx.fillRect(x0 + (i * gw) / columns, y0, gw / columns, gh);
      }
      // Grass grain: short blades, lighter and darker, over the whole floor.
      let seed = 7;
      const rnd = () => {
        seed = (seed * 16807) % 2147483647;
        return seed / 2147483647;
      };
      for (let i = 0; i < 90000; i++) {
        const x = rnd() * w;
        const y = rnd() * h;
        ctx.strokeStyle = rnd() > 0.5 ? "rgba(190,255,150,0.10)" : "rgba(0,40,10,0.14)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (rnd() - 0.5) * 3, y + 2 + rnd() * 4);
        ctx.stroke();
      }
      // Worn patches in the goal mouths and the centre.
      for (const [px, py, r] of [
        [w / 2, h / 2 - hl + 4 * s, 7 * s],
        [w / 2, h / 2 + hl - 4 * s, 7 * s],
        [w / 2, h / 2, 6 * s],
      ] as const) {
        const g = ctx.createRadialGradient(px, py, 0, px, py, r);
        g.addColorStop(0, "rgba(120,110,50,0.16)");
        g.addColorStop(1, "rgba(120,110,50,0)");
        ctx.fillStyle = g;
        ctx.fillRect(px - r, py - r, 2 * r, 2 * r);
      }

      ctx.translate(w / 2, h / 2);
      ctx.strokeStyle = COLORS.line;
      ctx.fillStyle = COLORS.line;
      ctx.lineWidth = 0.26 * s;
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
        ctx.strokeRect(
          -20.16 * s,
          Math.min(goalLine, goalLine - dir * 16.5 * s),
          40.32 * s,
          16.5 * s,
        );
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
          const start =
            dir === 1 ? (side === 1 ? Math.PI : -Math.PI / 2) : side === 1 ? Math.PI / 2 : 0;
          ctx.arc(side * hw, goalLine, 1 * s, start, start + Math.PI / 2);
          ctx.stroke();
        }
      }
    },
    false,
  );
  const image = new Image(); image.crossOrigin = "anonymous";
  image.onload = () => {
    const canvas = texture.image as HTMLCanvasElement;
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    // Photograph tiles only the grass, preserving the white painted markings above it.
    const markings = document.createElement("canvas"); markings.width = w; markings.height = h;
    markings.getContext("2d")?.drawImage(canvas, 0, 0);
    ctx.save(); ctx.globalCompositeOperation = "soft-light"; ctx.globalAlpha = 0.6;
    const tile = 4 * FIELD.pxPerM;
    for (let x = 0; x < w; x += tile) for (let y = 0; y < h; y += tile) ctx.drawImage(image, x, y, tile, tile);
    ctx.restore();
    // Restore bright paint from the base texture without covering the photographic detail.
    const paint = markings.getContext("2d");
    if (paint) {
      const pixels = paint.getImageData(0, 0, w, h);
      for (let i = 0; i < pixels.data.length; i += 4) if ((pixels.data[i] ?? 0) < 210 || (pixels.data[i + 2] ?? 0) < 210) pixels.data[i + 3] = 0;
      paint.putImageData(pixels, 0, 0); ctx.drawImage(markings, 0, 0);
    }
    texture.needsUpdate = true; onLoaded();
  };
  image.src = grassDiffuse.url;
  return texture;
}
