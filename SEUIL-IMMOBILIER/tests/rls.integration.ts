/**
 * Tests de sécurité de la base (RLS, déclencheurs, stockage) contre un Supabase réel.
 *   npx supabase start && npm run seed && npm run test:db
 */
import { config } from "dotenv";
import assert from "node:assert/strict";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";

config({ path: ".env.local" });
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const anon = createClient(url, anonKey, { auth: { persistSession: false } });

async function newUser(name: string): Promise<{ client: SupabaseClient; id: string }> {
  const client = createClient(url, anonKey, { auth: { persistSession: false } });
  const { data, error } = await client.auth.signUp({ email: `test-${randomUUID()}@seuil.invalid`, password: "MotDePasse123", options: { data: { full_name: name } } });
  if (error || !data.user) throw error ?? new Error("signup");
  return { client, id: data.user.id };
}

const listing = (overrides: Record<string, unknown> = {}) => ({
  title: "Appartement de test sécurité",
  description: "Description suffisamment longue pour respecter la contrainte de quarante caractères.",
  transaction: "sale",
  property_type: "apartment",
  price: 100000,
  surface: 40,
  rooms: 2,
  bedrooms: 1,
  bathrooms: 1,
  address: "1 rue du Test",
  city: "Testville",
  postal_code: "75001",
  latitude: 48.86,
  longitude: 2.34,
  ...overrides,
});

let passed = 0;
async function test(name: string, fn: () => Promise<void>) {
  await fn();
  passed++;
  console.log(`  ✓ ${name}`);
}

(async () => {
  const a = await newUser("Alice Test");
  const b = await newUser("Bruno Test");

  let aListingId = "";
  await test("un vendeur ne peut pas s'auto-publier ni gonfler ses vues", async () => {
    const { data, error } = await a.client.from("listings").insert(listing({ owner_id: a.id, status: "published", views_count: 9999, is_demo: true })).select().single();
    assert.equal(error, null);
    assert.equal(data.status, "pending");
    assert.equal(data.views_count, 0);
    assert.equal(data.is_demo, false);
    aListingId = data.id;
  });

  await test("impossible de créer une annonce au nom d'un autre (propriétaire forcé)", async () => {
    const { data } = await b.client.from("listings").insert(listing({ owner_id: a.id })).select("id, owner_id").single();
    assert.equal(data?.owner_id, b.id);
    await b.client.from("listings").delete().eq("id", data!.id);
  });

  await test("une annonce en validation est invisible du public et des autres", async () => {
    const r1 = await anon.from("listings").select("id").eq("id", aListingId);
    const r2 = await b.client.from("listings").select("id").eq("id", aListingId);
    assert.equal(r1.data?.length, 0);
    assert.equal(r2.data?.length, 0);
  });

  await test("un autre utilisateur ne peut ni modifier ni supprimer l'annonce", async () => {
    const u = await b.client.from("listings").update({ price: 1 }).eq("id", aListingId).select();
    const d = await b.client.from("listings").delete().eq("id", aListingId).select();
    assert.equal(u.data?.length ?? 0, 0);
    assert.equal(d.data?.length ?? 0, 0);
  });

  await test("un utilisateur ne peut pas se promouvoir administrateur", async () => {
    const { error } = await a.client.from("profiles").update({ role: "admin" }).eq("id", a.id);
    assert.ok(error);
  });

  await test("les fonctions d'administration sont refusées", async () => {
    assert.ok((await a.client.rpc("admin_platform_stats")).error);
    assert.ok((await anon.rpc("admin_list_users")).error);
  });

  await test("les annonces publiées sont lisibles anonymement", async () => {
    const { data } = await anon.from("listings").select("id, status").eq("status", "published").limit(3);
    assert.ok((data?.length ?? 0) > 0);
  });

  const { data: published } = await anon.from("listings").select("id, owner_id").eq("status", "published").limit(1).single();

  await test("contact anonyme : destinataire imposé par la base", async () => {
    const { error } = await anon.from("inquiries").insert({ listing_id: published!.id, owner_id: b.id, name: "Visiteur", email: "visiteur@example.com", message: "Bonjour, toujours disponible ?" });
    assert.equal(error, null);
    const mine = await b.client.from("inquiries").select("id").eq("listing_id", published!.id);
    assert.equal(mine.data?.length, 0, "le message ne doit pas être détourné vers B");
  });

  await test("impossible de contacter une annonce non publiée", async () => {
    const { error } = await anon.from("inquiries").insert({ listing_id: aListingId, name: "X", email: "x@example.com", message: "Message de test assez long" });
    assert.ok(error);
  });

  await test("les demandes d'un vendeur sont privées", async () => {
    const r = await b.client.from("inquiries").select("id").eq("owner_id", published!.owner_id);
    assert.equal(r.data?.length, 0);
  });

  await test("stockage : envoi interdit dans le dossier d'un autre", async () => {
    const blob = new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: "image/jpeg" });
    const bad = await b.client.storage.from("listing-photos").upload(`${a.id}/${aListingId}/x.jpg`, blob, { contentType: "image/jpeg" });
    assert.ok(bad.error);
    const ok = await a.client.storage.from("listing-photos").upload(`${a.id}/${aListingId}/x.jpg`, blob, { contentType: "image/jpeg" });
    assert.equal(ok.error, null);
    await a.client.storage.from("listing-photos").remove([`${a.id}/${aListingId}/x.jpg`]);
  });

  await test("favoris : chacun ne voit que les siens", async () => {
    await a.client.from("favorites").insert({ user_id: a.id, listing_id: published!.id });
    const spoof = await b.client.from("favorites").insert({ user_id: a.id, listing_id: published!.id });
    assert.ok(spoof.error);
    const seen = await b.client.from("favorites").select("*").eq("user_id", a.id);
    assert.equal(seen.data?.length, 0);
  });

  await a.client.from("listings").delete().eq("id", aListingId);
  console.log(`\n${passed} tests de sécurité réussis.`);
})().catch((e) => {
  console.error("✗", e);
  process.exit(1);
});
