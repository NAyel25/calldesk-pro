import Link from "next/link";
import { requireAdmin } from "@/lib/data/session";
import { createClient } from "@/lib/supabase/server";
import { LISTING_COLUMNS, mapListing, type ListingRow } from "@/lib/data/mappers";
import { ModerationControls } from "@/components/dashboard/admin-controls";
import { EmptyState } from "@/components/dashboard/shell";
import { Badge, DemoBadge } from "@/components/ui/badge";
import { SmartImage } from "@/components/ui/smart-image";
import { STATUS_LABEL, PROPERTY_TYPE_LABEL, formatDateTime, formatPrice } from "@/lib/format";
import type { ListingStatus } from "@/lib/types";
import { cn } from "@/lib/cn";

const TABS: { value: ListingStatus | "all"; label: string }[] = [
  { value: "pending", label: "À valider" },
  { value: "published", label: "Publiées" },
  { value: "rejected", label: "Refusées" },
  { value: "archived", label: "Archivées" },
  { value: "draft", label: "Brouillons" },
  { value: "all", label: "Toutes" },
];

export default async function AdminListings({ searchParams }: { searchParams: Promise<{ statut?: string; q?: string }> }) {
  await requireAdmin();
  const { statut = "pending", q = "" } = await searchParams;
  const status = TABS.some((t) => t.value === statut) ? (statut as ListingStatus | "all") : "pending";
  const supabase = await createClient();
  let query = supabase.from("listings").select(LISTING_COLUMNS).order("updated_at", { ascending: false }).limit(100);
  if (status !== "all") query = query.eq("status", status);
  const term = q.replace(/[%_,()\\]/g, " ").trim().slice(0, 80);
  if (term) query = query.or(`title.ilike.%${term}%,city.ilike.%${term}%`);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  const listings = ((data ?? []) as unknown as ListingRow[]).map(mapListing);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap gap-1.5">
          {TABS.map((t) => (
            <Link
              key={t.value}
              href={`/admin/annonces?statut=${t.value}`}
              aria-current={status === t.value ? "page" : undefined}
              className={cn("rounded-full border px-3.5 py-1.5 text-[13px] transition-colors", status === t.value ? "border-ink bg-ink text-paper" : "border-line bg-white hover:border-mist")}
            >
              {t.label}
            </Link>
          ))}
        </div>
        <form className="flex gap-2" action="/admin/annonces">
          <input type="hidden" name="statut" value={status} />
          <label htmlFor="admin-q" className="sr-only">Rechercher</label>
          <input id="admin-q" name="q" defaultValue={q} placeholder="Titre ou ville" className="field h-10 w-56" />
        </form>
      </div>

      {listings.length === 0 ? (
        <div className="mt-8"><EmptyState title="Rien à afficher">Aucune annonce dans cette catégorie.</EmptyState></div>
      ) : (
        <ul className="mt-8 space-y-3">
          {listings.map((l) => (
            <li key={l.id} className="grid gap-4 rounded-[var(--radius-card)] border border-line bg-white p-4 md:grid-cols-[120px_1fr_auto] md:items-center">
              <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-ivory">
                <SmartImage src={l.photos[0]?.url ?? ""} alt="" fill sizes="120px" className="object-cover" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone={l.status === "published" ? "success" : l.status === "pending" ? "warning" : l.status === "rejected" ? "danger" : "neutral"}>{STATUS_LABEL[l.status]}</Badge>
                  <Badge>{PROPERTY_TYPE_LABEL[l.propertyType]}</Badge>
                  {l.isDemo && <DemoBadge className="!bg-sand-light" />}
                </div>
                <Link href={`/biens/${l.id}`} className="mt-1.5 block truncate font-medium hover:underline">{l.title}</Link>
                <p className="text-[13px] text-stone">
                  {formatPrice(l.price, l.transaction)} · {l.postalCode} {l.city} · {l.photos.length} photo(s) · créée {formatDateTime(l.createdAt)}
                </p>
                <p className="mt-1 line-clamp-2 text-[13px] text-mist">{l.description}</p>
                {l.rejectionReason && <p className="mt-1 text-[12px] text-danger">Motif : {l.rejectionReason}</p>}
              </div>
              <div className="md:w-[340px]"><ModerationControls id={l.id} status={l.status} /></div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
