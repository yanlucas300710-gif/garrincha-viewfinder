// Canvas-drawn textures of the 3D stadium. Three.js materials take literal colours, not CSS tokens.
import * as THREE from "three";

import { PITCH } from "@/lib/stadium-geometry";

const TAU = Math.PI * 2;

export const COLORS = {
  seat: "#a81d27",
  concrete: "#565a66",
  concreteLight: "#8f939e",
  white: "#d9dbe2",
  glass: "#16283f",
  steel: "#c9d1dc",
  grassA: "#2f8f33",
  grassB: "#43ab3f",
  surround: "#1d5a2b",
  line: "#f4f7f2",
  navy: "#050b1f",
  gold: "#ffcf3a",
  sky: "#040813",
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
  return canvasTexture(64, 64, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, "#3a3320");
    g.addColorStop(1, "#141c2e");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = "#2a2f3a";
    ctx.fillRect(0, 0, 5, 64);
    ctx.fillStyle = "#ffe2a0";
    ctx.fillRect(12, 6, 44, 6);
  });
}

export function roofTexture() {
  return canvasTexture(128, 256, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, "#c9cbd6");
    g.addColorStop(1, "#f4f4f8");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 256);
    ctx.strokeStyle = "#6f7385";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(1.5, 0);
    ctx.lineTo(1.5, 256);
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.strokeStyle = "#8b8fa0";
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

export function screenTexture() {
  return canvasTexture(
    512,
    256,
    (ctx) => {
      const g = ctx.createLinearGradient(0, 0, 0, 256);
      g.addColorStop(0, "#13295f");
      g.addColorStop(1, "#0b1a3f");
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
export const FIELD = { halfX: 46, halfZ: 64, pxPerM: 12 } as const;

export function fieldTexture() {
  const w = FIELD.halfX * 2 * FIELD.pxPerM;
  const h = FIELD.halfZ * 2 * FIELD.pxPerM;
  return canvasTexture(
    w,
    h,
    (ctx) => {
      const s = FIELD.pxPerM;
      ctx.fillStyle = COLORS.surround;
      ctx.fillRect(0, 0, w, h);
      const hw = PITCH.halfWidth * s;
      const hl = PITCH.halfLength * s;
      const margin = 3 * s;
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
}
