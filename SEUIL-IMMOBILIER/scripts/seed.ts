/**
 * Charge les DONNÉES DE DÉMONSTRATION dans Supabase (annonces marquées is_demo = true).
 *   npm run seed
 * Nécessite NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY (.env.local).
 * Idempotent : les annonces de démonstration existantes sont remplacées.
 * Optionnel : SEED_ADMIN_EMAIL + SEED_ADMIN_PASSWORD créent (ou promeuvent) un administrateur.
 */
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import { DEMO_LISTINGS } from "../src/lib/demo/listings";

config({ path: ".env.local" });
config();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error("✗ NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont requis (.env.local).");
  process.exit(1);
}

const supabase = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
const DEMO_EMAIL = "vendeur-demo@seuil.invalid";

async function ensureUser(email: string, password: string, fullName: string): Promise<string> {
  for (let page = 1; page < 50; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const found = data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
    if (found) return found.id;
    if (data.users.length < 200) break;
  }
  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (error) throw error;
  return data.user.id;
}

async function main() {
  // 1. Compte vendeur de démonstration (mot de passe aléatoire : il n'est pas destiné à être utilisé)
  const ownerId = await ensureUser(DEMO_EMAIL, randomBytes(24).toString("base64url"), "Seuil — Démonstration");
  console.log(`✓ Vendeur de démonstration : ${DEMO_EMAIL}`);

  // 2. Remplacement des annonces de démonstration
  const { error: delError } = await supabase.from("listings").delete().eq("is_demo", true);
  if (delError) throw delError;

  const rows = DEMO_LISTINGS.map((l) => ({
    id: l.id,
    owner_id: ownerId,
    title: l.title,
    description: l.description,
    transaction: l.transaction,
    property_type: l.propertyType,
    price: l.price,
    surface: l.surface,
    land_surface: l.landSurface,
    rooms: l.rooms,
    bedrooms: l.bedrooms,
    bathrooms: l.bathrooms,
    floor: l.floor,
    year_built: l.yearBuilt,
    energy_class: l.energyClass,
    features: l.features,
    address: l.address,
    city: l.city,
    postal_code: l.postalCode,
    latitude: l.latitude,
    longitude: l.longitude,
    status: "published",
    is_demo: true,
    created_at: l.createdAt,
    published_at: l.publishedAt,
  }));
  const { error: insError } = await supabase.from("listings").insert(rows);
  if (insError) throw insError;

  const photos = DEMO_LISTINGS.flatMap((l) =>
    l.photos.map((p) => ({ listing_id: l.id, external_url: p.url, alt: p.alt, position: p.position })),
  );
  const { error: photoError } = await supabase.from("listing_photos").insert(photos);
  if (photoError) throw photoError;
  console.log(`✓ ${rows.length} annonces de démonstration et ${photos.length} photos insérées`);

  // 3. Administrateur (optionnel)
  const adminEmail = process.env.SEED_ADMIN_EMAIL;
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  if (adminEmail && adminPassword) {
    const adminId = await ensureUser(adminEmail, adminPassword, "Administrateur");
    const { error } = await supabase.from("profiles").update({ role: "admin" }).eq("id", adminId);
    if (error) throw error;
    console.log(`✓ Administrateur : ${adminEmail}`);
  }
}

main().catch((e) => {
  console.error("✗ Échec du chargement :", e.message ?? e);
  process.exit(1);
});
