import { describe, expect, it } from "vitest";
import { inquirySchema, listingSchema, signUpSchema } from "@/lib/validation";

const valid = {
  title: "Bel appartement lumineux",
  description: "Un appartement traversant et lumineux, entièrement rénové, proche de toutes commodités.",
  transaction: "sale",
  propertyType: "apartment",
  price: "350 000",
  surface: "72,5",
  landSurface: "",
  rooms: "3",
  bedrooms: "2",
  bathrooms: "1",
  floor: "",
  yearBuilt: "1965",
  energyClass: "c",
  features: ["balcony", "unknown"],
  address: "12 rue des Lilas",
  city: "Lyon",
  postalCode: "69003",
  latitude: 45.76,
  longitude: 4.85,
  status: "pending",
};

describe("annonce", () => {
  it("normalise une saisie valide", () => {
    const r = listingSchema.safeParse(valid);
    expect(r.success).toBe(true);
    if (!r.success) return;
    expect(r.data.price).toBe(350000);
    expect(r.data.surface).toBe(72.5);
    expect(r.data.energyClass).toBe("C");
    expect(r.data.floor).toBeNull();
    expect(r.data.features).toEqual(["balcony"]);
  });

  it("refuse les incohérences", () => {
    expect(listingSchema.safeParse({ ...valid, postalCode: "6900" }).success).toBe(false);
    expect(listingSchema.safeParse({ ...valid, price: "0" }).success).toBe(false);
    expect(listingSchema.safeParse({ ...valid, description: "trop court" }).success).toBe(false);
    expect(listingSchema.safeParse({ ...valid, bedrooms: "5" }).success).toBe(false);
    expect(listingSchema.safeParse({ ...valid, latitude: "" }).success).toBe(false);
  });
});

describe("formulaires publics", () => {
  it("exige consentement et mot de passe robuste à l'inscription", () => {
    expect(signUpSchema.safeParse({ fullName: "Ana", email: "a@b.fr", password: "motdepasse", consent: "on" }).success).toBe(false);
    expect(signUpSchema.safeParse({ fullName: "Ana", email: "a@b.fr", password: "motdepasse1" }).success).toBe(false);
    expect(signUpSchema.safeParse({ fullName: "Ana", email: "a@b.fr", password: "motdepasse1", consent: "on" }).success).toBe(true);
  });

  it("bloque le champ piège anti-robots", () => {
    const base = { listingId: "d3e00000-0000-4000-8000-000000000001", name: "Ana", email: "a@b.fr", phone: "", message: "Bonjour, une visite ?", consent: "on" };
    expect(inquirySchema.safeParse(base).success).toBe(true);
    expect(inquirySchema.safeParse({ ...base, website: "spam.example" }).success).toBe(false);
  });
});
