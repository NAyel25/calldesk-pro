import type { PropertyType, TransactionType } from "./types";

export type SortKey = "recent" | "price_asc" | "price_desc" | "surface_desc";

export interface SearchFilters {
  transaction: TransactionType;
  city: string;
  postalCode: string;
  types: PropertyType[];
  priceMin: number | null;
  priceMax: number | null;
  bedrooms: number | null;
  bathrooms: number | null;
  surfaceMin: number | null;
  features: string[];
  sort: SortKey;
  /** Zone visible de la carte : [sud, ouest, nord, est] */
  bounds: [number, number, number, number] | null;
  limit: number;
}

export const PAGE_SIZE = 24;
export const MAX_RESULTS = 240;

const PROPERTY_TYPES: PropertyType[] = ["apartment", "house", "land"];
const SORTS: SortKey[] = ["recent", "price_asc", "price_desc", "surface_desc"];

export const DEFAULT_FILTERS: SearchFilters = {
  transaction: "sale",
  city: "",
  postalCode: "",
  types: [],
  priceMin: null,
  priceMax: null,
  bedrooms: null,
  bathrooms: null,
  surfaceMin: null,
  features: [],
  sort: "recent",
  bounds: null,
  limit: PAGE_SIZE,
};

type RawParams = Record<string, string | string[] | undefined> | URLSearchParams;

function read(params: RawParams, key: string): string {
  if (params instanceof URLSearchParams) return params.get(key) ?? "";
  const v = params[key];
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

function positiveInt(value: string, max = 100_000_000): number | null {
  if (!/^\d{1,9}$/.test(value)) return null;
  const n = Number(value);
  return n > 0 && n <= max ? n : null;
}

/** Lit et nettoie les paramètres d'URL (toute valeur invalide est ignorée). */
export function parseSearchParams(params: RawParams): SearchFilters {
  const transaction = read(params, "transaction") === "rent" ? "rent" : "sale";
  const types = read(params, "type")
    .split(",")
    .filter((t): t is PropertyType => PROPERTY_TYPES.includes(t as PropertyType));
  const sortRaw = read(params, "tri") as SortKey;
  const boundsRaw = read(params, "zone").split(",").map(Number);
  const bounds =
    boundsRaw.length === 4 &&
    boundsRaw.every((n) => Number.isFinite(n)) &&
    boundsRaw[0] < boundsRaw[2] &&
    Math.abs(boundsRaw[0]) <= 90 &&
    Math.abs(boundsRaw[2]) <= 90
      ? (boundsRaw as [number, number, number, number])
      : null;
  const postal = read(params, "cp").trim();
  let priceMin = positiveInt(read(params, "pmin"));
  let priceMax = positiveInt(read(params, "pmax"));
  if (priceMin && priceMax && priceMin > priceMax) [priceMin, priceMax] = [priceMax, priceMin];

  return {
    transaction,
    city: read(params, "ville").trim().slice(0, 80),
    postalCode: /^\d{2,5}$/.test(postal) ? postal : "",
    types: [...new Set(types)],
    priceMin,
    priceMax,
    bedrooms: positiveInt(read(params, "ch"), 10),
    bathrooms: positiveInt(read(params, "sdb"), 10),
    surfaceMin: positiveInt(read(params, "smin"), 100_000),
    features: read(params, "opt")
      .split(",")
      .filter((f) => /^[a-z_]{2,20}$/.test(f))
      .slice(0, 12),
    sort: SORTS.includes(sortRaw) ? sortRaw : "recent",
    bounds,
    limit: Math.min(positiveInt(read(params, "n"), MAX_RESULTS) ?? PAGE_SIZE, MAX_RESULTS),
  };
}

/** Sérialise des filtres en paramètres d'URL (les valeurs par défaut sont omises). */
export function toSearchParams(f: Partial<SearchFilters>): URLSearchParams {
  const p = new URLSearchParams();
  p.set("transaction", f.transaction ?? "sale");
  if (f.city) p.set("ville", f.city);
  if (f.postalCode) p.set("cp", f.postalCode);
  if (f.types?.length) p.set("type", f.types.join(","));
  if (f.priceMin) p.set("pmin", String(f.priceMin));
  if (f.priceMax) p.set("pmax", String(f.priceMax));
  if (f.bedrooms) p.set("ch", String(f.bedrooms));
  if (f.bathrooms) p.set("sdb", String(f.bathrooms));
  if (f.surfaceMin) p.set("smin", String(f.surfaceMin));
  if (f.features?.length) p.set("opt", f.features.join(","));
  if (f.sort && f.sort !== "recent") p.set("tri", f.sort);
  if (f.bounds) p.set("zone", f.bounds.map((n) => n.toFixed(5)).join(","));
  if (f.limit && f.limit !== PAGE_SIZE) p.set("n", String(f.limit));
  return p;
}

export function searchHref(f: Partial<SearchFilters>): string {
  return `/recherche?${toSearchParams(f).toString()}`;
}

/** Interprète la saisie libre du moteur de recherche d'accueil : chiffres = code postal, sinon ville. */
export function parseLocationInput(input: string): { city: string; postalCode: string } {
  const value = input.trim();
  if (/^\d{2,5}$/.test(value)) return { city: "", postalCode: value };
  return { city: value, postalCode: "" };
}

export function countActiveFilters(f: SearchFilters): number {
  return (
    (f.city ? 1 : 0) +
    (f.postalCode ? 1 : 0) +
    (f.types.length ? 1 : 0) +
    (f.priceMin ? 1 : 0) +
    (f.priceMax ? 1 : 0) +
    (f.bedrooms ? 1 : 0) +
    (f.bathrooms ? 1 : 0) +
    (f.surfaceMin ? 1 : 0) +
    f.features.length +
    (f.bounds ? 1 : 0)
  );
}

/** Résumé lisible d'une recherche, utilisé pour nommer les recherches enregistrées. */
export function describeSearch(f: SearchFilters): string {
  const parts: string[] = [f.transaction === "rent" ? "Location" : "Achat"];
  const typeLabels: Record<PropertyType, string> = { apartment: "appartement", house: "maison", land: "terrain" };
  if (f.types.length) parts.push(f.types.map((t) => typeLabels[t]).join(" / "));
  if (f.city) parts.push(f.city);
  if (f.postalCode) parts.push(f.postalCode);
  if (f.priceMax) parts.push(`≤ ${new Intl.NumberFormat("fr-FR").format(f.priceMax)} €`);
  if (f.bedrooms) parts.push(`${f.bedrooms}+ ch.`);
  if (f.surfaceMin) parts.push(`≥ ${f.surfaceMin} m²`);
  if (f.bounds) parts.push("zone de carte");
  return parts.join(" · ");
}

/** Filtre en mémoire : utilisé pour les données de démonstration hors Supabase (et testé unitairement). */
export function matchesFilters(
  l: {
    transaction: TransactionType;
    propertyType: PropertyType;
    city: string;
    postalCode: string;
    price: number;
    bedrooms: number;
    bathrooms: number;
    surface: number;
    features?: string[];
    latitude: number;
    longitude: number;
  },
  f: SearchFilters,
): boolean {
  const norm = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  if (l.transaction !== f.transaction) return false;
  if (f.city && !norm(l.city).includes(norm(f.city))) return false;
  if (f.postalCode && !l.postalCode.startsWith(f.postalCode)) return false;
  if (f.types.length && !f.types.includes(l.propertyType)) return false;
  if (f.priceMin && l.price < f.priceMin) return false;
  if (f.priceMax && l.price > f.priceMax) return false;
  if (f.bedrooms && l.bedrooms < f.bedrooms) return false;
  if (f.bathrooms && l.bathrooms < f.bathrooms) return false;
  if (f.surfaceMin && l.surface < f.surfaceMin) return false;
  if (f.features.length && !f.features.every((x) => l.features?.includes(x))) return false;
  if (f.bounds) {
    const [s, w, n, e] = f.bounds;
    if (l.latitude < s || l.latitude > n || l.longitude < w || l.longitude > e) return false;
  }
  return true;
}
