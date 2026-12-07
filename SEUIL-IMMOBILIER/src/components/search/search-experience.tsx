"use client";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { Bookmark, ChevronDown, List, Map as MapIcon, RotateCcw, Search, SlidersHorizontal, X, Crosshair } from "lucide-react";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { ListingCard, ListingCardSkeleton } from "@/components/listings/listing-card";
import { Button } from "@/components/ui/button";
import { useSession } from "@/components/providers/session";
import { useToast } from "@/components/providers/toast";
import { saveSearch } from "@/lib/actions/searches";
import { FEATURES, formatNumber } from "@/lib/format";
import { DEFAULT_FILTERS, PAGE_SIZE, countActiveFilters, searchHref, toSearchParams, type SearchFilters, type SortKey } from "@/lib/search";
import type { ListingSummary, PropertyType } from "@/lib/types";
import type { Bounds } from "@/components/map/listings-map";
import { cn } from "@/lib/cn";
import { EASE_OUT } from "@/lib/motion";

const ListingsMap = dynamic(() => import("@/components/map/listings-map").then((m) => m.ListingsMap), {
  ssr: false,
  loading: () => <div className="skeleton h-full w-full" />,
});

const TYPES: { value: PropertyType; label: string }[] = [
  { value: "apartment", label: "Appartement" },
  { value: "house", label: "Maison" },
  { value: "land", label: "Terrain" },
];

const SORTS: { value: SortKey; label: string }[] = [
  { value: "recent", label: "Plus récentes" },
  { value: "price_asc", label: "Prix croissant" },
  { value: "price_desc", label: "Prix décroissant" },
  { value: "surface_desc", label: "Plus grandes surfaces" },
];

const numOrNull = (v: string) => {
  const n = Number(v.replace(/\s/g, ""));
  return v.trim() && Number.isFinite(n) && n > 0 ? Math.round(n) : null;
};

export function SearchExperience({
  filters,
  items,
  total,
  offline,
}: {
  filters: SearchFilters;
  items: ListingSummary[];
  total: number;
  offline: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { session, backendReady } = useSession();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [mobileView, setMobileView] = useState<"list" | "map">("list");
  const [hovered, setHovered] = useState<string | null>(null);
  const [areaCandidate, setAreaCandidate] = useState<Bounds | null>(null);
  const [saving, setSaving] = useState(false);

  // Champs texte : saisie locale, appliquée après une courte pause
  const [city, setCity] = useState(filters.city);
  const [postal, setPostal] = useState(filters.postalCode);
  const [priceMin, setPriceMin] = useState(filters.priceMin ? String(filters.priceMin) : "");
  const [priceMax, setPriceMax] = useState(filters.priceMax ? String(filters.priceMax) : "");
  const [surfaceMin, setSurfaceMin] = useState(filters.surfaceMin ? String(filters.surfaceMin) : "");

  const filtersRef = useRef(filters);
  filtersRef.current = filters;

  function apply(next: Partial<SearchFilters>) {
    const merged: SearchFilters = { ...filtersRef.current, limit: PAGE_SIZE, ...next };
    setAreaCandidate(null);
    startTransition(() => router.replace(searchHref(merged), { scroll: false }));
  }

  useEffect(() => {
    const t = window.setTimeout(() => {
      const f = filtersRef.current;
      const next = {
        city: city.trim(),
        postalCode: /^\d{2,5}$/.test(postal.trim()) ? postal.trim() : "",
        priceMin: numOrNull(priceMin),
        priceMax: numOrNull(priceMax),
        surfaceMin: numOrNull(surfaceMin),
      };
      if (
        next.city !== f.city ||
        next.postalCode !== f.postalCode ||
        next.priceMin !== f.priceMin ||
        next.priceMax !== f.priceMax ||
        next.surfaceMin !== f.surfaceMin
      ) {
        apply(next);
      }
    }, 550);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [city, postal, priceMin, priceMax, surfaceMin]);

  function reset() {
    setCity("");
    setPostal("");
    setPriceMin("");
    setPriceMax("");
    setSurfaceMin("");
    apply({ ...DEFAULT_FILTERS, transaction: filters.transaction });
  }

  async function onSave() {
    if (!backendReady) return toast("L'enregistrement nécessite la base de données.", "info");
    if (!session) return router.push(`/connexion?suite=${encodeURIComponent(`${pathname}?${toSearchParams(filters)}`)}`);
    setSaving(true);
    const res = await saveSearch(toSearchParams(filters).toString());
    setSaving(false);
    toast(res.ok ? "Recherche enregistrée dans votre espace" : (res.error ?? "Erreur"), res.ok ? "success" : "error");
  }

  const activeCount = countActiveFilters(filters);
  const advancedCount =
    (filters.priceMin ? 1 : 0) + (filters.bedrooms ? 1 : 0) + (filters.bathrooms ? 1 : 0) + (filters.surfaceMin ? 1 : 0) + filters.features.length + (filters.postalCode ? 1 : 0);
  const fitKey = useMemo(() => toSearchParams({ ...filters, bounds: null, limit: PAGE_SIZE }).toString(), [filters]);
  const toggleIn = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

  return (
    <div className="pt-20">
      {/* Barre de filtres */}
      <div className="sticky top-20 z-30 border-b border-line bg-paper/90 backdrop-blur-xl">
        <div className="container-page py-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex rounded-full bg-ivory p-1" role="radiogroup" aria-label="Achat ou location">
              {(["sale", "rent"] as const).map((t) => (
                <button
                  key={t}
                  role="radio"
                  aria-checked={filters.transaction === t}
                  onClick={() => filters.transaction !== t && apply({ transaction: t, priceMin: null, priceMax: null })}
                  className={cn("relative rounded-full px-4 py-2 text-sm font-medium transition-colors", filters.transaction === t ? "text-paper" : "text-graphite hover:text-ink")}
                >
                  {filters.transaction === t && <motion.span layoutId="tx-pill" className="absolute inset-0 rounded-full bg-ink" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                  <span className="relative">{t === "sale" ? "Acheter" : "Louer"}</span>
                </button>
              ))}
            </div>

            <label className="relative flex min-w-[200px] flex-1 items-center md:max-w-xs">
              <span className="sr-only">Ville</span>
              <Search className="pointer-events-none absolute left-4 size-4 text-stone" aria-hidden />
              <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="Ville" className="field h-11 rounded-full pl-10" />
              {city && (
                <button onClick={() => setCity("")} className="absolute right-3 rounded-full p-1 text-stone hover:bg-ivory" aria-label="Effacer la ville">
                  <X className="size-3.5" />
                </button>
              )}
            </label>

            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Type de bien">
              {TYPES.map((t) => {
                const on = filters.types.includes(t.value);
                return (
                  <motion.button
                    key={t.value}
                    whileTap={{ scale: 0.95 }}
                    aria-pressed={on}
                    onClick={() => apply({ types: toggleIn(filters.types, t.value) })}
                    className={cn(
                      "h-11 rounded-full border px-4 text-sm transition-colors duration-300",
                      on ? "border-ink bg-ink text-paper" : "border-line bg-white text-graphite hover:border-mist",
                    )}
                  >
                    {t.label}
                  </motion.button>
                );
              })}
            </div>

            <label className="relative">
              <span className="sr-only">Prix maximum</span>
              <input
                value={priceMax}
                onChange={(e) => setPriceMax(e.target.value.replace(/[^\d]/g, ""))}
                inputMode="numeric"
                placeholder={filters.transaction === "rent" ? "Loyer max €" : "Budget max €"}
                className="field h-11 w-40 rounded-full"
              />
            </label>

            <motion.button
              whileTap={{ scale: 0.96 }}
              onClick={() => setAdvancedOpen((o) => !o)}
              aria-expanded={advancedOpen}
              aria-controls="advanced-filters"
              className={cn("inline-flex h-11 items-center gap-2 rounded-full border px-4 text-sm transition-colors", advancedOpen ? "border-ink" : "border-line bg-white hover:border-mist")}
            >
              <SlidersHorizontal className="size-4" aria-hidden />
              Filtres
              {advancedCount > 0 && <span className="flex size-5 items-center justify-center rounded-full bg-ink text-[10px] text-paper">{advancedCount}</span>}
              <ChevronDown className={cn("size-3.5 transition-transform duration-300", advancedOpen && "rotate-180")} aria-hidden />
            </motion.button>

            <AnimatePresence>
              {activeCount > 0 && (
                <motion.button
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -8 }}
                  onClick={reset}
                  className="inline-flex h-11 items-center gap-2 rounded-full px-3 text-sm text-stone hover:text-ink"
                >
                  <RotateCcw className="size-3.5" aria-hidden />
                  Réinitialiser
                </motion.button>
              )}
            </AnimatePresence>
          </div>

          <AnimatePresence initial={false}>
            {advancedOpen && (
              <motion.div
                id="advanced-filters"
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.5, ease: EASE_OUT }}
                className="overflow-hidden"
              >
                <div className="grid gap-6 pb-2 pt-6 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <p className="label">Code postal</p>
                    <input value={postal} onChange={(e) => setPostal(e.target.value.replace(/\D/g, "").slice(0, 5))} inputMode="numeric" placeholder="ex. 75011 ou 33" className="field" />
                  </div>
                  <div>
                    <p className="label">Prix ({filters.transaction === "rent" ? "€ / mois" : "€"})</p>
                    <div className="flex items-center gap-2">
                      <input aria-label="Prix minimum" value={priceMin} onChange={(e) => setPriceMin(e.target.value.replace(/[^\d]/g, ""))} inputMode="numeric" placeholder="Min" className="field" />
                      <span className="text-mist">—</span>
                      <input aria-label="Prix maximum" value={priceMax} onChange={(e) => setPriceMax(e.target.value.replace(/[^\d]/g, ""))} inputMode="numeric" placeholder="Max" className="field" />
                    </div>
                  </div>
                  <div>
                    <p className="label">Surface minimum (m²)</p>
                    <input value={surfaceMin} onChange={(e) => setSurfaceMin(e.target.value.replace(/[^\d]/g, ""))} inputMode="numeric" placeholder="ex. 60" className="field" />
                  </div>
                  <div>
                    <p className="label">Tri</p>
                    <div className="relative">
                      <select value={filters.sort} onChange={(e) => apply({ sort: e.target.value as SortKey })} className="field appearance-none pr-10">
                        {SORTS.map((s) => (
                          <option key={s.value} value={s.value}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-4 top-4 size-4 text-stone" aria-hidden />
                    </div>
                  </div>
                  <Segmented label="Chambres (minimum)" value={filters.bedrooms} onChange={(v) => apply({ bedrooms: v })} />
                  <Segmented label="Salles de bain (minimum)" value={filters.bathrooms} max={3} onChange={(v) => apply({ bathrooms: v })} />
                  <div className="sm:col-span-2">
                    <p className="label">Prestations</p>
                    <div className="flex flex-wrap gap-1.5">
                      {FEATURES.map((f) => {
                        const on = filters.features.includes(f.value);
                        return (
                          <motion.button
                            key={f.value}
                            whileTap={{ scale: 0.94 }}
                            aria-pressed={on}
                            onClick={() => apply({ features: toggleIn(filters.features, f.value) })}
                            className={cn("rounded-full border px-3 py-1.5 text-[13px] transition-colors", on ? "border-ink bg-ink text-paper" : "border-line bg-white hover:border-mist")}
                          >
                            {f.label}
                          </motion.button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        {/* Barre de progression pendant le chargement */}
        <AnimatePresence>
          {pending && (
            <motion.div
              className="absolute inset-x-0 bottom-0 h-px origin-left bg-ink"
              initial={{ scaleX: 0, opacity: 1 }}
              animate={{ scaleX: 0.85, transition: { duration: 2, ease: EASE_OUT } }}
              exit={{ scaleX: 1, opacity: 0, transition: { duration: 0.3 } }}
            />
          )}
        </AnimatePresence>
      </div>

      <div className="container-page grid gap-8 pt-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        {/* Résultats */}
        <section aria-labelledby="results-title" className={cn(mobileView === "map" && "hidden lg:block")}>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 id="results-title" className="display text-4xl md:text-5xl">
                {filters.transaction === "rent" ? "Louer" : "Acheter"}
                {filters.city && <span className="italic text-stone"> à {filters.city}</span>}
              </h1>
              <p className="mt-2 text-sm text-stone" aria-live="polite">
                <motion.span key={total} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="inline-block">
                  {formatNumber(total)} {total > 1 ? "biens correspondent" : "bien correspond"} à votre recherche
                </motion.span>
                {offline && " · données de démonstration hors ligne"}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {filters.bounds && (
                <button onClick={() => apply({ bounds: null })} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-sand-light px-3 text-[13px]">
                  <Crosshair className="size-3.5" aria-hidden /> Zone de la carte <X className="size-3.5" aria-label="Retirer la zone" />
                </button>
              )}
              <Button variant="ghost" size="sm" className="border border-line" onClick={onSave} loading={saving}>
                <Bookmark className="size-3.5" aria-hidden /> Enregistrer
              </Button>
            </div>
          </div>

          <div className={cn("mt-8 transition-opacity duration-300", pending && "opacity-50")}>
            {items.length === 0 ? (
              <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="rounded-[var(--radius-card)] border border-dashed border-line px-6 py-20 text-center">
                <p className="display text-3xl">Aucun bien ne correspond… pour l&apos;instant.</p>
                <p className="mx-auto mt-3 max-w-sm text-sm text-stone">Élargissez votre budget, retirez quelques filtres ou déplacez la carte vers une autre zone.</p>
                <Button className="mt-6" variant="secondary" onClick={reset}>
                  <RotateCcw className="size-4" aria-hidden /> Réinitialiser les filtres
                </Button>
              </motion.div>
            ) : (
              <motion.ul layout className="grid gap-6 sm:grid-cols-2">
                <AnimatePresence mode="popLayout" initial={false}>
                  {items.map((l, i) => (
                    <motion.li
                      key={l.id}
                      layout
                      initial={{ opacity: 0, y: 30, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1, transition: { duration: 0.6, ease: EASE_OUT, delay: Math.min(i, 8) * 0.04 } }}
                      exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.25 } }}
                    >
                      <ListingCard listing={l} priority={i < 2} active={hovered === l.id} onHover={setHovered} sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw" />
                    </motion.li>
                  ))}
                </AnimatePresence>
                {pending &&
                  items.length < 2 &&
                  [0, 1].map((k) => (
                    <li key={`sk-${k}`}>
                      <ListingCardSkeleton />
                    </li>
                  ))}
              </motion.ul>
            )}

            {items.length < total && (
              <div className="mt-10 flex justify-center">
                <Button variant="ghost" className="border border-line" loading={pending} onClick={() => apply({ limit: filters.limit + PAGE_SIZE })}>
                  Afficher plus de biens ({formatNumber(total - items.length)} restants)
                </Button>
              </div>
            )}
          </div>
        </section>

        {/* Carte */}
        <aside className={cn("lg:block", mobileView === "list" && "hidden")} aria-label="Carte des résultats">
          <div className="relative h-[calc(100svh-180px)] overflow-hidden rounded-[var(--radius-card)] border border-line lg:sticky lg:top-[184px] lg:h-[calc(100svh-208px)]">
            <ListingsMap
              listings={items}
              activeId={hovered}
              onHover={setHovered}
              fitKey={fitKey}
              onMoveEnd={(b) => setAreaCandidate(b)}
              className="h-full w-full"
            />
            <AnimatePresence>
              {areaCandidate && (
                <motion.div
                  className="absolute inset-x-0 top-4 z-[500] flex justify-center"
                  initial={{ opacity: 0, y: -12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                >
                  <Button size="sm" className="shadow-lift" onClick={() => apply({ bounds: areaCandidate })} loading={pending}>
                    <Crosshair className="size-3.5" aria-hidden /> Rechercher dans cette zone
                  </Button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </aside>
      </div>

      {/* Bascule liste / carte (mobile) */}
      <div className="fixed inset-x-0 bottom-6 z-40 flex justify-center lg:hidden">
        <motion.button
          whileTap={{ scale: 0.94 }}
          onClick={() => setMobileView((v) => (v === "list" ? "map" : "list"))}
          className="inline-flex h-12 items-center gap-2 rounded-full bg-ink px-6 text-sm font-medium text-paper shadow-lift"
        >
          {mobileView === "list" ? <MapIcon className="size-4" aria-hidden /> : <List className="size-4" aria-hidden />}
          {mobileView === "list" ? "Voir la carte" : "Voir la liste"}
        </motion.button>
      </div>
    </div>
  );
}

function Segmented({ label, value, onChange, max = 5 }: { label: string; value: number | null; onChange: (v: number | null) => void; max?: number }) {
  const options = [null, ...Array.from({ length: max }, (_, i) => i + 1)];
  return (
    <div>
      <p className="label">{label}</p>
      <div className="flex rounded-full border border-line bg-white p-1" role="radiogroup" aria-label={label}>
        {options.map((o) => {
          const on = value === o;
          return (
            <button
              key={String(o)}
              role="radio"
              aria-checked={on}
              onClick={() => onChange(o)}
              className={cn("relative h-9 flex-1 rounded-full text-sm transition-colors", on ? "text-paper" : "text-graphite hover:text-ink")}
            >
              {on && <motion.span layoutId={`seg-${label}`} className="absolute inset-0 rounded-full bg-ink" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
              <span className="relative">{o === null ? "Tous" : `${o}+`}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
