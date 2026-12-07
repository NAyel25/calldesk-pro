import type { ListingStatus, PropertyType, TransactionType, InquiryStatus, ReportReason, ReportStatus } from "./types";

const euro = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const compact = new Intl.NumberFormat("fr-FR", { notation: "compact", maximumFractionDigits: 1 });
const integer = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

export function formatPrice(price: number, transaction: TransactionType): string {
  return transaction === "rent" ? `${euro.format(price)} / mois` : euro.format(price);
}

/** Libellé court pour les marqueurs de carte : « 1,2 M € », « 950 € ». */
export function formatPriceShort(price: number): string {
  return `${price >= 10000 ? compact.format(price) : integer.format(price)} €`;
}

export function formatSurface(surface: number): string {
  return `${integer.format(surface)} m²`;
}

export function formatNumber(n: number): string {
  return integer.format(n);
}

export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric" }).format(new Date(iso));
}

export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
}

export const PROPERTY_TYPE_LABEL: Record<PropertyType, string> = {
  apartment: "Appartement",
  house: "Maison",
  land: "Terrain",
};

export const TRANSACTION_LABEL: Record<TransactionType, string> = {
  sale: "Achat",
  rent: "Location",
};

export const TRANSACTION_VERB: Record<TransactionType, string> = {
  sale: "À vendre",
  rent: "À louer",
};

export const STATUS_LABEL: Record<ListingStatus, string> = {
  draft: "Brouillon",
  pending: "En validation",
  published: "Publiée",
  rejected: "Refusée",
  archived: "Archivée",
};

export const INQUIRY_STATUS_LABEL: Record<InquiryStatus, string> = {
  new: "Nouvelle",
  read: "Lue",
  replied: "Répondue",
  archived: "Archivée",
};

export const REPORT_REASON_LABEL: Record<ReportReason, string> = {
  fraud: "Annonce frauduleuse ou arnaque",
  wrong_info: "Informations erronées",
  duplicate: "Annonce en double",
  unavailable: "Bien plus disponible",
  offensive: "Contenu inapproprié",
  other: "Autre motif",
};

export const REPORT_STATUS_LABEL: Record<ReportStatus, string> = {
  open: "Ouvert",
  resolved: "Traité",
  dismissed: "Classé sans suite",
};

export const FEATURES: { value: string; label: string }[] = [
  { value: "balcony", label: "Balcon" },
  { value: "terrace", label: "Terrasse" },
  { value: "garden", label: "Jardin" },
  { value: "parking", label: "Parking" },
  { value: "elevator", label: "Ascenseur" },
  { value: "pool", label: "Piscine" },
  { value: "cellar", label: "Cave" },
  { value: "furnished", label: "Meublé" },
  { value: "view", label: "Vue dégagée" },
  { value: "fireplace", label: "Cheminée" },
  { value: "concierge", label: "Gardien" },
  { value: "renovated", label: "Rénové" },
];

export const FEATURE_LABEL: Record<string, string> = Object.fromEntries(FEATURES.map((f) => [f.value, f.label]));

export function pluralize(n: number, singular: string, plural = `${singular}s`): string {
  return `${formatNumber(n)} ${n > 1 ? plural : singular}`;
}
