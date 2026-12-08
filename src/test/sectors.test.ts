import { describe, expect, it } from "vitest";
import {
  SECTORS,
  TIERS,
  formatPrice,
  getSector,
  ledMessages,
  sectorsOfTier,
  type SectorId,
} from "@/lib/sectors";

describe("ticket prices", () => {
  it("has exactly the eight sectors on sale", () => {
    expect(SECTORS.map((s) => s.name).sort()).toEqual(
      [
        "Inferior Norte",
        "Inferior Sul",
        "Inferior Leste",
        "Inferior Oeste",
        "Superior Norte",
        "Superior Sul",
        "Superior Leste",
        "Superior Oeste",
      ].sort(),
    );
  });

  const expected: [SectorId, string][] = [
    ["inferior-norte", "R$ 220"],
    ["superior-norte", "R$ 140"],
    ["inferior-sul", "R$ 220"],
    ["superior-sul", "R$ 140"],
    ["inferior-leste", "R$ 360"],
    ["superior-leste", "R$ 240"],
    ["inferior-oeste", "R$ 360"],
    ["superior-oeste", "R$ 240"],
  ];
  it.each(expected)("%s costs %s", (id, price) => {
    expect(formatPrice(getSector(id).price)).toBe(price);
  });
});

describe("rings", () => {
  it("splits the sectors into Anel Inferior and Anel Superior, four each", () => {
    expect(TIERS.map((t) => t.name)).toEqual(["Anel Inferior", "Anel Superior"]);
    expect(sectorsOfTier("inferior")).toHaveLength(4);
    expect(sectorsOfTier("superior")).toHaveLength(4);
  });
  it("labels the seat height by ring", () => {
    expect(getSector("inferior-leste").heightLabel).toBe("Visão próxima ao gramado");
    expect(getSector("superior-leste").heightLabel).toBe("Visão mais alta e panorâmica do campo");
  });
});

describe("LED ribbons of the 3D stadium", () => {
  it("announces each ring from its cheapest sector, and the boxes from R$ 550", () => {
    expect(ledMessages()).toEqual({
      inferior: "SUPERCOPA REI • ANEL INFERIOR A PARTIR DE R$ 220",
      camarotes: "SUPERCOPA REI • CAMAROTES VIP A PARTIR DE R$ 550",
      superior: "SUPERCOPA REI • ANEL SUPERIOR A PARTIR DE R$ 140",
    });
  });
});
