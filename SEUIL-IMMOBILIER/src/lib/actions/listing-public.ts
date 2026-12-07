"use server";
import { headers } from "next/headers";
import { isSupabaseConfigured } from "../env";
import { createClient } from "../supabase/server";
import { getSession } from "../data/session";
import { fieldErrorsOf, inquirySchema, reportSchema } from "../validation";
import type { ActionResult } from "../types";

export type PublicFormState = ActionResult & { message?: string };

// Limitation simple du débit par adresse IP (mémoire du processus).
// En production multi-instances, préférez une limite côté base ou un service dédié.
const hits = new Map<string, number[]>();
async function rateLimited(key: string, max: number, windowMs: number): Promise<boolean> {
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "local";
  const k = `${key}:${ip}`;
  const now = Date.now();
  const recent = (hits.get(k) ?? []).filter((t) => now - t < windowMs);
  recent.push(now);
  hits.set(k, recent);
  return recent.length > max;
}

export async function sendInquiry(_prev: PublicFormState, formData: FormData): Promise<PublicFormState> {
  if (!isSupabaseConfigured()) return { ok: false, error: "La messagerie nécessite la base de données (mode démonstration)." };
  const parsed = inquirySchema.safeParse({
    listingId: formData.get("listingId"),
    name: formData.get("name"),
    email: formData.get("email"),
    phone: formData.get("phone") ?? "",
    message: formData.get("message"),
    consent: formData.get("consent"),
    website: formData.get("website") ?? "",
  });
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsOf(parsed.error) };
  if (await rateLimited("inquiry", 5, 10 * 60_000)) return { ok: false, error: "Trop de messages envoyés. Réessayez dans quelques minutes." };

  const { listingId, name, email, phone, message } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from("inquiries").insert({ listing_id: listingId, name, email, phone, message });
  if (error) {
    if (error.message.includes("propre annonce")) return { ok: false, error: "Vous ne pouvez pas contacter votre propre annonce." };
    return { ok: false, error: "Votre message n'a pas pu être envoyé. Réessayez." };
  }
  return { ok: true, message: "Message envoyé. Le vendeur vous répondra directement par e-mail ou téléphone." };
}

export async function reportListing(_prev: PublicFormState, formData: FormData): Promise<PublicFormState> {
  if (!isSupabaseConfigured()) return { ok: false, error: "Les signalements nécessitent la base de données." };
  const session = await getSession();
  if (!session) return { ok: false, error: "Connectez-vous pour signaler une annonce." };
  const parsed = reportSchema.safeParse({
    listingId: formData.get("listingId"),
    reason: formData.get("reason"),
    details: formData.get("details") ?? "",
  });
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsOf(parsed.error) };
  if (await rateLimited("report", 10, 60 * 60_000)) return { ok: false, error: "Trop de signalements. Réessayez plus tard." };
  const supabase = await createClient();
  const { error } = await supabase.from("reports").insert({ listing_id: parsed.data.listingId, reason: parsed.data.reason, details: parsed.data.details });
  if (error) return { ok: false, error: "Signalement impossible. Réessayez." };
  return { ok: true, message: "Merci. Notre équipe de modération va examiner cette annonce." };
}

/** Comptabilise une vue (une fois par visiteur et par annonce grâce au stockage local côté client). */
export async function recordView(listingId: string): Promise<void> {
  if (!isSupabaseConfigured() || !/^[0-9a-f-]{36}$/i.test(listingId)) return;
  if (await rateLimited(`view-${listingId}`, 3, 60 * 60_000)) return;
  const supabase = await createClient();
  await supabase.rpc("record_listing_view", { p_listing_id: listingId });
}
