"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient, createServiceClient } from "../supabase/server";
import { getSession } from "../data/session";
import { fieldErrorsOf, profileSchema } from "../validation";
import { PHOTO_BUCKET } from "../env";
import type { FormState } from "./auth";

export async function updateProfile(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await getSession();
  if (!session) return { ok: false, error: "Session expirée." };
  const parsed = profileSchema.safeParse({ fullName: formData.get("fullName"), phone: formData.get("phone") ?? "", bio: formData.get("bio") ?? "" });
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsOf(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ full_name: parsed.data.fullName, phone: parsed.data.phone, bio: parsed.data.bio })
    .eq("id", session.userId);
  if (error) return { ok: false, error: "Mise à jour impossible." };
  revalidatePath("/", "layout");
  return { ok: true, message: "Profil mis à jour." };
}

/** Suppression définitive du compte et des données associées (droit à l'effacement, RGPD art. 17). */
export async function deleteAccount(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await getSession();
  if (!session) return { ok: false, error: "Session expirée." };
  if (String(formData.get("confirm") ?? "").trim().toUpperCase() !== "SUPPRIMER") {
    return { ok: false, fieldErrors: { confirm: "Tapez SUPPRIMER pour confirmer." } };
  }
  const admin = createServiceClient();
  if (!admin) return { ok: false, error: "Suppression indisponible : SUPABASE_SERVICE_ROLE_KEY n'est pas configurée sur le serveur." };

  // Photos stockées de l'utilisateur
  const { data: folders } = await admin.storage.from(PHOTO_BUCKET).list(session.userId, { limit: 1000 });
  for (const folder of folders ?? []) {
    const prefix = `${session.userId}/${folder.name}`;
    const { data: files } = await admin.storage.from(PHOTO_BUCKET).list(prefix, { limit: 1000 });
    if (files?.length) await admin.storage.from(PHOTO_BUCKET).remove(files.map((f) => `${prefix}/${f.name}`));
  }
  // Supprime l'utilisateur : profil, annonces, favoris, recherches… sont supprimés en cascade
  const { error } = await admin.auth.admin.deleteUser(session.userId);
  if (error) return { ok: false, error: "Suppression impossible. Contactez-nous." };

  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/?compte=supprime");
}
