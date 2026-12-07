import { SECTORS, formatPrice, type SectorId } from "@/lib/sectors";
import { cn } from "@/lib/utils";

const CX = 160;
const CY = 160;
const R_OUT = 150;
const R_IN = 92;
const GAP = 4;

// Centre angle of each sector in SVG degrees (0 = east, 90 = south).
const ANGLES: Record<SectorId, number> = { norte: -90, leste: 0, sul: 90, vip: 180 };

function point(r: number, deg: number): string {
  const rad = (deg * Math.PI) / 180;
  return `${(CX + r * Math.cos(rad)).toFixed(2)} ${(CY + r * Math.sin(rad)).toFixed(2)}`;
}

function arc(center: number): string {
  const a = center - 45 + GAP / 2;
  const b = center + 45 - GAP / 2;
  return `M ${point(R_OUT, a)} A ${R_OUT} ${R_OUT} 0 0 1 ${point(R_OUT, b)} L ${point(R_IN, b)} A ${R_IN} ${R_IN} 0 0 0 ${point(R_IN, a)} Z`;
}

function labelPos(center: number): { x: number; y: number } {
  const rad = (center * Math.PI) / 180;
  const r = (R_OUT + R_IN) / 2;
  return { x: CX + r * Math.cos(rad), y: CY + r * Math.sin(rad) };
}

type Props = { selected: SectorId; onSelect: (id: SectorId) => void };

export function StadiumMap({ selected, onSelect }: Props) {
  return (
    <div>
      <svg
        viewBox="0 0 320 320"
        className="mx-auto block w-full max-w-sm drop-shadow-(--shadow-stadium)"
        role="group"
        aria-label="Mapa do estádio"
      >
        <circle cx={CX} cy={CY} r={158} className="fill-none stroke-border" strokeWidth={1} strokeDasharray="2 5" />
        {SECTORS.map((s) => {
          const active = s.id === selected;
          const pos = labelPos(ANGLES[s.id]);
          return (
            <g
              key={s.id}
              role="button"
              tabIndex={0}
              aria-pressed={active}
              aria-label={`${s.name}, ${formatPrice(s.price)} (mapa)`}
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
                d={arc(ANGLES[s.id])}
                className={cn(
                  "stroke-background transition-colors duration-200 group-focus-visible:stroke-ring",
                  active
                    ? s.id === "vip"
                      ? "fill-vip"
                      : "fill-primary"
                    : "fill-stand group-hover:fill-stand-hover",
                )}
                strokeWidth={2}
              />
              <text
                x={pos.x}
                y={pos.y - 3}
                textAnchor="middle"
                className={cn(
                  "pointer-events-none font-display text-[15px] font-bold tracking-wider uppercase",
                  active ? (s.id === "vip" ? "fill-vip-foreground" : "fill-primary-foreground") : "fill-foreground",
                )}
              >
                {s.short}
              </text>
              <text
                x={pos.x}
                y={pos.y + 12}
                textAnchor="middle"
                className={cn(
                  "pointer-events-none text-[10px] font-medium",
                  active
                    ? s.id === "vip"
                      ? "fill-vip-foreground"
                      : "fill-primary-foreground"
                    : "fill-muted-foreground",
                )}
              >
                {formatPrice(s.price)}
              </text>
            </g>
          );
        })}

        {/* Pitch */}
        <g aria-hidden="true">
          <rect x={118} y={96} width={84} height={128} rx={4} className="fill-pitch" />
          <rect x={118} y={96} width={84} height={128} rx={4} className="fill-none stroke-pitch-line" strokeWidth={1.5} />
          <line x1={118} y1={160} x2={202} y2={160} className="stroke-pitch-line" strokeWidth={1.5} />
          <circle cx={160} cy={160} r={13} className="fill-none stroke-pitch-line" strokeWidth={1.5} />
          <rect x={141} y={96} width={38} height={17} className="fill-none stroke-pitch-line" strokeWidth={1.5} />
          <rect x={141} y={207} width={38} height={17} className="fill-none stroke-pitch-line" strokeWidth={1.5} />
        </g>
      </svg>

      <div className="mt-5 grid grid-cols-2 gap-2.5">
        {SECTORS.map((s) => {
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
                  ? s.id === "vip"
                    ? "border-vip bg-vip text-vip-foreground"
                    : "border-primary bg-primary text-primary-foreground"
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
