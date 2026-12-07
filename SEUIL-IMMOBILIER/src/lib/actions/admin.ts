"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "../supabase/server";
import { getSession } from "../data/session";
import { PHOTO_BUCKET } from "../env";
import type { ActionResult, ReportStatus, UserRole } from "../types";

const uuid = z.uuid();

/** Toute action d'administration revérifie le rôle côté serveur (la RLS le revérifie aussi en base). */
async function admin() {
  const session = await getSession();
  if (!session || session.profile.role !== "admin" || session.profile.isSuspended) return null;
  return { session, supabase: await createClient() };
}

function refresh() {
  revalidatePath("/admin", "layout");
  revalidatePath("/recherche");
  revalidatePath("/");
}

export async function moderateListing(id: string, decision: "approve" | "reject", reason?: string): Promise<ActionResult> {
  const ctx = await admin();
  if (!ctx || !uuid.safeParse(id).success) return { ok: false, error: "Accès refusé." };
  const cleanReason = (reason ?? "").trim().slice(0, 500);
  if (decision === "reject" && cleanReason.length < 5) return { ok: false, error: "Indiquez un motif de refus (5 caractères minimum)." };
  const { error } = await ctx.supabase
    .from("listings")
    .update(decision === "approve" ? { status: "published", rejection_reason: null } : { status: "rejected", rejection_reason: cleanReason })
    .eq("id", id);
  if (error) return { ok: false, error: "Modération impossible." };
  refresh();
  revalidatePath(`/biens/${id}`);
  return { ok: true };
}

export async function adminDeleteListing(id: string): Promise<ActionResult> {
  const ctx = await admin();
  if (!ctx || !uuid.safeParse(id).success) return { ok: false, error: "Accès refusé." };
  const { data: photos } = await ctx.supabase.from("listing_photos").select("storage_path").eq("listing_id", id);
  const { error, count } = await ctx.supabase.from("listings").delete({ count: "exact" }).eq("id", id);
  if (error || !count) return { ok: false, error: "Suppression impossible." };
  const paths = (photos ?? []).map((p: { storage_path: string | null }) => p.storage_path).filter((p): p is string => !!p);
  if (paths.length) await ctx.supabase.storage.from(PHOTO_BUCKET).remove(paths);
  refresh();
  return { ok: true };
}

export async function setUserRole(userId: string, role: UserRole): Promise<ActionResult> {
  const ctx = await admin();
  if (!ctx || !uuid.safeParse(userId).success || !["user", "admin"].includes(role)) return { ok: false, error: "Accès refusé." };
  if (userId === ctx.session.userId) return { ok: false, error: "Vous ne pouvez pas modifier votre propre rôle." };
  const { error } = await ctx.supabase.from("profiles").update({ role }).eq("id", userId);
  if (error) return { ok: false, error: "Mise à jour impossible." };
  refresh();
  return { ok: true };
}

export async function setUserSuspended(userId: string, suspended: boolean): Promise<ActionResult> {
  const ctx = await admin();
  if (!ctx || !uuid.safeParse(userId).success) return { ok: false, error: "Accès refusé." };
  if (userId === ctx.session.userId) return { ok: false, error: "Vous ne pouvez pas vous suspendre vous-même." };
  const { error } = await ctx.supabase.from("profiles").update({ is_suspended: suspended }).eq("id", userId);
  if (error) return { ok: false, error: "Mise à jour impossible." };
  // Un compte suspendu voit ses annonces publiées retirées
  if (suspended) await ctx.supabase.from("listings").update({ status: "archived" }).eq("owner_id", userId).eq("status", "published");
  refresh();
  return { ok: true };
}

export async function resolveReport(id: string, status: Exclude<ReportStatus, "open">, removeListing = false): Promise<ActionResult> {
  const ctx = await admin();
  if (!ctx || !uuid.safeParse(id).success || !["resolved", "dismissed"].includes(status)) return { ok: false, error: "Accès refusé." };
  const { data: report } = await ctx.supabase.from("reports").select("listing_id").eq("id", id).maybeSingle();
  if (!report) return { ok: false, error: "Signalement introuvable." };
  if (removeListing) {
    const r = await adminDeleteListing(report.listing_id);
    if (!r.ok) return r;
    refresh();
    return { ok: true }; // les signalements sont supprimés en cascade avec l'annonce
  }
  const { error } = await ctx.supabase
    .from("reports")
    .update({ status, resolved_by: ctx.session.userId, resolved_at: new Date().toISOString() })
    .eq("id", id);
  if (error) return { ok: false, error: "Mise à jour impossible." };
  refresh();
  return { ok: true };
}
