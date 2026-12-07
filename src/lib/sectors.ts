export type Tier = "inferior" | "superior";
export type Side = "norte" | "sul" | "leste" | "oeste";
export type SectorId = `${Tier}-${Side}`;

export type TierInfo = {
  id: Tier;
  /** Tab label. */
  name: string;
  /** Prefix of the sector name, e.g. "Inferior". */
  short: string;
  /** Badge text describing how high the seat is. */
  heightLabel: string;
};

export type Sector = {
  id: SectorId;
  tier: Tier;
  side: Side;
  /** Full name, e.g. "Superior Norte". */
  name: string;
  /** Side only, e.g. "Norte". */
  short: string;
  price: number;
  heightLabel: string;
};

export const TIERS: readonly TierInfo[] = [
  {
    id: "inferior",
    name: "Anel Inferior",
    short: "Inferior",
    heightLabel: "Visão próxima ao gramado",
  },
  {
    id: "superior",
    name: "Anel Superior",
    short: "Superior",
    heightLabel: "Visão mais alta e panorâmica do campo",
  },
];

// The 3D seat of each sector is derived from its ring and side in `stadium-geometry.ts`.
const SIDES: readonly { id: Side; short: string }[] = [
  { id: "norte", short: "Norte" },
  { id: "sul", short: "Sul" },
  { id: "leste", short: "Leste" },
  { id: "oeste", short: "Oeste" },
];

const PRICES: Record<Tier, Record<Side, number>> = {
  inferior: { norte: 220, sul: 220, leste: 360, oeste: 360 },
  superior: { norte: 140, sul: 140, leste: 240, oeste: 240 },
};

export const SECTORS: readonly Sector[] = TIERS.flatMap((tier) =>
  SIDES.map(
    (side): Sector => ({
      id: `${tier.id}-${side.id}`,
      tier: tier.id,
      side: side.id,
      name: `${tier.short} ${side.short}`,
      short: side.short,
      price: PRICES[tier.id][side.id],
      heightLabel: tier.heightLabel,
    }),
  ),
);

export const DEFAULT_SECTOR: SectorId = "inferior-norte";

export function isSectorId(value: unknown): value is SectorId {
  return typeof value === "string" && SECTORS.some((s) => s.id === value);
}

export function getSector(id: SectorId): Sector {
  const found = SECTORS.find((s) => s.id === id);
  if (!found) throw new Error(`Unknown sector: ${id}`);
  return found;
}

export function sectorsOfTier(tier: Tier): Sector[] {
  return SECTORS.filter((s) => s.tier === tier);
}

export function formatPrice(value: number): string {
  return `R$ ${value.toLocaleString("pt-BR")}`;
}
