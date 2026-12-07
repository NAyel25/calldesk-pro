import type { Metadata } from "next";
import { DashboardShell } from "@/components/dashboard/shell";
import { requireAdmin } from "@/lib/data/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Administration", robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  const supabase = await createClient();
  const [pending, reports] = await Promise.all([
    supabase.from("listings").select("id", { count: "exact", head: true }).eq("status", "pending"),
    supabase.from("reports").select("id", { count: "exact", head: true }).eq("status", "open"),
  ]);
  return (
    <DashboardShell
      eyebrow="Administration"
      title={<>Pilotage de la <em>plateforme</em></>}
      nav={[
        { href: "/admin", label: "Vue d'ensemble" },
        { href: "/admin/annonces", label: "Annonces", badge: pending.count ?? 0 },
        { href: "/admin/signalements", label: "Signalements", badge: reports.count ?? 0 },
        { href: "/admin/utilisateurs", label: "Utilisateurs" },
      ]}
    >
      {children}
    </DashboardShell>
  );
}
