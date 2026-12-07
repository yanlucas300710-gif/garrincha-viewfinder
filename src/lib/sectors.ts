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
  /** Street View camera tilt and zoom for this ring. */
  pitch: number;
  fov: number;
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
  /** Street View camera: a point just outside the stadium, looking at it. */
  view: { lat: number; lng: number; heading: number; pitch: number; fov: number };
};

export const TIERS: readonly TierInfo[] = [
  {
    id: "inferior",
    name: "Anel Inferior",
    short: "Inferior",
    heightLabel: "Visão próxima ao gramado",
    pitch: 4,
    fov: 80,
  },
  {
    id: "superior",
    name: "Anel Superior",
    short: "Superior",
    heightLabel: "Visão mais alta e panorâmica do campo",
    pitch: 18,
    fov: 100,
  },
];

// Stadium centre from Google Places: -15.78356, -47.8992446
const SIDES: readonly { id: Side; short: string; lat: number; lng: number; heading: number }[] = [
  { id: "norte", short: "Norte", lat: -15.78166, lng: -47.89924, heading: 180 },
  { id: "sul", short: "Sul", lat: -15.78546, lng: -47.89924, heading: 0 },
  { id: "leste", short: "Leste", lat: -15.78356, lng: -47.89727, heading: 270 },
  { id: "oeste", short: "Oeste", lat: -15.78356, lng: -47.90122, heading: 90 },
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
      view: { lat: side.lat, lng: side.lng, heading: side.heading, pitch: tier.pitch, fov: tier.fov },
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

export function streetViewUrl(sector: Sector, key: string | undefined): string | null {
  if (!key) return null;
  const params = new URLSearchParams({
    key,
    location: `${sector.view.lat},${sector.view.lng}`,
    heading: String(sector.view.heading),
    pitch: String(sector.view.pitch),
    fov: String(sector.view.fov),
    language: "pt-BR",
    region: "BR",
  });
  return `https://www.google.com/maps/embed/v1/streetview?${params.toString()}`;
}
