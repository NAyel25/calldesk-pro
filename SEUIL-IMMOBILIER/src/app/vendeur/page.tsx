import Link from "next/link";
import { Plus } from "lucide-react";
import { requireUser } from "@/lib/data/session";
import { getOwnerListings } from "@/lib/data/listings";
import { getSellerStats } from "@/lib/data/seller";
import { StatCard, EmptyState } from "@/components/dashboard/shell";
import { ViewsChart } from "@/components/dashboard/views-chart";
import { ListingRowActions } from "@/components/dashboard/listing-row-actions";
import { ButtonLink } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SmartImage } from "@/components/ui/smart-image";
import { STATUS_LABEL, formatDate, formatNumber, formatPrice } from "@/lib/format";
import type { ListingStatus } from "@/lib/types";

const tone: Record<ListingStatus, "success" | "warning" | "danger" | "neutral" | "sand"> = {
  published: "success",
  pending: "warning",
  rejected: "danger",
  draft: "neutral",
  archived: "sand",
};

export default async function SellerDashboard() {
  const session = await requireUser("/vendeur");
  const listings = await getOwnerListings(session.userId);
  const stats = await getSellerStats(session.userId, listings.map((l) => l.id));
  const totalViews = listings.reduce((s, l) => s + l.viewsCount, 0);
  const totalFavs = [...stats.favorites.values()].reduce((s, n) => s + n, 0);

  if (!listings.length) {
    return (
      <EmptyState title="Publiez votre première annonce" action={<ButtonLink href="/vendeur/annonces/nouvelle"><Plus className="size-4" aria-hidden /> Publier une annonce</ButtonLink>}>
        Décrivez votre bien, ajoutez vos photos et placez-le sur la carte. Notre équipe le valide avant sa mise en ligne.
      </EmptyState>
    );
  }

  return (
    <div className="space-y-10">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Annonces en ligne" value={listings.filter((l) => l.status === "published").length} hint={`${listings.filter((l) => l.status === "pending").length} en validation`} />
        <StatCard label="Vues totales" value={formatNumber(totalViews)} />
        <StatCard label="Ajouts en favoris" value={formatNumber(totalFavs)} />
        <StatCard label="Demandes reçues" value={stats.totalInquiries} hint={stats.newInquiries ? `${stats.newInquiries} non lue${stats.newInquiries > 1 ? "s" : ""}` : "Tout est lu"} />
      </div>

      <ViewsChart data={stats.daily} />

      <section>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-medium">Mes annonces</h2>
          <ButtonLink href="/vendeur/annonces/nouvelle" size="sm"><Plus className="size-4" aria-hidden /> Nouvelle annonce</ButtonLink>
        </div>
        <div className="mt-5 overflow-x-auto rounded-[var(--radius-card)] border border-line bg-white">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="border-b border-line text-left text-[12px] text-stone">
              <tr>
                <th className="px-5 py-3 font-normal">Annonce</th>
                <th className="px-3 py-3 font-normal">Statut</th>
                <th className="px-3 py-3 text-right font-normal">Vues</th>
                <th className="px-3 py-3 text-right font-normal">Favoris</th>
                <th className="px-3 py-3 text-right font-normal">Demandes</th>
                <th className="px-5 py-3 text-right font-normal"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {listings.map((l) => (
                <tr key={l.id} className="transition-colors hover:bg-paper">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-4">
                      <div className="relative h-14 w-20 shrink-0 overflow-hidden rounded-lg bg-ivory">
                        <SmartImage src={l.photos[0]?.url ?? ""} alt="" fill sizes="80px" className="object-cover" />
                      </div>
                      <div className="min-w-0">
                        <Link href={`/vendeur/annonces/${l.id}`} className="line-clamp-1 font-medium hover:underline">{l.title}</Link>
                        <p className="text-[12px] text-stone">
                          {formatPrice(l.price, l.transaction)} · {l.city} · créée le {formatDate(l.createdAt)}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <Badge tone={tone[l.status]} title={l.rejectionReason ?? undefined}>{STATUS_LABEL[l.status]}</Badge>
                    {l.status === "rejected" && l.rejectionReason && <p className="mt-1 max-w-[180px] truncate text-[11px] text-danger">{l.rejectionReason}</p>}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">{formatNumber(l.viewsCount)}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{stats.favorites.get(l.id) ?? 0}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{stats.inquiriesByListing.get(l.id) ?? 0}</td>
                  <td className="px-5 py-3"><ListingRowActions id={l.id} status={l.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
