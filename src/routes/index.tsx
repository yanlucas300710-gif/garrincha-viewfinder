import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { CheckCircle2, Info, Mountain, Rotate3d, Sprout } from "lucide-react";

import { StadiumMap } from "@/components/StadiumMap";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DEFAULT_SECTOR,
  formatPrice,
  getSector,
  isSectorId,
  streetViewUrl,
  type SectorId,
} from "@/lib/sectors";

const TITLE = "Supercopa Rei — Ingressos | Arena BRB Mané Garrincha";
const DESCRIPTION =
  "Compre seu ingresso para a Supercopa Rei na Arena BRB Mané Garrincha: escolha entre Anel Inferior e Superior e veja a vista 360° do setor.";

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>): { setor?: string } => {
    const value = search["setor"];
    return typeof value === "string" ? { setor: value } : {};
  },
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const { setor } = Route.useSearch();
  const navigate = Route.useNavigate();
  const selected: SectorId = isSectorId(setor) ? setor : DEFAULT_SECTOR;
  const [confirmed, setConfirmed] = useState(false);
  const sector = getSector(selected);
  const viewUrl = streetViewUrl(
    sector,
    import.meta.env["VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_BROWSER_KEY"] as string | undefined,
  );
  const HeightIcon = sector.tier === "superior" ? Mountain : Sprout;

  const select = (id: SectorId) => {
    void navigate({ to: ".", search: { setor: id }, replace: true, resetScroll: false });
  };

  return (
    <div className="min-h-screen bg-(image:--gradient-night) bg-fixed">
      <header className="border-b border-primary/40 bg-background/80 backdrop-blur-sm">
        <div className="mx-auto w-full max-w-md px-4 py-3">
          <p className="text-center font-display text-sm leading-tight font-bold tracking-[0.14em] text-primary uppercase">
            Supercopa Rei <span aria-hidden="true">•</span> Arena BRB Mané Garrincha
          </p>
        </div>
        <div className="h-0.5 bg-(image:--gradient-gold)" aria-hidden="true" />
      </header>

      <main className="mx-auto w-full max-w-md px-4 pt-6 pb-10">
        <div className="mb-6">
          <p className="text-xs font-semibold tracking-[0.2em] text-primary uppercase">
            Ingressos oficiais · Brasília, DF
          </p>
          <h1 className="mt-1 font-display text-5xl leading-none font-extrabold tracking-wide uppercase">
            Supercopa <span className="text-primary">Rei</span>
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Toque em um setor para ver o preço e a vista do lugar.
          </p>
        </div>

        <section aria-labelledby="mapa" className="rounded-2xl border border-border bg-card/60 p-4">
          <h2 id="mapa" className="mb-3 font-display text-xl font-bold tracking-wide uppercase">
            Escolha seu setor
          </h2>
          <StadiumMap selected={selected} onSelect={select} />
        </section>

        <section aria-labelledby="visao" className="mt-6">
          <div className="mb-3 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
            <div className="min-w-0">
              <h2
                id="visao"
                data-testid="view-title"
                className="font-display text-2xl leading-tight font-bold tracking-wide uppercase"
              >
                Visão do Assento: <span className="text-primary">{sector.name}</span>
              </h2>
              <p className="truncate text-sm text-muted-foreground" data-testid="selected-sector">
                {sector.tier === "superior" ? "Anel Superior" : "Anel Inferior"} ·{" "}
                {formatPrice(sector.price)}
              </p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-xs font-medium">
              <Rotate3d className="size-3.5 text-primary" aria-hidden="true" />
              360°
            </span>
          </div>

          <p
            data-testid="height-badge"
            className="mb-3 inline-flex max-w-full items-center gap-2 rounded-full border border-primary/50 bg-primary/10 px-3 py-1.5 text-sm font-semibold text-primary"
          >
            <HeightIcon className="size-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0">{sector.heightLabel}</span>
          </p>

          <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-(--shadow-stadium)">
            {viewUrl ? (
              <iframe
                key={sector.id}
                title={`Vista 360° — ${sector.name}`}
                src={viewUrl}
                loading="lazy"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
                className="block h-[28rem] w-full border-0 sm:h-[34rem]"
              />
            ) : (
              <div className="flex h-[28rem] items-center justify-center px-6 text-center text-sm text-muted-foreground">
                A vista 360° não está disponível no momento.
              </div>
            )}
          </div>

          <p className="mt-3 flex gap-2 rounded-xl border border-border bg-card/60 p-3 text-sm text-muted-foreground">
            <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
            <span>
              O ângulo da vista muda conforme o setor que você tocar no mapa. Arraste a imagem para
              olhar ao redor. Por enquanto, a imagem é uma vista externa do estádio.
            </span>
          </p>
        </section>

        <button
          type="button"
          onClick={() => setConfirmed(true)}
          className="mt-6 w-full rounded-2xl bg-success px-5 py-4 font-display text-xl font-bold tracking-wide text-success-foreground uppercase shadow-(--shadow-cta) transition-transform outline-hidden hover:brightness-110 focus-visible:ring-3 focus-visible:ring-ring active:scale-[0.98]"
        >
          Garantir Ingresso neste Setor
        </button>
        <p className="mt-2 text-center text-xs text-muted-foreground">
          {sector.name} · {formatPrice(sector.price)} por ingresso
        </p>
      </main>

      <Dialog open={confirmed} onOpenChange={setConfirmed}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader>
            <CheckCircle2 className="mx-auto mb-1 size-10 text-success sm:mx-0" aria-hidden="true" />
            <DialogTitle className="font-display text-2xl tracking-wide uppercase">
              Ingresso reservado
            </DialogTitle>
            <DialogDescription>{sector.heightLabel}.</DialogDescription>
          </DialogHeader>
          <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2 rounded-xl border border-border bg-secondary p-4 text-sm">
            <dt className="text-muted-foreground">Evento</dt>
            <dd className="text-right font-medium">Supercopa Rei</dd>
            <dt className="text-muted-foreground">Local</dt>
            <dd className="text-right font-medium">Arena BRB Mané Garrincha</dd>
            <dt className="text-muted-foreground">Setor</dt>
            <dd className="text-right font-medium">{sector.name}</dd>
            <dt className="text-muted-foreground">Valor</dt>
            <dd className="text-right font-display text-xl font-bold">{formatPrice(sector.price)}</dd>
          </dl>
          <p className="text-xs text-muted-foreground">
            Nenhuma cobrança foi feita. O pagamento ainda não está disponível.
          </p>
          <DialogFooter>
            <button
              type="button"
              onClick={() => setConfirmed(false)}
              className="w-full rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground outline-hidden focus-visible:ring-3 focus-visible:ring-ring"
            >
              Fechar
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
