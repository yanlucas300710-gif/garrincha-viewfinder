import {
  SECTORS,
  TIERS,
  formatPrice,
  getSector,
  sectorsOfTier,
  type SectorId,
  type Side,
  type Tier,
} from "@/lib/sectors";
import { cn } from "@/lib/utils";

const C = 190;
const GAP = 4;

// Inner ring = Anel Inferior, outer ring = Anel Superior.
const RINGS: Record<Tier, { rIn: number; rOut: number }> = {
  inferior: { rIn: 72, rOut: 122 },
  superior: { rIn: 126, rOut: 184 },
};

// Centre angle of each side in SVG degrees (0 = east, 90 = south).
const ANGLES: Record<Side, number> = { norte: -90, leste: 0, sul: 90, oeste: 180 };

function point(r: number, deg: number): string {
  const rad = (deg * Math.PI) / 180;
  return `${(C + r * Math.cos(rad)).toFixed(2)} ${(C + r * Math.sin(rad)).toFixed(2)}`;
}

function arc(center: number, rIn: number, rOut: number): string {
  const a = center - 45 + GAP / 2;
  const b = center + 45 - GAP / 2;
  return `M ${point(rOut, a)} A ${rOut} ${rOut} 0 0 1 ${point(rOut, b)} L ${point(rIn, b)} A ${rIn} ${rIn} 0 0 0 ${point(rIn, a)} Z`;
}

function labelPos(center: number, rIn: number, rOut: number): { x: number; y: number } {
  const rad = (center * Math.PI) / 180;
  const r = (rOut + rIn) / 2;
  return { x: C + r * Math.cos(rad), y: C + r * Math.sin(rad) };
}

type Props = { selected: SectorId; onSelect: (id: SectorId) => void };

export function StadiumMap({ selected, onSelect }: Props) {
  const current = getSector(selected);

  return (
    <div>
      <svg
        viewBox="0 0 380 380"
        className="mx-auto block w-full max-w-sm drop-shadow-(--shadow-stadium)"
        role="group"
        aria-label="Mapa do estádio"
      >
        <circle cx={C} cy={C} r={188} className="fill-none stroke-primary/40" strokeWidth={1} strokeDasharray="2 5" />
        {SECTORS.map((s) => {
          const active = s.id === selected;
          const ring = RINGS[s.tier];
          const angle = ANGLES[s.side];
          const pos = labelPos(angle, ring.rIn, ring.rOut);
          return (
            <g
              key={s.id}
              role="button"
              tabIndex={0}
              aria-pressed={active}
              aria-label={`${s.name}, ${formatPrice(s.price)} (mapa)`}
              data-sector={s.id}
              onClick={() => onSelect(s.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelect(s.id);
                }
              }}
              className="group cursor-pointer outline-hidden"
            >
              <path
                d={arc(angle, ring.rIn, ring.rOut)}
                className={cn(
                  "stroke-background transition-colors duration-200 group-focus-visible:stroke-ring",
                  active
                    ? "fill-primary"
                    : s.tier === "inferior"
                      ? "fill-stand group-hover:fill-stand-hover"
                      : "fill-stand-upper group-hover:fill-stand-hover",
                )}
                strokeWidth={2}
              />
              <text
                x={pos.x}
                y={pos.y - 2}
                textAnchor="middle"
                className={cn(
                  "pointer-events-none font-display text-[14px] font-bold tracking-wider uppercase",
                  active ? "fill-primary-foreground" : "fill-foreground",
                )}
              >
                {s.short}
              </text>
              <text
                x={pos.x}
                y={pos.y + 11}
                textAnchor="middle"
                className={cn(
                  "pointer-events-none text-[10px] font-semibold",
                  active ? "fill-primary-foreground" : "fill-muted-foreground",
                )}
              >
                {formatPrice(s.price)}
              </text>
            </g>
          );
        })}

        {/* Pitch */}
        <g aria-hidden="true">
          <rect x={155} y={136} width={70} height={108} rx={3} className="fill-pitch" />
          <rect x={155} y={136} width={70} height={108} rx={3} className="fill-none stroke-pitch-line" strokeWidth={1.5} />
          <line x1={155} y1={190} x2={225} y2={190} className="stroke-pitch-line" strokeWidth={1.5} />
          <circle cx={190} cy={190} r={11} className="fill-none stroke-pitch-line" strokeWidth={1.5} />
          <rect x={174} y={136} width={32} height={14} className="fill-none stroke-pitch-line" strokeWidth={1.5} />
          <rect x={174} y={230} width={32} height={14} className="fill-none stroke-pitch-line" strokeWidth={1.5} />
        </g>
      </svg>

      <ul className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <li className="flex items-center gap-1.5">
          <span className="size-2.5 shrink-0 rounded-full bg-stand ring-1 ring-border" aria-hidden="true" />
          Anel Inferior (por dentro)
        </li>
        <li className="flex items-center gap-1.5">
          <span className="size-2.5 shrink-0 rounded-full bg-stand-upper ring-1 ring-border" aria-hidden="true" />
          Anel Superior (por fora)
        </li>
      </ul>

      <div
        role="tablist"
        aria-label="Anel do estádio"
        className="mt-5 grid grid-cols-2 gap-1 rounded-xl border border-border bg-secondary p-1"
      >
        {TIERS.map((t) => {
          const active = t.id === current.tier;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onSelect(`${t.id}-${current.side}`)}
              className={cn(
                "min-w-0 truncate rounded-lg px-3 py-2.5 font-display text-base font-bold tracking-wide uppercase transition-colors outline-hidden focus-visible:ring-3 focus-visible:ring-ring",
                active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t.name}
            </button>
          );
        })}
      </div>

      <div role="tabpanel" className="mt-3 grid grid-cols-2 gap-2.5">
        {sectorsOfTier(current.tier).map((s) => {
          const active = s.id === selected;
          return (
            <button
              key={s.id}
              type="button"
              aria-pressed={active}
              onClick={() => onSelect(s.id)}
              className={cn(
                "min-w-0 rounded-xl border px-3.5 py-3 text-left transition-colors outline-hidden focus-visible:ring-3 focus-visible:ring-ring",
                active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-card-foreground hover:bg-accent",
              )}
            >
              <span className="block truncate font-display text-lg leading-tight font-bold tracking-wide uppercase">
                {s.name}
              </span>
              <span className={cn("mt-0.5 block text-sm font-medium", !active && "text-muted-foreground")}>
                {formatPrice(s.price)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
