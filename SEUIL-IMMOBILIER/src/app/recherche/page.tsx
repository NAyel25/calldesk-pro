import type { Metadata } from "next";
import { SearchExperience } from "@/components/search/search-experience";
import { searchListings } from "@/lib/data/listings";
import { parseSearchParams } from "@/lib/search";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const f = parseSearchParams(await searchParams);
  const verb = f.transaction === "rent" ? "Location" : "Achat";
  const where = f.city ? ` à ${f.city}` : f.postalCode ? ` (${f.postalCode})` : "";
  return {
    title: `${verb} immobilier${where}`,
    description: `${verb} d'appartements, maisons et terrains${where} : annonces vérifiées, filtres précis et carte interactive.`,
    alternates: { canonical: `/recherche?transaction=${f.transaction}` },
  };
}

export default async function SearchPage({ searchParams }: Props) {
  const filters = parseSearchParams(await searchParams);
  const { items, total, offline } = await searchListings(filters);
  return <SearchExperience filters={filters} items={items} total={total} offline={offline} />;
}
