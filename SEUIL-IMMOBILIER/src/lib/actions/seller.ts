"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "../supabase/server";
import { getSession } from "../data/session";
import { PHOTO_BUCKET } from "../env";
import { fieldErrorsOf, listingSchema } from "../validation";
import type { ActionResult, InquiryStatus } from "../types";

const uuid = z.uuid();
const MAX_PHOTOS = 20;

async function authed() {
  const session = await getSession();
  if (!session) return null;
  if (session.profile.isSuspended) return null;
  return { session, supabase: await createClient() };
}

function toRow(d: z.infer<typeof listingSchema>) {
  return {
    title: d.title,
    description: d.description,
    transaction: d.transaction,
    property_type: d.propertyType,
    price: d.price,
    surface: d.surface,
    land_surface: d.landSurface,
    rooms: d.propertyType === "land" ? 0 : d.rooms,
    bedrooms: d.propertyType === "land" ? 0 : d.bedrooms,
    bathrooms: d.propertyType === "land" ? 0 : d.bathrooms,
    floor: d.propertyType === "apartment" ? d.floor : null,
    year_built: d.propertyType === "land" ? null : d.yearBuilt,
    energy_class: d.propertyType === "land" ? null : d.energyClass,
    features: d.features,
    address: d.address,
    city: d.city,
    postal_code: d.postalCode,
    latitude: d.latitude,
    longitude: d.longitude,
    status: d.status,
  };
}

function revalidateListing(id?: string) {
  revalidatePath("/vendeur");
  revalidatePath("/recherche");
  revalidatePath("/");
  if (id) revalidatePath(`/biens/${id}`);
}

export async function saveListing(id: string | null, input: unknown): Promise<ActionResult<{ id: string }>> {
  const ctx = await authed();
  if (!ctx) return { ok: false, error: "Connectez-vous (ou compte suspendu)." };
  const parsed = listingSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Certains champs sont à corriger.", fieldErrors: fieldErrorsOf(parsed.error) };

  if (id) {
    if (!uuid.safeParse(id).success) return { ok: false, error: "Annonce invalide." };
    const { data, error } = await ctx.supabase
      .from("listings")
      .update(toRow(parsed.data))
      .eq("id", id)
      .eq("owner_id", ctx.session.userId)
      .select("id")
      .maybeSingle();
    if (error || !data) return { ok: false, error: "Modification impossible." };
    revalidateListing(id);
    return { ok: true, data: { id } };
  }

  const { data, error } = await ctx.supabase
    .from("listings")
    .insert({ ...toRow(parsed.data), owner_id: ctx.session.userId })
    .select("id")
    .single();
  if (error || !data) return { ok: false, error: "Création impossible. Vérifiez les informations saisies." };
  revalidateListing(data.id);
  return { ok: true, data: { id: data.id } };
}

export async function setListingArchived(id: string, archived: boolean): Promise<ActionResult> {
  const ctx = await authed();
  if (!ctx || !uuid.safeParse(id).success) return { ok: false, error: "Action impossible." };
  // Réactiver une annonce la renvoie en validation (déclencheur côté base)
  const { error } = await ctx.supabase
    .from("listings")
    .update({ status: archived ? "archived" : "pending" })
    .eq("id", id)
    .eq("owner_id", ctx.session.userId);
  if (error) return { ok: false, error: "Action impossible." };
  revalidateListing(id);
  return { ok: true };
}

export async function deleteListing(id: string): Promise<ActionResult> {
  const ctx = await authed();
  if (!ctx || !uuid.safeParse(id).success) return { ok: false, error: "Suppression impossible." };
  const { data: photos } = await ctx.supabase.from("listing_photos").select("storage_path").eq("listing_id", id);
  const { error, count } = await ctx.supabase.from("listings").delete({ count: "exact" }).eq("id", id).eq("owner_id", ctx.session.userId);
  if (error || !count) return { ok: false, error: "Suppression impossible." };
  const paths = (photos ?? []).map((p: { storage_path: string | null }) => p.storage_path).filter((p): p is string => !!p);
  if (paths.length) await ctx.supabase.storage.from(PHOTO_BUCKET).remove(paths);
  revalidateListing(id);
  return { ok: true };
}

/** Enregistre les photos déjà envoyées dans le stockage (chemins contrôlés : dossier de l'utilisateur et de l'annonce). */
export async function addPhotos(listingId: string, photos: { path: string; alt: string }[]): Promise<ActionResult> {
  const ctx = await authed();
  if (!ctx || !uuid.safeParse(listingId).success) return { ok: false, error: "Action impossible." };
  const prefix = `${ctx.session.userId}/${listingId}/`;
  const valid = photos.filter((p) => p.path.startsWith(prefix) && /^[\w./-]+$/.test(p.path) && !p.path.includes(".."));
  if (!valid.length) return { ok: false, error: "Aucune photo valide." };

  const { count } = await ctx.supabase.from("listing_photos").select("id", { count: "exact", head: true }).eq("listing_id", listingId);
  const existing = count ?? 0;
  if (existing + valid.length > MAX_PHOTOS) return { ok: false, error: `${MAX_PHOTOS} photos maximum par annonce.` };

  const { error } = await ctx.supabase.from("listing_photos").insert(
    valid.map((p, i) => ({ listing_id: listingId, storage_path: p.path, alt: p.alt.slice(0, 200), position: existing + i })),
  );
  if (error) return { ok: false, error: "Enregistrement des photos impossible." };
  revalidateListing(listingId);
  return { ok: true };
}

export async function deletePhoto(photoId: string): Promise<ActionResult> {
  const ctx = await authed();
  if (!ctx || !uuid.safeParse(photoId).success) return { ok: false, error: "Action impossible." };
  const { data: photo } = await ctx.supabase.from("listing_photos").select("id, listing_id, storage_path").eq("id", photoId).maybeSingle();
  if (!photo) return { ok: false, error: "Photo introuvable." };
  const { error, count } = await ctx.supabase.from("listing_photos").delete({ count: "exact" }).eq("id", photoId);
  if (error || !count) return { ok: false, error: "Suppression impossible." };
  if (photo.storage_path) await ctx.supabase.storage.from(PHOTO_BUCKET).remove([photo.storage_path]);
  revalidateListing(photo.listing_id);
  return { ok: true };
}

export async function reorderPhotos(listingId: string, orderedIds: string[]): Promise<ActionResult> {
  const ctx = await authed();
  if (!ctx || !uuid.safeParse(listingId).success || !orderedIds.every((i) => uuid.safeParse(i).success)) return { ok: false, error: "Action impossible." };
  for (const [position, id] of orderedIds.entries()) {
    const { error } = await ctx.supabase.from("listing_photos").update({ position }).eq("id", id).eq("listing_id", listingId);
    if (error) return { ok: false, error: "Réorganisation impossible." };
  }
  revalidateListing(listingId);
  return { ok: true };
}

export async function updateInquiryStatus(id: string, status: InquiryStatus): Promise<ActionResult> {
  const ctx = await authed();
  if (!ctx || !uuid.safeParse(id).success || !["new", "read", "replied", "archived"].includes(status)) return { ok: false, error: "Action impossible." };
  const { error } = await ctx.supabase.from("inquiries").update({ status }).eq("id", id).eq("owner_id", ctx.session.userId);
  if (error) return { ok: false, error: "Mise à jour impossible." };
  revalidatePath("/vendeur/demandes");
  revalidatePath("/vendeur");
  return { ok: true };
}

export async function deleteInquiry(id: string): Promise<ActionResult> {
  const ctx = await authed();
  if (!ctx || !uuid.safeParse(id).success) return { ok: false, error: "Action impossible." };
  const { error } = await ctx.supabase.from("inquiries").delete().eq("id", id).eq("owner_id", ctx.session.userId);
  if (error) return { ok: false, error: "Suppression impossible." };
  revalidatePath("/vendeur/demandes");
  return { ok: true };
}
