import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { SignUpForm } from "@/components/auth/forms";
import { getSession } from "@/lib/data/session";

export const metadata: Metadata = { title: "Créer un compte", robots: { index: false } };

const safe = (v?: string) => (v && v.startsWith("/") && !v.startsWith("//") ? v : "/compte");

export default async function SignUpPage({ searchParams }: { searchParams: Promise<{ suite?: string }> }) {
  const { suite } = await searchParams;
  if (await getSession()) redirect(safe(suite));
  return (
    <AuthShell title={<>Ouvrez <em>la porte</em></>} subtitle="Un compte gratuit pour enregistrer vos favoris, suivre vos recherches et publier vos annonces.">
      <SignUpForm next={safe(suite)} />
    </AuthShell>
  );
}
