import { describe, expect, it } from "vitest";
import { SECTORS, getSector } from "@/lib/sectors";
import {
  BOWL,
  PITCH_CENTRE,
  ROOF,
  TIER_SHAPES,
  lookAngles,
  seatPosition,
  tierBack,
} from "@/lib/stadium-geometry";

describe("3D camera seat of each sector", () => {
  it("gives each of the 8 sectors its own seat", () => {
    const seats = new Set(SECTORS.map((s) => seatPosition(s).join(",")));
    expect(seats.size).toBe(8);
  });

  it("puts each side on its side of the pitch", () => {
    for (const tier of ["inferior", "superior"] as const) {
      const [nx, , nz] = seatPosition({ tier, side: "norte" });
      const [sx, , sz] = seatPosition({ tier, side: "sul" });
      const [lx, , lz] = seatPosition({ tier, side: "leste" });
      const [ox, , oz] = seatPosition({ tier, side: "oeste" });
      expect(nz).toBeLessThan(-BOWL.b);
      expect(sz).toBeGreaterThan(BOWL.b);
      expect(lx).toBeGreaterThan(BOWL.a);
      expect(ox).toBeLessThan(-BOWL.a);
      expect(Math.abs(nx) + Math.abs(sx) + Math.abs(lz) + Math.abs(oz)).toBeCloseTo(0);
    }
  });

  it("seats the Superior ring higher and further back than the Inferior ring", () => {
    for (const side of ["norte", "sul", "leste", "oeste"] as const) {
      const low = seatPosition({ tier: "inferior", side });
      const high = seatPosition({ tier: "superior", side });
      expect(high[1]).toBeGreaterThan(low[1] + 15);
      expect(Math.hypot(high[0], high[2])).toBeGreaterThan(Math.hypot(low[0], low[2]));
    }
  });

  it("keeps every seat inside its own stand and under the roof", () => {
    for (const s of SECTORS) {
      const shape = TIER_SHAPES[s.tier];
      const y = seatPosition(s)[1];
      expect(y).toBeGreaterThan(shape.y0);
      expect(y).toBeLessThan(tierBack(s.tier).y + 2);
      expect(y).toBeLessThan(ROOF.innerY);
    }
  });

  it("aims the camera at the centre of the pitch, looking down", () => {
    const north = lookAngles(seatPosition(getSector("superior-norte")), PITCH_CENTRE);
    // From the north stand the pitch centre is due south (+z): a half turn from -z.
    expect(Math.abs(north.yaw)).toBeCloseTo(Math.PI);
    expect(north.pitch).toBeLessThan(0);
    const east = lookAngles(seatPosition(getSector("inferior-leste")), PITCH_CENTRE);
    expect(east.yaw).toBeCloseTo(Math.PI / 2);
    expect(east.pitch).toBeLessThan(0);
  });
});
