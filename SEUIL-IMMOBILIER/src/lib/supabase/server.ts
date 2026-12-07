import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { createClient as createJsClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isSupabaseConfigured } from "../env";

/** Client Supabase lié à la session de l'utilisateur (cookies). RLS appliquée. */
export async function createClient() {
  if (!isSupabaseConfigured()) throw new Error("Supabase n'est pas configuré (voir .env.example).");
  const cookieStore = await cookies();
  return createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Appel depuis un Server Component : le proxy se charge de rafraîchir la session.
        }
      },
    },
  });
}

/**
 * Client « service » : contourne la RLS. Réservé à quelques opérations serveur
 * explicitement contrôlées (suppression de compte RGPD). Ne jamais l'exposer.
 */
export function createServiceClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!isSupabaseConfigured() || !key) return null;
  return createJsClient(SUPABASE_URL, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
