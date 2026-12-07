import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { StatCard } from "@/components/dashboard/shell";
import { requireAdmin } from "@/lib/data/session";
import { createClient } from "@/lib/supabase/server";
import { formatNumber } from "@/lib/format";

interface PlatformStats {
  users: number;
  users_last_30d: number;
  listings_published: number;
  listings_pending: number;
  listings_rejected: number;
  inquiries: number;
  inquiries_last_30d: number;
  reports_open: number;
  views_total: number;
  favorites: number;
}

export default async function AdminHome() {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_platform_stats");
  if (error) throw new Error(error.message);
  const s = data as PlatformStats;
  return (
    <div className="space-y-10">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Utilisateurs" value={formatNumber(s.users)} hint={`+${s.users_last_30d} sur 30 jours`} />
        <StatCard label="Annonces en ligne" value={formatNumber(s.listings_published)} hint={`${s.listings_rejected} refusée(s)`} />
        <StatCard label="Demandes de contact" value={formatNumber(s.inquiries)} hint={`+${s.inquiries_last_30d} sur 30 jours`} />
        <StatCard label="Vues d'annonces" value={formatNumber(s.views_total)} hint={`${formatNumber(s.favorites)} favoris`} />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Link href="/admin/annonces?statut=pending" className="group flex items-center justify-between rounded-[var(--radius-card)] bg-ink p-7 text-paper">
          <div>
            <p className="font-display text-5xl">{s.listings_pending}</p>
            <p className="mt-2 text-sm text-paper/70">annonce(s) à valider</p>
          </div>
          <ArrowRight className="size-5 transition-transform group-hover:translate-x-1" aria-hidden />
        </Link>
        <Link href="/admin/signalements" className="group flex items-center justify-between rounded-[var(--radius-card)] border border-line bg-white p-7">
          <div>
            <p className="font-display text-5xl">{s.reports_open}</p>
            <p className="mt-2 text-sm text-stone">signalement(s) ouvert(s)</p>
          </div>
          <ArrowRight className="size-5 transition-transform group-hover:translate-x-1" aria-hidden />
        </Link>
      </div>
    </div>
  );
}
