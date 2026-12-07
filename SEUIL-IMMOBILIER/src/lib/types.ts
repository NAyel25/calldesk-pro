export type TransactionType = "sale" | "rent";
export type PropertyType = "apartment" | "house" | "land";
export type ListingStatus = "draft" | "pending" | "published" | "rejected" | "archived";
export type InquiryStatus = "new" | "read" | "replied" | "archived";
export type ReportReason = "fraud" | "wrong_info" | "duplicate" | "unavailable" | "offensive" | "other";
export type ReportStatus = "open" | "resolved" | "dismissed";
export type UserRole = "user" | "admin";

export interface ListingPhoto {
  id: string;
  url: string;
  alt: string;
  position: number;
  storagePath: string | null;
}

export interface Listing {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  transaction: TransactionType;
  propertyType: PropertyType;
  price: number;
  surface: number;
  landSurface: number | null;
  rooms: number;
  bedrooms: number;
  bathrooms: number;
  floor: number | null;
  yearBuilt: number | null;
  energyClass: string | null;
  features: string[];
  address: string;
  city: string;
  postalCode: string;
  latitude: number;
  longitude: number;
  status: ListingStatus;
  rejectionReason: string | null;
  isDemo: boolean;
  viewsCount: number;
  createdAt: string;
  publishedAt: string | null;
  photos: ListingPhoto[];
}

/** Version allégée pour les cartes et la carte interactive. */
export type ListingSummary = Pick<
  Listing,
  | "id"
  | "title"
  | "transaction"
  | "propertyType"
  | "price"
  | "surface"
  | "rooms"
  | "bedrooms"
  | "bathrooms"
  | "address"
  | "city"
  | "postalCode"
  | "latitude"
  | "longitude"
  | "isDemo"
  | "description"
  | "status"
  | "createdAt"
> & { cover: ListingPhoto | null; photoCount: number };

export interface Profile {
  id: string;
  fullName: string;
  phone: string | null;
  bio: string | null;
  role: UserRole;
  isSuspended: boolean;
  createdAt: string;
}

export interface SessionInfo {
  userId: string;
  email: string;
  profile: Profile;
}

export interface Inquiry {
  id: string;
  listingId: string;
  listingTitle: string;
  name: string;
  email: string;
  phone: string | null;
  message: string;
  status: InquiryStatus;
  createdAt: string;
}

export interface ActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
  data?: T;
}
