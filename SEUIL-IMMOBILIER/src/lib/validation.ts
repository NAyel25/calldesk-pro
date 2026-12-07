import { z } from "zod";
import { FEATURES } from "./format";

const featureValues = FEATURES.map((f) => f.value);

/** Champ texte optionnel : chaîne vide → null. */
const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, { error: `${label} : ${max} caractères maximum.` })
    .transform((v) => (v.length ? v : null))
    .nullable()
    .optional()
    .transform((v) => v ?? null);

/** Nombre optionnel saisi dans un formulaire : "" → null. */
const optionalNumber = (min: number, max: number, label: string) =>
  z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : Number(String(v).replace(",", "."))),
    z
      .number({ error: `${label} : nombre invalide.` })
      .min(min, { error: `${label} : minimum ${min}.` })
      .max(max, { error: `${label} : maximum ${max}.` })
      .nullable(),
  );

const requiredNumber = (min: number, max: number, label: string, int = false) =>
  z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? undefined : Number(String(v).replace(",", ".").replace(/\s/g, ""))),
    (int ? z.number({ error: `${label} est requis.` }).int({ error: `${label} : nombre entier attendu.` }) : z.number({ error: `${label} est requis.` }))
      .min(min, { error: `${label} : minimum ${min}.` })
      .max(max, { error: `${label} : maximum ${max}.` }),
  );

export const phoneSchema = z
  .string()
  .trim()
  .max(30)
  .refine((v) => v === "" || /^[+0-9 ().-]{6,30}$/.test(v), { error: "Numéro de téléphone invalide." })
  .transform((v) => (v.length ? v : null));

export const signInSchema = z.object({
  email: z.email({ error: "Adresse e-mail invalide." }).trim().toLowerCase(),
  password: z.string().min(1, { error: "Mot de passe requis." }),
});

export const passwordSchema = z
  .string()
  .min(8, { error: "8 caractères minimum." })
  .max(72, { error: "72 caractères maximum." })
  .regex(/[a-zA-Z]/, { error: "Au moins une lettre." })
  .regex(/[0-9]/, { error: "Au moins un chiffre." });

export const signUpSchema = z.object({
  fullName: z.string().trim().min(2, { error: "Indiquez votre nom." }).max(120),
  email: z.email({ error: "Adresse e-mail invalide." }).trim().toLowerCase(),
  password: passwordSchema,
  consent: z.literal("on", { error: "Vous devez accepter la politique de confidentialité." }),
});

export const profileSchema = z.object({
  fullName: z.string().trim().min(2, { error: "Indiquez votre nom." }).max(120),
  phone: phoneSchema,
  bio: optionalText(600, "Présentation"),
});

export const listingSchema = z
  .object({
    title: z.string().trim().min(8, { error: "Titre : 8 caractères minimum." }).max(120, { error: "Titre : 120 caractères maximum." }),
    description: z
      .string()
      .trim()
      .min(40, { error: "Description : 40 caractères minimum." })
      .max(5000, { error: "Description : 5000 caractères maximum." }),
    transaction: z.enum(["sale", "rent"], { error: "Choisissez vente ou location." }),
    propertyType: z.enum(["apartment", "house", "land"], { error: "Choisissez un type de bien." }),
    price: requiredNumber(1, 99_999_999, "Le prix", true),
    surface: requiredNumber(1, 99_999, "La surface"),
    landSurface: optionalNumber(0, 9_999_999, "Surface du terrain"),
    rooms: requiredNumber(0, 50, "Le nombre de pièces", true),
    bedrooms: requiredNumber(0, 50, "Le nombre de chambres", true),
    bathrooms: requiredNumber(0, 20, "Le nombre de salles de bain", true),
    floor: optionalNumber(-5, 200, "Étage"),
    yearBuilt: optionalNumber(1000, 2100, "Année de construction"),
    energyClass: z
      .string()
      .trim()
      .toUpperCase()
      .refine((v) => v === "" || /^[A-G]$/.test(v), { error: "Classe énergie invalide." })
      .transform((v) => (v.length ? v : null)),
    features: z.array(z.string()).transform((arr) => [...new Set(arr.filter((f) => featureValues.includes(f)))]),
    address: z.string().trim().min(3, { error: "Adresse requise." }).max(200),
    city: z.string().trim().min(1, { error: "Ville requise." }).max(100),
    postalCode: z.string().trim().regex(/^\d{5}$/, { error: "Code postal à 5 chiffres." }),
    latitude: requiredNumber(-90, 90, "La position (latitude)"),
    longitude: requiredNumber(-180, 180, "La position (longitude)"),
    status: z.enum(["draft", "pending"]).default("pending"),
  })
  .refine((v) => v.propertyType === "land" || v.rooms === 0 || v.bedrooms < v.rooms || (v.rooms === 1 && v.bedrooms <= 1), {
    error: "Le nombre de chambres doit être inférieur au nombre de pièces.",
    path: ["bedrooms"],
  });

export type ListingInput = z.infer<typeof listingSchema>;

export const inquirySchema = z.object({
  listingId: z.uuid({ error: "Annonce invalide." }),
  name: z.string().trim().min(2, { error: "Indiquez votre nom." }).max(120),
  email: z.email({ error: "Adresse e-mail invalide." }).trim().toLowerCase(),
  phone: phoneSchema,
  message: z
    .string()
    .trim()
    .min(10, { error: "Message : 10 caractères minimum." })
    .max(2000, { error: "Message : 2000 caractères maximum." }),
  consent: z.literal("on", { error: "Merci d'accepter la transmission de vos coordonnées." }),
  // Champ piège anti-robots : doit rester vide
  website: z.string().max(0, { error: "Envoi refusé." }).optional(),
});

export const reportSchema = z.object({
  listingId: z.uuid(),
  reason: z.enum(["fraud", "wrong_info", "duplicate", "unavailable", "offensive", "other"], {
    error: "Choisissez un motif.",
  }),
  details: optionalText(1000, "Précisions"),
});

/** Convertit une erreur Zod en dictionnaire champ → premier message. */
export function fieldErrorsOf(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_form";
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}
