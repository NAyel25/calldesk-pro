import "server-only";
import { cache } from "react";
import { isSupabaseConfigured } from "../env";
import { createClient } from "../supabase/server";
import { DEMO_LISTINGS } from "../demo/listings";
import { matchesFilters, type SearchFilters } from "../search";
import type { Listing, ListingSummary } from "../types";
import { LISTING_COLUMNS, mapListing, toSummary, type ListingRow } from "./mappers";

export interface SearchResult {
  items: ListingSummary[];
  total: number;
  /** Vrai si les résultats proviennent des données locales de démonstration (Supabase non configuré). */
  offline: boolean;
}

const escapeLike = (s: string) => s.replace(/[%_\\,()]/g, " ").trim();

function sortListings<T extends { price: number; surface: number; createdAt: string }>(items: T[], sort: SearchFilters["sort"]): T[] {
  const copy = [...items];
  switch (sort) {
    case "price_asc":
      return copy.sort((a, b) => a.price - b.price);
    case "price_desc":
      return copy.sort((a, b) => b.price - a.price);
    case "surface_desc":
      return copy.sort((a, b) => b.surface - a.surface);
    default:
      return copy.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
}

export async function searchListings(f: SearchFilters): Promise<SearchResult> {
  if (!isSupabaseConfigured()) {
    const all = sortListings(DEMO_LISTINGS.filter((l) => matchesFilters(l, f)), f.sort);
    return { items: all.slice(0, f.limit).map(toSummary), total: all.length, offline: true };
  }

  const supabase = await createClient();
  let q = supabase
    .from("listings")
    .select(LISTING_COLUMNS, { count: "exact" })
    .eq("status", "published")
    .eq("transaction", f.transaction);

  if (f.city) q = q.ilike("city", `%${escapeLike(f.city)}%`);
  if (f.postalCode) q = q.like("postal_code", `${f.postalCode}%`);
  if (f.types.length) q = q.in("property_type", f.types);
  if (f.priceMin) q = q.gte("price", f.priceMin);
  if (f.priceMax) q = q.lte("price", f.priceMax);
  if (f.bedrooms) q = q.gte("bedrooms", f.bedrooms);
  if (f.bathrooms) q = q.gte("bathrooms", f.bathrooms);
  if (f.surfaceMin) q = q.gte("surface", f.surfaceMin);
  if (f.features.length) q = q.contains("features", f.features);
  if (f.bounds) {
    const [s, w, n, e] = f.bounds;
    q = q.gte("latitude", s).lte("latitude", n).gte("longitude", w).lte("longitude", e);
  }

  switch (f.sort) {
    case "price_asc":
      q = q.order("price", { ascending: true });
      break;
    case "price_desc":
      q = q.order("price", { ascending: false });
      break;
    case "surface_desc":
      q = q.order("surface", { ascending: false });
      break;
    default:
      q = q.order("published_at", { ascending: false, nullsFirst: false });
  }

  const { data, count, error } = await q.order("id").range(0, f.limit - 1);
  if (error) throw new Error(`Recherche impossible : ${error.message}`);
  return {
    items: (data as unknown as ListingRow[]).map((r) => toSummary(mapListing(r))),
    total: count ?? 0,
    offline: false,
  };
}

/** Annonce par identifiant. La RLS garantit qu'un bien non publié n'est visible que par son propriétaire ou un admin. */
export const getListing = cache(async (id: string): Promise<Listing | null> => {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  if (!isSupabaseConfigured()) return DEMO_LISTINGS.find((l) => l.id === id) ?? null;
  const supabase = await createClient();
  const { data } = await supabase.from("listings").select(LISTING_COLUMNS).eq("id", id).maybeSingle();
  return data ? mapListing(data as unknown as ListingRow) : null;
});

export async function getLatestListings(limit = 6): Promise<ListingSummary[]> {
  if (!isSupabaseConfigured()) {
    return sortListings(DEMO_LISTINGS, "recent").slice(0, limit).map(toSummary);
  }
  const supabase = await createClient();
  const { data } = await supabase
    .from("listings")
    .select(LISTING_COLUMNS)
    .eq("status", "published")
    .order("published_at", { ascending: false })
    .limit(limit);
  return ((data ?? []) as unknown as ListingRow[]).map((r) => toSummary(mapListing(r)));
}

export async function getSimilarListings(l: Listing, limit = 3): Promise<ListingSummary[]> {
  if (!isSupabaseConfigured()) {
    return DEMO_LISTINGS.filter((x) => x.id !== l.id && x.transaction === l.transaction)
      .sort((a, b) => Math.abs(a.price - l.price) - Math.abs(b.price - l.price))
      .slice(0, limit)
      .map(toSummary);
  }
  const supabase = await createClient();
  const { data } = await supabase
    .from("listings")
    .select(LISTING_COLUMNS)
    .eq("status", "published")
    .eq("transaction", l.transaction)
    .neq("id", l.id)
    .gte("price", Math.round(l.price * 0.5))
    .lte("price", Math.round(l.price * 1.8))
    .limit(12);
  return ((data ?? []) as unknown as ListingRow[])
    .map(mapListing)
    .sort((a, b) => Number(b.city === l.city) - Number(a.city === l.city) || Math.abs(a.price - l.price) - Math.abs(b.price - l.price))
    .slice(0, limit)
    .map(toSummary);
}

export async function getListingsByIds(ids: string[]): Promise<ListingSummary[]> {
  if (!ids.length) return [];
  if (!isSupabaseConfigured()) return DEMO_LISTINGS.filter((l) => ids.includes(l.id)).map(toSummary);
  const supabase = await createClient();
  const { data } = await supabase.from("listings").select(LISTING_COLUMNS).in("id", ids);
  const byId = new Map(((data ?? []) as unknown as ListingRow[]).map((r) => [r.id, toSummary(mapListing(r))]));
  return ids.map((id) => byId.get(id)).filter((x): x is ListingSummary => !!x);
}

export interface CityHighlight {
  city: string;
  count: number;
}

export async function getCityHighlights(limit = 8): Promise<CityHighlight[]> {
  let rows: { city: string }[];
  if (!isSupabaseConfigured()) {
    rows = DEMO_LISTINGS;
  } else {
    const supabase = await createClient();
    const { data } = await supabase.from("listings").select("city").eq("status", "published").limit(2000);
    rows = data ?? [];
  }
  const counts = new Map<string, number>();
  rows.forEach((r) => counts.set(r.city, (counts.get(r.city) ?? 0) + 1));
  return [...counts.entries()]
    .map(([city, count]) => ({ city, count }))
    .sort((a, b) => b.count - a.count || a.city.localeCompare(b.city, "fr"))
    .slice(0, limit);
}

export async function getOwnerListings(ownerId: string): Promise<Listing[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("listings")
    .select(LISTING_COLUMNS)
    .eq("owner_id", ownerId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as ListingRow[]).map(mapListing);
}
