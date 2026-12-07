import { describe, expect, it } from "vitest";
import { matchesFilters, parseLocationInput, parseSearchParams, searchHref, toSearchParams, DEFAULT_FILTERS } from "@/lib/search";
import { DEMO_LISTINGS } from "@/lib/demo/listings";

describe("paramètres de recherche", () => {
  it("ignore les valeurs invalides", () => {
    const f = parseSearchParams({ transaction: "hack", type: "house,castle", pmin: "-5", ch: "abc", cp: "75A", zone: "1,2,3", tri: "drop" });
    expect(f.transaction).toBe("sale");
    expect(f.types).toEqual(["house"]);
    expect(f.priceMin).toBeNull();
    expect(f.bedrooms).toBeNull();
    expect(f.postalCode).toBe("");
    expect(f.bounds).toBeNull();
    expect(f.sort).toBe("recent");
  });

  it("inverse un prix min/max incohérent", () => {
    const f = parseSearchParams({ pmin: "900000", pmax: "100000" });
    expect(f.priceMin).toBe(100000);
    expect(f.priceMax).toBe(900000);
  });

  it("aller-retour URL ↔ filtres", () => {
    const f = { ...DEFAULT_FILTERS, transaction: "rent" as const, city: "Lyon", types: ["apartment" as const], priceMax: 1500, bedrooms: 2, features: ["balcony"], bounds: [45.7, 4.8, 45.8, 4.9] as [number, number, number, number] };
    const back = parseSearchParams(toSearchParams(f));
    expect(back).toEqual(f);
    expect(searchHref(f)).toContain("/recherche?transaction=rent");
  });

  it("interprète la saisie libre", () => {
    expect(parseLocationInput("75011")).toEqual({ city: "", postalCode: "75011" });
    expect(parseLocationInput(" Bordeaux ")).toEqual({ city: "Bordeaux", postalCode: "" });
  });

  it("filtre en mémoire (accents, prix, zone)", () => {
    const f = { ...DEFAULT_FILTERS, city: "ecully" };
    expect(DEMO_LISTINGS.filter((l) => matchesFilters(l, f)).map((l) => l.city)).toEqual(["Écully"]);
    const rent = DEMO_LISTINGS.filter((l) => matchesFilters(l, { ...DEFAULT_FILTERS, transaction: "rent", priceMax: 1200 }));
    expect(rent.every((l) => l.transaction === "rent" && l.price <= 1200)).toBe(true);
    const paris = DEMO_LISTINGS.filter((l) => matchesFilters(l, { ...DEFAULT_FILTERS, bounds: [48.8, 2.2, 48.9, 2.45] }));
    expect(paris.every((l) => l.city === "Paris")).toBe(true);
  });
});

describe("données de démonstration", () => {
  it("sont toutes identifiées comme démo et ont des photos", () => {
    expect(DEMO_LISTINGS.length).toBeGreaterThan(10);
    for (const l of DEMO_LISTINGS) {
      expect(l.isDemo).toBe(true);
      expect(l.photos.length).toBeGreaterThan(0);
      expect(l.postalCode).toMatch(/^\d{5}$/);
      expect(l.description.length).toBeGreaterThanOrEqual(40);
    }
  });
});
