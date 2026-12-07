"use client";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, ChevronDown, MapPin, Search } from "lucide-react";
import { useId, useMemo, useRef, useState, useTransition } from "react";
import { parseLocationInput, searchHref } from "@/lib/search";
import type { PropertyType, TransactionType } from "@/lib/types";
import { cn } from "@/lib/cn";
import { EASE_OUT } from "@/lib/motion";

const BUDGETS: Record<TransactionType, { value: number; label: string }[]> = {
  sale: [
    { value: 250000, label: "250 000 €" },
    { value: 500000, label: "500 000 €" },
    { value: 800000, label: "800 000 €" },
    { value: 1200000, label: "1,2 M €" },
    { value: 2000000, label: "2 M €" },
  ],
  rent: [
    { value: 800, label: "800 € / mois" },
    { value: 1200, label: "1 200 € / mois" },
    { value: 1800, label: "1 800 € / mois" },
    { value: 2500, label: "2 500 € / mois" },
  ],
};

export function HeroSearch({ cities }: { cities: string[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [transaction, setTransaction] = useState<TransactionType>("sale");
  const [location, setLocation] = useState("");
  const [type, setType] = useState<PropertyType | "">("");
  const [budget, setBudget] = useState("");
  const [focused, setFocused] = useState(false);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  const suggestions = useMemo(() => {
    const q = location.trim().toLowerCase();
    const norm = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
    return (q ? cities.filter((c) => norm(c).includes(norm(q)) && c.toLowerCase() !== q) : cities).slice(0, 6);
  }, [location, cities]);

  function submit(e?: React.FormEvent) {
    e?.preventDefault();
    const { city, postalCode } = parseLocationInput(location);
    startTransition(() =>
      router.push(
        searchHref({
          transaction,
          city,
          postalCode,
          types: type ? [type] : [],
          priceMax: budget ? Number(budget) : null,
        }),
      ),
    );
  }

  function choose(city: string) {
    setLocation(city);
    setSuggestOpen(false);
    setHighlight(-1);
  }

  return (
    <div className="w-full max-w-4xl">
      <div className="mb-3 inline-flex rounded-full bg-white/15 p-1 backdrop-blur-md" role="tablist" aria-label="Type de projet">
        {(["sale", "rent"] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={transaction === t}
            onClick={() => {
              setTransaction(t);
              setBudget("");
            }}
            className={cn("relative rounded-full px-5 py-2 text-sm font-medium transition-colors", transaction === t ? "text-ink" : "text-white hover:text-white/80")}
          >
            {transaction === t && (
              <motion.span layoutId="hero-tab" className="absolute inset-0 rounded-full bg-white" transition={{ type: "spring", stiffness: 420, damping: 34 }} />
            )}
            <span className="relative">{t === "sale" ? "Acheter" : "Louer"}</span>
          </button>
        ))}
      </div>

      <motion.form
        role="search"
        aria-label="Rechercher un bien"
        onSubmit={submit}
        onFocusCapture={() => setFocused(true)}
        onBlurCapture={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) setFocused(false);
        }}
        animate={{
          scale: focused ? 1.015 : 1,
          boxShadow: focused ? "0 30px 80px -20px rgba(0,0,0,0.45)" : "0 20px 60px -24px rgba(0,0,0,0.35)",
        }}
        transition={{ duration: 0.5, ease: EASE_OUT }}
        className="relative grid grid-cols-1 gap-1 rounded-[18px] bg-paper p-2 text-ink md:grid-cols-[1.5fr_1fr_1fr_auto] md:gap-0"
      >
        {/* Localisation */}
        <div className="relative">
          <label htmlFor="hero-location" className="block rounded-xl px-4 pb-2.5 pt-3 transition-colors focus-within:bg-ivory hover:bg-ivory/70">
            <span className="block text-[11px] font-medium uppercase tracking-[0.18em] text-stone">Localisation</span>
            <span className="mt-1 flex items-center gap-2">
              <MapPin className="size-4 shrink-0 text-stone" aria-hidden />
              <input
                ref={inputRef}
                id="hero-location"
                value={location}
                onChange={(e) => {
                  setLocation(e.target.value);
                  setSuggestOpen(true);
                  setHighlight(-1);
                }}
                onFocus={() => setSuggestOpen(true)}
                onBlur={() => window.setTimeout(() => setSuggestOpen(false), 120)}
                onKeyDown={(e) => {
                  if (!suggestOpen || !suggestions.length) return;
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setHighlight((h) => (h + 1) % suggestions.length);
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setHighlight((h) => (h <= 0 ? suggestions.length - 1 : h - 1));
                  } else if (e.key === "Enter" && highlight >= 0) {
                    e.preventDefault();
                    choose(suggestions[highlight]);
                  } else if (e.key === "Escape") {
                    setSuggestOpen(false);
                  }
                }}
                placeholder="Ville ou code postal"
                autoComplete="off"
                role="combobox"
                aria-expanded={suggestOpen && suggestions.length > 0}
                aria-controls={listId}
                aria-autocomplete="list"
                aria-activedescendant={highlight >= 0 ? `${listId}-${highlight}` : undefined}
                className="w-full bg-transparent text-[15px] placeholder:text-mist focus:outline-none"
              />
            </span>
          </label>
          <AnimatePresence>
            {suggestOpen && suggestions.length > 0 && (
              <motion.ul
                id={listId}
                role="listbox"
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.2 }}
                className="absolute left-0 right-0 top-[calc(100%+8px)] z-30 overflow-hidden rounded-xl border border-line bg-paper p-1.5 shadow-lift"
              >
                <li className="px-3 pb-1 pt-1.5 text-[11px] uppercase tracking-[0.18em] text-mist" aria-hidden>
                  Villes avec des annonces
                </li>
                {suggestions.map((c, i) => (
                  <li
                    key={c}
                    id={`${listId}-${i}`}
                    role="option"
                    aria-selected={highlight === i}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      choose(c);
                    }}
                    onMouseEnter={() => setHighlight(i)}
                    className={cn("flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm", highlight === i && "bg-ivory")}
                  >
                    <MapPin className="size-3.5 text-stone" aria-hidden />
                    {c}
                  </li>
                ))}
              </motion.ul>
            )}
          </AnimatePresence>
        </div>

        {/* Type */}
        <label className="relative block rounded-xl px-4 pb-2.5 pt-3 transition-colors focus-within:bg-ivory hover:bg-ivory/70 md:border-l md:border-line">
          <span className="block text-[11px] font-medium uppercase tracking-[0.18em] text-stone">Type de bien</span>
          <select
            value={type}
            onChange={(e) => setType(e.target.value as PropertyType | "")}
            className="mt-1 w-full cursor-pointer appearance-none bg-transparent pr-6 text-[15px] focus:outline-none"
          >
            <option value="">Tous les biens</option>
            <option value="apartment">Appartement</option>
            <option value="house">Maison</option>
            <option value="land">Terrain</option>
          </select>
          <ChevronDown className="pointer-events-none absolute bottom-3.5 right-4 size-4 text-stone" aria-hidden />
        </label>

        {/* Budget */}
        <label className="relative block rounded-xl px-4 pb-2.5 pt-3 transition-colors focus-within:bg-ivory hover:bg-ivory/70 md:border-l md:border-line">
          <span className="block text-[11px] font-medium uppercase tracking-[0.18em] text-stone">Budget maximum</span>
          <select value={budget} onChange={(e) => setBudget(e.target.value)} className="mt-1 w-full cursor-pointer appearance-none bg-transparent pr-6 text-[15px] focus:outline-none">
            <option value="">Sans limite</option>
            {BUDGETS[transaction].map((b) => (
              <option key={b.value} value={b.value}>
                {b.label}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute bottom-3.5 right-4 size-4 text-stone" aria-hidden />
        </label>

        <motion.button
          type="submit"
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.96 }}
          className="group flex h-14 items-center justify-center gap-2 rounded-xl bg-ink px-6 text-sm font-medium text-paper md:h-auto md:min-w-[150px]"
          aria-busy={pending}
        >
          {pending ? (
            <motion.span className="block size-4 rounded-full border-2 border-paper/30 border-t-paper" animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 0.8, ease: "linear" }} />
          ) : (
            <Search className="size-4" aria-hidden />
          )}
          Rechercher
          <ArrowRight className="size-4 -translate-x-1 opacity-0 transition-all duration-300 group-hover:translate-x-0 group-hover:opacity-100" aria-hidden />
        </motion.button>
      </motion.form>
    </div>
  );
}
