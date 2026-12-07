import Link from "next/link";
import { EmptyState } from "@/components/dashboard/shell";
import { ButtonLink } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/data/session";
import { INQUIRY_STATUS_LABEL, formatDateTime } from "@/lib/format";
import type { InquiryStatus } from "@/lib/types";

export default async function SentMessagesPage() {
  const session = await requireUser("/compte/messages");
  const supabase = await createClient();
  const { data } = await supabase
    .from("inquiries")
    .select("id, message, status, created_at, listing_id, listings(title, city)")
    .eq("sender_id", session.userId)
    .order("created_at", { ascending: false });
  type Row = { id: string; message: string; status: InquiryStatus; created_at: string; listing_id: string; listings: { title: string; city: string } | null };
  const rows = (data ?? []) as unknown as Row[];
  if (!rows.length) {
    return (
      <EmptyState title="Aucun message envoyé" action={<ButtonLink href="/recherche">Trouver un bien</ButtonLink>}>
        Les demandes envoyées aux vendeurs depuis les annonces apparaîtront ici.
      </EmptyState>
    );
  }
  return (
    <ul className="max-w-3xl space-y-4">
      {rows.map((r) => (
        <li key={r.id} className="rounded-[var(--radius-card)] border border-line bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link href={`/biens/${r.listing_id}`} className="font-medium hover:underline">
              {r.listings?.title ?? "Annonce supprimée"} {r.listings && <span className="font-normal text-stone">· {r.listings.city}</span>}
            </Link>
            <Badge tone={r.status === "replied" ? "success" : "neutral"}>{r.status === "new" ? "Envoyée" : INQUIRY_STATUS_LABEL[r.status]}</Badge>
          </div>
          <p className="mt-3 whitespace-pre-line text-sm text-graphite">{r.message}</p>
          <p className="mt-3 text-[12px] text-mist">{formatDateTime(r.created_at)}</p>
        </li>
      ))}
    </ul>
  );
}
