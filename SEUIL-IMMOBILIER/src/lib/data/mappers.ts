import { PHOTO_BUCKET, SUPABASE_URL } from "../env";
import type { Listing, ListingPhoto, ListingSummary, Profile } from "../types";

export interface PhotoRow {
  id: string;
  storage_path: string | null;
  external_url: string | null;
  alt: string;
  position: number;
}

export interface ListingRow {
  id: string;
  owner_id: string;
  title: string;
  description: string;
  transaction: Listing["transaction"];
  property_type: Listing["propertyType"];
  price: number;
  surface: number | string;
  land_surface: number | string | null;
  rooms: number;
  bedrooms: number;
  bathrooms: number;
  floor: number | null;
  year_built: number | null;
  energy_class: string | null;
  features: string[] | null;
  address: string;
  city: string;
  postal_code: string;
  latitude: number;
  longitude: number;
  status: Listing["status"];
  rejection_reason: string | null;
  is_demo: boolean;
  views_count: number;
  created_at: string;
  published_at: string | null;
  listing_photos?: PhotoRow[] | null;
}

export interface ProfileRow {
  id: string;
  full_name: string;
  phone: string | null;
  bio: string | null;
  role: Profile["role"];
  is_suspended: boolean;
  created_at: string;
}

export const LISTING_COLUMNS =
  "id, owner_id, title, description, transaction, property_type, price, surface, land_surface, rooms, bedrooms, bathrooms, floor, year_built, energy_class, features, address, city, postal_code, latitude, longitude, status, rejection_reason, is_demo, views_count, created_at, published_at, listing_photos(id, storage_path, external_url, alt, position)";

export function publicPhotoUrl(path: string): string {
  return `${SUPABASE_URL}/storage/v1/object/public/${PHOTO_BUCKET}/${path.split("/").map(encodeURIComponent).join("/")}`;
}

export function mapPhoto(row: PhotoRow): ListingPhoto {
  return {
    id: row.id,
    url: row.storage_path ? publicPhotoUrl(row.storage_path) : (row.external_url ?? ""),
    alt: row.alt,
    position: row.position,
    storagePath: row.storage_path,
  };
}

export function mapListing(row: ListingRow): Listing {
  return {
    id: row.id,
    ownerId: row.owner_id,
    title: row.title,
    description: row.description,
    transaction: row.transaction,
    propertyType: row.property_type,
    price: row.price,
    surface: Number(row.surface),
    landSurface: row.land_surface === null ? null : Number(row.land_surface),
    rooms: row.rooms,
    bedrooms: row.bedrooms,
    bathrooms: row.bathrooms,
    floor: row.floor,
    yearBuilt: row.year_built,
    energyClass: row.energy_class,
    features: row.features ?? [],
    address: row.address,
    city: row.city,
    postalCode: row.postal_code,
    latitude: row.latitude,
    longitude: row.longitude,
    status: row.status,
    rejectionReason: row.rejection_reason,
    isDemo: row.is_demo,
    viewsCount: row.views_count,
    createdAt: row.created_at,
    publishedAt: row.published_at,
    photos: (row.listing_photos ?? []).map(mapPhoto).sort((a, b) => a.position - b.position),
  };
}

export function toSummary(l: Listing): ListingSummary {
  return {
    id: l.id,
    title: l.title,
    transaction: l.transaction,
    propertyType: l.propertyType,
    price: l.price,
    surface: l.surface,
    rooms: l.rooms,
    bedrooms: l.bedrooms,
    bathrooms: l.bathrooms,
    address: l.address,
    city: l.city,
    postalCode: l.postalCode,
    latitude: l.latitude,
    longitude: l.longitude,
    isDemo: l.isDemo,
    description: l.description.length > 220 ? `${l.description.slice(0, 217).trimEnd()}…` : l.description,
    status: l.status,
    createdAt: l.createdAt,
    cover: l.photos[0] ?? null,
    photoCount: l.photos.length,
  };
}

export function mapProfile(row: ProfileRow): Profile {
  return {
    id: row.id,
    fullName: row.full_name,
    phone: row.phone,
    bio: row.bio,
    role: row.role,
    isSuspended: row.is_suspended,
    createdAt: row.created_at,
  };
}
