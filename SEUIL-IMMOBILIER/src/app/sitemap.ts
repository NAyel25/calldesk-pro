import type { MetadataRoute } from "next";
import { createClient } from "@supabase/supabase-js";
import { SITE_URL, SUPABASE_ANON_KEY, SUPABASE_URL, isSupabaseConfigured } from "@/lib/env";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, changeFrequency: "daily", priority: 1 },
    { url: `${SITE_URL}/recherche?transaction=sale`, changeFrequency: "hourly", priority: 0.9 },
    { url: `${SITE_URL}/recherche?transaction=rent`, changeFrequency: "hourly", priority: 0.9 },
    { url: `${SITE_URL}/vendre`, changeFrequency: "monthly", priority: 0.6 },
  ];
  if (!isSupabaseConfigured()) return base;
  // Client anonyme (sans cookies) : uniquement les annonces publiées réelles
  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const { data } = await supabase.from("listings").select("id, updated_at").eq("status", "published").eq("is_demo", false).limit(45000);
  return [
    ...base,
    ...(data ?? []).map((l: { id: string; updated_at: string }) => ({ url: `${SITE_URL}/biens/${l.id}`, lastModified: l.updated_at, changeFrequency: "weekly" as const, priority: 0.7 })),
  ];
}
