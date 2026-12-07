"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "../supabase/server";
import { getSession } from "../data/session";
import { describeSearch, parseSearchParams, toSearchParams } from "../search";
import type { ActionResult } from "../types";

export async function saveSearch(query: string): Promise<ActionResult> {
  const session = await getSession();
  if (!session) return { ok: false, error: "auth" };
  // Normalise la requête : seules les valeurs valides sont conservées
  const filters = parseSearchParams(new URLSearchParams(query.slice(0, 1000)));
  const normalized = toSearchParams({ ...filters, limit: undefined }).toString();
  const supabase = await createClient();
  const { count } = await supabase.from("saved_searches").select("id", { count: "exact", head: true }).eq("user_id", session.userId);
  if ((count ?? 0) >= 30) return { ok: false, error: "Vous avez atteint la limite de 30 recherches enregistrées." };
  const { error } = await supabase.from("saved_searches").insert({
    user_id: session.userId,
    name: describeSearch(filters).slice(0, 80),
    query: normalized,
  });
  if (error) return { ok: false, error: "Impossible d'enregistrer la recherche." };
  revalidatePath("/compte/recherches");
  return { ok: true };
}

export async function deleteSearch(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Identifiant invalide." };
  const session = await getSession();
  if (!session) return { ok: false, error: "auth" };
  const supabase = await createClient();
  const { error } = await supabase.from("saved_searches").delete().eq("id", id).eq("user_id", session.userId);
  if (error) return { ok: false, error: "Suppression impossible." };
  revalidatePath("/compte/recherches");
  return { ok: true };
}
