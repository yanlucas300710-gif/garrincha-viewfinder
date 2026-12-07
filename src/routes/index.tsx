import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { CheckCircle2, Info, Rotate3d } from "lucide-react";

import { StadiumMap } from "@/components/StadiumMap";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatPrice, getSector, streetViewUrl, type SectorId } from "@/lib/sectors";

const TITLE = "Ingressos — Arena BRB Mané Garrincha";
const DESCRIPTION =
  "Escolha seu setor no mapa da Arena BRB Mané Garrincha, veja a vista em 360° e garanta seu ingresso.";

export const Route = createFileRoute("/")({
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
  const [selected, setSelected] = useState<SectorId>("norte");
  const [confirmed, setConfirmed] = useState(false);
  const sector = getSector(selected);
  const viewUrl = streetViewUrl(
    sector,
    import.meta.env["VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_BROWSER_KEY"] as string | undefined,
  );

  return (
    <div className="min-h-screen bg-(image:--gradient-night) bg-fixed">
      <main className="mx-auto w-full max-w-md px-4 pt-6 pb-10">
        <header className="mb-6">
          <p className="text-xs font-semibold tracking-[0.2em] text-primary uppercase">
            Brasília · DF
          </p>
          <h1 className="mt-1 font-display text-4xl leading-none font-extrabold tracking-wide uppercase">
            Arena BRB
            <br />
            Mané Garrincha
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Toque em um setor para ver o preço e a vista do lugar.
          </p>
        </header>

        <section aria-labelledby="mapa" className="rounded-2xl border border-border bg-card/60 p-4">
          <h2 id="mapa" className="mb-3 font-display text-xl font-bold tracking-wide uppercase">
            Escolha seu setor
          </h2>
          <StadiumMap selected={selected} onSelect={setSelected} />
        </section>

        <section aria-labelledby="visao" className="mt-6">
          <div className="mb-3 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
            <div className="min-w-0">
              <h2 id="visao" className="font-display text-2xl font-bold tracking-wide uppercase">
                Visão do seu assento
              </h2>
              <p className="truncate text-sm text-muted-foreground" data-testid="selected-sector">
                {sector.name} · {formatPrice(sector.price)}
              </p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-xs font-medium">
              <Rotate3d className="size-3.5 text-primary" aria-hidden="true" />
              360°
            </span>
          </div>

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
            <DialogDescription>{sector.description}</DialogDescription>
          </DialogHeader>
          <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2 rounded-xl border border-border bg-secondary p-4 text-sm">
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
