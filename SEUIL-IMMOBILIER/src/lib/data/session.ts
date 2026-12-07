import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "../env";
import { createClient } from "../supabase/server";
import type { SessionInfo } from "../types";
import { mapProfile, type ProfileRow } from "./mappers";

/** Session courante (validée côté serveur), mise en cache pour la requête. */
export const getSession = cache(async (): Promise<SessionInfo | null> => {
  if (!isSupabaseConfigured()) return null;
  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user) return null;
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, phone, bio, role, is_suspended, created_at")
    .eq("id", user.id)
    .maybeSingle<ProfileRow>();
  if (!profile) return null;
  return { userId: user.id, email: user.email ?? "", profile: mapProfile(profile) };
});

export async function requireUser(next = "/compte"): Promise<SessionInfo> {
  const session = await getSession();
  if (!session) redirect(`/connexion?suite=${encodeURIComponent(next)}`);
  return session;
}

export async function requireAdmin(): Promise<SessionInfo> {
  const session = await requireUser("/admin");
  if (session.profile.role !== "admin" || session.profile.isSuspended) redirect("/");
  return session;
}

export const getFavoriteIds = cache(async (): Promise<string[]> => {
  const session = await getSession();
  if (!session) return [];
  const supabase = await createClient();
  const { data } = await supabase.from("favorites").select("listing_id").eq("user_id", session.userId);
  return (data ?? []).map((r: { listing_id: string }) => r.listing_id);
});
