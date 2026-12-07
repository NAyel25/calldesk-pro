import type { Metadata } from "next";
import { DashboardShell } from "@/components/dashboard/shell";
import { requireUser } from "@/lib/data/session";

export const metadata: Metadata = { title: "Mon compte", robots: { index: false } };

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const session = await requireUser("/compte");
  const first = session.profile.fullName.split(" ")[0];
  return (
    <DashboardShell
      eyebrow="Mon espace"
      title={<>Bonjour{first ? <>, <em>{first}</em></> : ""}</>}
      nav={[
        { href: "/compte", label: "Profil" },
        { href: "/compte/favoris", label: "Favoris" },
        { href: "/compte/recherches", label: "Recherches" },
        { href: "/compte/messages", label: "Messages envoyés" },
        { href: "/compte/mot-de-passe", label: "Mot de passe" },
        { href: "/vendeur", label: "Mes annonces →" },
      ]}
    >
      {children}
    </DashboardShell>
  );
}
