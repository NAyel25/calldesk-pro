import type { Metadata } from "next";
import { DashboardShell } from "@/components/dashboard/shell";
import { requireUser } from "@/lib/data/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Espace vendeur", robots: { index: false } };

export default async function SellerLayout({ children }: { children: React.ReactNode }) {
  const session = await requireUser("/vendeur");
  const supabase = await createClient();
  const { count } = await supabase.from("inquiries").select("id", { count: "exact", head: true }).eq("owner_id", session.userId).eq("status", "new");
  return (
    <DashboardShell
      eyebrow="Espace vendeur"
      title={<>Vos <em>annonces</em></>}
      nav={[
        { href: "/vendeur", label: "Tableau de bord" },
        { href: "/vendeur/annonces/nouvelle", label: "Publier une annonce" },
        { href: "/vendeur/demandes", label: "Demandes de contact", badge: count ?? 0 },
      ]}
    >
      {session.profile.isSuspended ? (
        <p className="rounded-[var(--radius-card)] bg-danger/10 p-6 text-danger">Votre compte est suspendu : vous ne pouvez plus publier ni modifier d&apos;annonces. Contactez l&apos;équipe Seuil.</p>
      ) : (
        children
      )}
    </DashboardShell>
  );
}
