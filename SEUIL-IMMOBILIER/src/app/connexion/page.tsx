import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { SignInForm } from "@/components/auth/forms";
import { getSession } from "@/lib/data/session";

export const metadata: Metadata = { title: "Connexion", robots: { index: false } };

const safe = (v?: string) => (v && v.startsWith("/") && !v.startsWith("//") ? v : "/compte");

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ suite?: string; erreur?: string }> }) {
  const { suite, erreur } = await searchParams;
  if (await getSession()) redirect(safe(suite));
  return (
    <AuthShell title={<>Bon retour <em>parmi nous</em></>} subtitle={erreur ? "Le lien utilisé est invalide ou a expiré. Connectez-vous ou demandez un nouveau lien." : "Connectez-vous pour retrouver vos favoris, vos recherches et vos annonces."}>
      <SignInForm next={safe(suite)} />
    </AuthShell>
  );
}
