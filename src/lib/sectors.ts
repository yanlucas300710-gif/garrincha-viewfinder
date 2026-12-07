export type SectorId = "norte" | "sul" | "leste" | "vip";

export type Sector = {
  id: SectorId;
  name: string;
  short: string;
  price: number;
  description: string;
  /** Street View camera: a point just outside the stadium, looking at it. */
  view: { lat: number; lng: number; heading: number };
};

// Stadium centre from Google Places: -15.78356, -47.8992446
export const SECTORS: readonly Sector[] = [
  {
    id: "norte",
    name: "Setor Norte",
    short: "Norte",
    price: 150,
    description: "Atrás do gol, no meio da torcida.",
    view: { lat: -15.78166, lng: -47.89924, heading: 180 },
  },
  {
    id: "sul",
    name: "Setor Sul",
    short: "Sul",
    price: 150,
    description: "Atrás do gol, clima de arquibancada.",
    view: { lat: -15.78546, lng: -47.89924, heading: 0 },
  },
  {
    id: "leste",
    name: "Setor Leste",
    short: "Leste",
    price: 280,
    description: "Lateral do campo, visão completa do jogo.",
    view: { lat: -15.78356, lng: -47.89727, heading: 270 },
  },
  {
    id: "vip",
    name: "Camarote VIP",
    short: "VIP",
    price: 550,
    description: "Lateral oeste, com serviço exclusivo.",
    view: { lat: -15.78356, lng: -47.90122, heading: 90 },
  },
];

export function getSector(id: SectorId): Sector {
  const found = SECTORS.find((s) => s.id === id);
  if (!found) throw new Error(`Unknown sector: ${id}`);
  return found;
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
    pitch: "8",
    fov: "90",
    language: "pt-BR",
    region: "BR",
  });
  return `https://www.google.com/maps/embed/v1/streetview?${params.toString()}`;
}
