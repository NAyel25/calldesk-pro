import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/data/session";

/** Export RGPD : toutes les données liées au compte connecté. */
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  const supabase = await createClient();
  const uid = session.userId;
  const [listings, favorites, searches, sent, received, reports] = await Promise.all([
    supabase.from("listings").select("*, listing_photos(*)").eq("owner_id", uid),
    supabase.from("favorites").select("*").eq("user_id", uid),
    supabase.from("saved_searches").select("*").eq("user_id", uid),
    supabase.from("inquiries").select("*").eq("sender_id", uid),
    supabase.from("inquiries").select("*").eq("owner_id", uid),
    supabase.from("reports").select("*").eq("reporter_id", uid),
  ]);
  const body = {
    exported_at: new Date().toISOString(),
    account: { id: uid, email: session.email, profile: session.profile },
    listings: listings.data ?? [],
    favorites: favorites.data ?? [],
    saved_searches: searches.data ?? [],
    inquiries_sent: sent.data ?? [],
    inquiries_received: received.data ?? [],
    reports: reports.data ?? [],
  };
  return new NextResponse(JSON.stringify(body, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="seuil-mes-donnees-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
