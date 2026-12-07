import "server-only";
import { createClient } from "../supabase/server";
import type { Inquiry } from "../types";

export async function getSellerStats(ownerId: string, listingIds: string[]) {
  const supabase = await createClient();
  const since = new Date(Date.now() - 29 * 86_400_000).toISOString().slice(0, 10);
  const [favs, inquiries, views] = await Promise.all([
    listingIds.length ? supabase.rpc("listing_favorite_counts", { p_listing_ids: listingIds }) : Promise.resolve({ data: [] }),
    supabase.from("inquiries").select("listing_id, status").eq("owner_id", ownerId),
    listingIds.length
      ? supabase.from("listing_daily_views").select("day, views").in("listing_id", listingIds).gte("day", since)
      : Promise.resolve({ data: [] }),
  ]);
  const favorites = new Map<string, number>(((favs.data ?? []) as { listing_id: string; favorites: number }[]).map((r) => [r.listing_id, Number(r.favorites)]));
  const inquiryRows = (inquiries.data ?? []) as { listing_id: string; status: string }[];
  const inquiriesByListing = new Map<string, number>();
  inquiryRows.forEach((r) => inquiriesByListing.set(r.listing_id, (inquiriesByListing.get(r.listing_id) ?? 0) + 1));

  const byDay = new Map<string, number>();
  ((views.data ?? []) as { day: string; views: number }[]).forEach((r) => byDay.set(r.day, (byDay.get(r.day) ?? 0) + r.views));
  const daily = Array.from({ length: 30 }, (_, i) => {
    const d = new Date(Date.now() - (29 - i) * 86_400_000).toISOString().slice(0, 10);
    return { day: d, views: byDay.get(d) ?? 0 };
  });

  return {
    favorites,
    inquiriesByListing,
    newInquiries: inquiryRows.filter((r) => r.status === "new").length,
    totalInquiries: inquiryRows.length,
    daily,
  };
}

export async function getReceivedInquiries(ownerId: string): Promise<Inquiry[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("inquiries")
    .select("id, listing_id, name, email, phone, message, status, created_at, listings(title)")
    .eq("owner_id", ownerId)
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) throw new Error(error.message);
  type Row = { id: string; listing_id: string; name: string; email: string; phone: string | null; message: string; status: Inquiry["status"]; created_at: string; listings: { title: string } | null };
  return ((data ?? []) as unknown as Row[]).map((r) => ({
    id: r.id,
    listingId: r.listing_id,
    listingTitle: r.listings?.title ?? "Annonce supprimée",
    name: r.name,
    email: r.email,
    phone: r.phone,
    message: r.message,
    status: r.status,
    createdAt: r.created_at,
  }));
}
