import { describe, expect, it } from "vitest";
import { SECTORS, formatPrice, getSector } from "@/lib/sectors";

describe("ticket prices", () => {
  it("has exactly the four sectors on sale", () => {
    expect(SECTORS.map((s) => s.name)).toEqual([
      "Setor Norte",
      "Setor Sul",
      "Setor Leste",
      "Camarote VIP",
    ]);
  });
  it("Setor Norte costs R$ 150", () => {
    expect(formatPrice(getSector("norte").price)).toBe("R$ 150");
  });
  it("Setor Sul costs R$ 150", () => {
    expect(formatPrice(getSector("sul").price)).toBe("R$ 150");
  });
  it("Setor Leste costs R$ 280", () => {
    expect(formatPrice(getSector("leste").price)).toBe("R$ 280");
  });
  it("Camarote VIP costs R$ 550", () => {
    expect(formatPrice(getSector("vip").price)).toBe("R$ 550");
  });
});
