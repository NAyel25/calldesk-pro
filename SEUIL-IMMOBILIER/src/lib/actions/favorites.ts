"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isSupabaseConfigured } from "../env";
import { createClient } from "../supabase/server";
import { getSession } from "../data/session";
import type { ActionResult } from "../types";

export async function toggleFavorite(listingId: string, favorite: boolean): Promise<ActionResult<{ favorite: boolean }>> {
  if (!z.uuid().safeParse(listingId).success) return { ok: false, error: "Annonce invalide." };
  if (!isSupabaseConfigured()) return { ok: false, error: "Base de données non configurée." };
  const session = await getSession();
  if (!session) return { ok: false, error: "auth" };

  const supabase = await createClient();
  const { error } = favorite
    ? await supabase.from("favorites").upsert({ user_id: session.userId, listing_id: listingId }, { ignoreDuplicates: true })
    : await supabase.from("favorites").delete().eq("user_id", session.userId).eq("listing_id", listingId);
  if (error) return { ok: false, error: "Impossible de mettre à jour vos favoris." };
  revalidatePath("/compte/favoris");
  return { ok: true, data: { favorite } };
}
