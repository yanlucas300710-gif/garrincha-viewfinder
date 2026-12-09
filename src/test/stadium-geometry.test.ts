import { describe, expect, it } from "vitest";
import { SECTORS, getSector } from "@/lib/sectors";
import {
  BOWL,
  PRESS,
  ACCESS,
  ROOF as ELLIPTIC_ROOF,
  roofOpening,
  roofSurface,
  accessOpening,
  accessCentres,
  CORNER_ACCESS_VERTICES,
  PITCH,
  RUNOFF,
  DUGOUT,
  CEREMONY,
  AFTERNOON,
  PITCH_CENTRE,
  ROOF,
  SCREEN,
  TIER_SHAPES,
  aerialPosition,
  aisleRails,
  divePath,
  lookAngles,
  pathPoint,
  seatPosition,
  sectorSeats,
  standHeight,
  tierBack,
  underRoof,
  ringPoint,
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

describe("realism and pitch clearance", () => {
  it("leaves 4 to 6 metres from every inner wall point to the pitch including corners", () => {
    for (let i = 0; i < 768; i++) {
      const [x, z] = ringPoint((i * Math.PI * 2) / 768, 0);
      const clearance = Math.hypot(
        Math.max(Math.abs(x) - PITCH.halfWidth, 0),
        Math.max(Math.abs(z) - PITCH.halfLength, 0),
      );
      expect(clearance).toBeGreaterThanOrEqual(4);
      expect(clearance).toBeLessThanOrEqual(6);
    }
    expect(RUNOFF.margin).toBe(5);
  });

  it("keeps both 16-metre dugouts outside the west touchline on opposite sides of halfway", () => {
    expect(DUGOUT.centresZ).toEqual([-12, 12]);
    expect(DUGOUT.x + DUGOUT.depth / 2).toBeLessThan(-34);
    expect(DUGOUT.x - DUGOUT.depth / 2).toBeGreaterThan(-BOWL.a);
    expect(Math.abs(DUGOUT.centresZ[0]) - DUGOUT.length / 2).toBeGreaterThan(0);
    expect(DUGOUT.height).toBe(2.5);
  });

  it("places giant number-10 shirts north and south with the whole ceremony facing west", () => {
    expect(CEREMONY.shirtWidth).toBe(30);
    expect(CEREMONY.shirtLength).toBe(26);
    expect(CEREMONY.shirtZ).toEqual([-18, 18]);
    expect(CEREMONY.facingYaw).toBe(-Math.PI / 2);
    expect(CEREMONY.shirtYaw).toBe(Math.PI / 2);
    for (const z of CEREMONY.shirtZ) {
      expect(Math.abs(z) + CEREMONY.shirtLength / 2).toBeLessThan(PITCH.halfLength);
      expect(Math.abs(z) - CEREMONY.shirtLength / 2).toBeGreaterThan(CEREMONY.pedestalWidth / 2);
    }
    expect(CEREMONY.shirtWidth / (PITCH.halfWidth * 2)).toBeGreaterThan(0.4);
    expect(CEREMONY.archX).toBeGreaterThan(0);
    expect(CEREMONY.archHeight).toBeGreaterThan(CEREMONY.pedestalHeight + CEREMONY.trophyHeight);
    expect(CEREMONY.playerX).toBeGreaterThan(CEREMONY.archX);
    expect(CEREMONY.playerHeight).toBe(2.1);
  });

  it("uses a warm afternoon sun at 16h from the west for diagonal shadows", () => {
    expect(AFTERNOON.hour).toBe(16);
    expect(AFTERNOON.sun[0]).toBeLessThan(0);
    expect(AFTERNOON.sun[1]).toBeGreaterThan(0);
    expect(AFTERNOON.sun[2]).toBeLessThan(0);
  });
});

describe("individual chairs", () => {
  it("fills every sector with thousands of chairs, on its own side", () => {
    let total = 0;
    for (const s of SECTORS) {
      const seats = sectorSeats(s);
      const count = seats.length / 4;
      total += count;
      expect(count).toBeGreaterThan(3000);
      const [cx, , cz] = seatPosition(s);
      for (let i = 0; i < count; i += 97) {
        // Same side of the pitch as the sector's camera seat.
        expect(seats[i * 4]! * cx + seats[i * 4 + 2]! * cz).toBeGreaterThan(0);
      }
    }
    expect(total).toBeGreaterThan(40000);
  });

  it("stands every chair on a step of its ring", () => {
    for (const s of SECTORS) {
      const seats = sectorSeats(s);
      for (let i = 0; i < seats.length / 4; i += 53) {
        const y = seats[i * 4 + 1]!;
        const floor = standHeight(seats[i * 4]!, seats[i * 4 + 2]!);
        // The last rows of the Inferior ring sit under the overhang of the Superior ring.
        if (s.tier === "inferior" && floor > y + 5) continue;
        expect(Math.abs(y - floor)).toBeLessThan(0.05);
      }
    }
  });

  it("leaves the camera seat inside a block of chairs, away from the stairs", () => {
    for (const tier of ["inferior", "superior"] as const) {
      const rails = aisleRails(tier);
      expect(rails.length / 6).toBeGreaterThan(50);
      for (const side of ["norte", "sul", "leste", "oeste"] as const) {
        const [x, , z] = seatPosition({ tier, side });
        for (let i = 0; i < rails.length; i += 6) {
          expect(Math.hypot(rails[i]! - x, rails[i + 2]! - z)).toBeGreaterThan(3);
        }
      }
    }
  });
});

describe("aerial view and the dive into a seat", () => {
  it("looks from high above the centre, higher on narrow screens", () => {
    const phone = aerialPosition(0.46, 0.15);
    const desktop = aerialPosition(1.8, 0.15);
    expect(phone[0]).toBe(0);
    expect(phone[1]).toBeGreaterThan(desktop[1]);
    expect(desktop[1]).toBeGreaterThan(ROOF.outerY + 100);
  });

  it("lands exactly on the sector's seat without cutting through roof, stands or screens", () => {
    for (const aspect of [0.46, 1.8]) {
      for (const s of SECTORS) {
        const seat = seatPosition(s);
        const path = divePath(aerialPosition(aspect, 0.15), seat);
        expect(pathPoint(path, 1)).toEqual([...seat]);
        for (let i = 0; i <= 300; i++) {
          const [x, y, z] = pathPoint(path, i / 300);
          // Through the opening over the pitch; under the roof only below its inner ring.
          if (underRoof(x, z)) expect(y).toBeLessThan(ROOF.innerY - 3);
          if (i < 294) expect(y).toBeGreaterThan(standHeight(x, z) + 1.5);
          const atScreen =
            Math.abs(x) < SCREEN.width / 2 + 1 && Math.abs(Math.abs(z) - SCREEN.z) < 2;
          if (atScreen) expect(y).toBeLessThan(SCREEN.y - SCREEN.height / 2 - 1.5);
        }
      }
    }
  });
});


describe("reference architecture", () => {
  it("keeps every point of the opening on a continuous true ellipse", () => {
    for (let i = 0; i <= 768; i++) {
      const theta = i * Math.PI * 2 / 768;
      const [x, z] = roofOpening(theta);
      expect((x / ELLIPTIC_ROOF.innerX) ** 2 + (z / ELLIPTIC_ROOF.innerZ) ** 2).toBeCloseTo(1, 10);
      const p = roofSurface(theta, 0);
      expect(p).toEqual([x, ROOF.innerY, z]);
    }
    const first = roofSurface(0, 0.5), last = roofSurface(Math.PI * 2, 0.5);
    first.forEach((v, i) => expect(v).toBeCloseTo(last[i] ?? 0, 8));
  });
  it("repeats symmetric access openings in both tiers but leaves row 14 intact", () => {
    expect(accessCentres()).toHaveLength(12);
    for (const tier of ["inferior", "superior"] as const) {
      for (const t of accessCentres()) {
        expect(accessOpening(tier, ACCESS.firstRow, t)).toBe(true);
        expect(accessOpening(tier, 14, t)).toBe(false);
      }
    }
    expect(accessOpening("inferior", 0, 96)).toBe(true);
    expect(accessOpening("superior", 0, 96)).toBe(false);
    for (const corner of CORNER_ACCESS_VERTICES) {
      expect(accessCentres()).toContain(corner);
      expect(accessOpening("inferior", ACCESS.firstRow, corner)).toBe(true);
      expect(accessOpening("inferior", 14, corner)).toBe(false);
    }
  });
  it("keeps both big screens level and attached to the inner roof above north and south", () => {
    expect(SCREEN.x).toBe(0);
    expect(SCREEN.yaw).toBe(0);
    expect(SCREEN.z).toBeCloseTo(ROOF.innerZ + 0.8);
    expect(SCREEN.y + SCREEN.height / 2).toBeLessThanOrEqual(ROOF.innerY);
  });
  it("suspends the press gallery on the west side below the roof", () => {
    expect(PRESS.x).toBeLessThan(-PITCH.halfWidth);
    expect(PRESS.y + PRESS.height / 2).toBeLessThan(ROOF.innerY);
  });
});
