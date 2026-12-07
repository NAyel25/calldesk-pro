import Link from "next/link";
import { requireAdmin } from "@/lib/data/session";
import { createClient } from "@/lib/supabase/server";
import { ReportControls } from "@/components/dashboard/admin-controls";
import { EmptyState } from "@/components/dashboard/shell";
import { Badge } from "@/components/ui/badge";
import { REPORT_REASON_LABEL, REPORT_STATUS_LABEL, formatDateTime } from "@/lib/format";
import type { ReportReason, ReportStatus } from "@/lib/types";
import { cn } from "@/lib/cn";

export default async function AdminReports({ searchParams }: { searchParams: Promise<{ statut?: string }> }) {
  await requireAdmin();
  const { statut = "open" } = await searchParams;
  const status: ReportStatus = statut === "resolved" || statut === "dismissed" ? statut : "open";
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("reports")
    .select("id, reason, details, status, created_at, resolved_at, listing_id, listings(title, city, status)")
    .eq("status", status)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw new Error(error.message);
  type Row = { id: string; reason: ReportReason; details: string | null; status: ReportStatus; created_at: string; resolved_at: string | null; listing_id: string; listings: { title: string; city: string; status: string } | null };
  const reports = (data ?? []) as unknown as Row[];

  return (
    <div>
      <div className="flex gap-1.5">
        {(["open", "resolved", "dismissed"] as const).map((s) => (
          <Link key={s} href={`/admin/signalements?statut=${s}`} className={cn("rounded-full border px-3.5 py-1.5 text-[13px]", status === s ? "border-ink bg-ink text-paper" : "border-line bg-white hover:border-mist")}>
            {REPORT_STATUS_LABEL[s]}
          </Link>
        ))}
      </div>
      {reports.length === 0 ? (
        <div className="mt-8"><EmptyState title="Aucun signalement">Rien à traiter dans cette catégorie.</EmptyState></div>
      ) : (
        <ul className="mt-8 space-y-3">
          {reports.map((r) => (
            <li key={r.id} className="grid gap-4 rounded-[var(--radius-card)] border border-line bg-white p-5 md:grid-cols-[1fr_auto] md:items-center">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={r.reason === "fraud" ? "danger" : "warning"}>{REPORT_REASON_LABEL[r.reason]}</Badge>
                  <span className="text-[12px] text-mist">{formatDateTime(r.created_at)}</span>
                </div>
                <Link href={`/biens/${r.listing_id}`} className="mt-2 block font-medium hover:underline">
                  {r.listings?.title ?? "Annonce supprimée"} {r.listings && <span className="font-normal text-stone">· {r.listings.city}</span>}
                </Link>
                {r.details && <p className="mt-1.5 text-sm text-graphite">« {r.details} »</p>}
              </div>
              {status === "open" && <ReportControls id={r.id} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
