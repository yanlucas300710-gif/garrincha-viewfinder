import { ClientOnly, createFileRoute } from "@tanstack/react-router";
import { Suspense, lazy, useState } from "react";
import { CheckCircle2, Mountain, Plane, Sprout } from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import logoAsset from "@/assets/supercopa-rei-logo.jpg.asset.json";
import { SECTORS, formatPrice, getSector, isSectorId, type SectorId } from "@/lib/sectors";

const TITLE = "Supercopa Rei — Ingressos | Arena Elo Mané Garrincha";
const DESCRIPTION =
  "Compre seu ingresso para a Supercopa Rei na Arena Elo Mané Garrincha: veja o estádio 3D de cima, toque em um setor e mergulhe até a vista do seu assento.";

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

// Three.js only runs in the browser: load the 3D stadium lazily, behind ClientOnly.
const Stadium3D = lazy(() => import("@/components/Stadium3D"));

// Height of the floating card over the bottom of the 3D scene, in each view.
const CARD_INSETS = { aerial: 130, seat: 205 } as const;

function StadiumLoading() {
  return (
    <div className="flex h-full items-center justify-center px-6 text-center text-sm text-muted-foreground">
      Carregando o estádio 3D…
    </div>
  );
}

function Index() {
  const { setor } = Route.useSearch();
  const navigate = Route.useNavigate();
  // No sector in the address: the aerial view of the whole stadium.
  const sector = isSectorId(setor) ? getSector(setor) : null;
  const [hovered, setHovered] = useState<SectorId | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const preview = hovered ? getSector(hovered) : null;
  const HeightIcon = sector?.tier === "superior" ? Mountain : Sprout;
  const ringName = (tier: "inferior" | "superior") =>
    tier === "superior" ? "Anel Superior" : "Anel Inferior";

  const select = (id: SectorId | null) => {
    void navigate({ to: ".", search: id ? { setor: id } : {}, replace: true, resetScroll: false });
  };

  return (
    <div className="relative h-dvh overflow-hidden bg-background">
      <main className="absolute inset-0">
        <ClientOnly fallback={<StadiumLoading />}>
          <Suspense fallback={<StadiumLoading />}>
            <Stadium3D
              sector={sector}
              insets={CARD_INSETS}
              onSelect={select}
              onHover={setHovered}
            />
          </Suspense>
        </ClientOnly>
      </main>

      <header className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-center gap-3 bg-linear-to-b from-background/90 via-background/50 to-transparent px-4 pt-2 pb-6">
        <img
          src={logoAsset.url}
          alt="Símbolo dourado da Supercopa Rei"
          width={72}
          height={50}
          className="h-12 w-[4.5rem] shrink-0 object-contain"
        />
        <h1 className="max-w-72 text-left font-display text-sm leading-tight font-bold tracking-normal text-primary uppercase">
          Supercopa Rei <span aria-hidden="true">•</span> Arena Elo Mané Garrincha
        </h1>
      </header>

      {/* Sector list for keyboard and screen readers; it only shows while focused. */}
      <nav
        aria-label="Setores"
        className="sr-only z-20 focus-within:not-sr-only focus-within:absolute! focus-within:top-12 focus-within:left-3 focus-within:rounded-xl focus-within:border focus-within:border-border focus-within:bg-background focus-within:p-2"
      >
        <ul className="grid grid-cols-2 gap-1">
          {SECTORS.map((s) => (
            <li key={s.id}>
              <Button
                variant="ghost"
                type="button"
                aria-pressed={s.id === sector?.id}
                onClick={() => select(s.id)}
                className="w-full rounded-lg px-3 py-2 text-left text-sm outline-hidden focus-visible:ring-3 focus-visible:ring-ring"
              >
                {s.name} · {formatPrice(s.price)}
              </Button>
            </li>
          ))}
        </ul>
      </nav>

      {sector && (
        <Button
          variant="ghost"
          type="button"
          onClick={() => select(null)}
          className="absolute top-16 left-3 z-10 inline-flex items-center gap-1.5 rounded-full border border-border bg-background/75 px-3 py-2 text-xs font-semibold text-foreground outline-hidden backdrop-blur-sm focus-visible:ring-3 focus-visible:ring-ring"
        >
          <Plane className="size-4 text-primary" aria-hidden="true" />
          Visão aérea
        </Button>
      )}

      <section
        aria-labelledby="visao"
        data-testid="sector-card"
        className="absolute inset-x-3 bottom-3 z-10 mx-auto max-w-md rounded-3xl border border-primary/30 bg-background/80 p-4 shadow-(--shadow-stadium) backdrop-blur-md"
      >
        {sector ? (
          <>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
              <div className="min-w-0">
                <h2
                  id="visao"
                  data-testid="view-title"
                  className="font-display text-2xl leading-none font-bold tracking-wide uppercase"
                >
                  <span className="mb-1 block text-xs font-semibold tracking-[0.18em] text-muted-foreground">
                    Visão do Assento:
                  </span>
                  <span className="block truncate text-primary">{sector.name}</span>
                </h2>
                <p
                  data-testid="height-badge"
                  className="mt-1.5 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-1.5 text-xs text-muted-foreground"
                >
                  <HeightIcon className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
                  <span className="min-w-0">{sector.heightLabel}</span>
                </p>
              </div>
              <p data-testid="selected-sector" className="shrink-0 text-right">
                <span className="block text-xs text-muted-foreground">{ringName(sector.tier)}</span>
                <span className="block font-display text-3xl leading-none font-extrabold">
                  {formatPrice(sector.price)}
                </span>
              </p>
            </div>
            <Button
              variant="ghost"
              type="button"
              onClick={() => setConfirmed(true)}
              className="mt-3.5 h-auto w-full whitespace-normal rounded-2xl bg-success px-5 py-3.5 font-display text-lg font-bold tracking-wide text-success-foreground uppercase shadow-(--shadow-cta) transition-transform outline-hidden hover:brightness-110 focus-visible:ring-3 focus-visible:ring-ring active:scale-[0.98]"
            >
              Garantir Ingresso neste Setor
            </Button>
          </>
        ) : (
          <div
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3"
            aria-live="polite"
          >
            <div className="min-w-0">
              <p className="text-xs font-semibold tracking-[0.18em] text-muted-foreground uppercase">
                {preview ? ringName(preview.tier) : "Ingressos oficiais · Brasília, DF"}
              </p>
              <h2
                id="visao"
                data-testid="view-title"
                className="mt-1 truncate font-display text-2xl leading-none font-bold tracking-wide uppercase"
              >
                {preview ? (
                  <span className="text-primary">{preview.name}</span>
                ) : (
                  "Escolha seu setor"
                )}
              </h2>
              <p className="mt-1.5 text-xs text-muted-foreground">
                {preview
                  ? "Toque para mergulhar até este lugar."
                  : "Toque em um setor do estádio para ver a vista do lugar."}
              </p>
            </div>
            {preview && (
              <p className="shrink-0 font-display text-3xl leading-none font-extrabold">
                {formatPrice(preview.price)}
              </p>
            )}
          </div>
        )}
      </section>

      <Dialog open={confirmed && sector !== null} onOpenChange={setConfirmed}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader>
            <CheckCircle2
              className="mx-auto mb-1 size-10 text-success sm:mx-0"
              aria-hidden="true"
            />
            <DialogTitle className="font-display text-2xl tracking-wide uppercase">
              Ingresso reservado
            </DialogTitle>
            <DialogDescription>{sector?.heightLabel}.</DialogDescription>
          </DialogHeader>
          <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2 rounded-xl border border-border bg-secondary p-4 text-sm">
            <dt className="text-muted-foreground">Evento</dt>
            <dd className="text-right font-medium">Supercopa Rei</dd>
            <dt className="text-muted-foreground">Local</dt>
            <dd className="text-right font-medium">Arena Elo Mané Garrincha</dd>
            <dt className="text-muted-foreground">Setor</dt>
            <dd className="text-right font-medium">{sector?.name}</dd>
            <dt className="text-muted-foreground">Valor</dt>
            <dd className="text-right font-display text-xl font-bold">
              {sector ? formatPrice(sector.price) : null}
            </dd>
          </dl>
          <p className="text-xs text-muted-foreground">
            Nenhuma cobrança foi feita. O pagamento ainda não está disponível.
          </p>
          <DialogFooter>
            <Button
              variant="ghost"
              type="button"
              onClick={() => setConfirmed(false)}
              className="w-full rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground outline-hidden focus-visible:ring-3 focus-visible:ring-ring"
            >
              Fechar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
