import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { ResetRequestForm } from "@/components/auth/forms";

export const metadata: Metadata = { title: "Mot de passe oublié", robots: { index: false } };

export default function ForgotPasswordPage() {
  return (
    <AuthShell title="Mot de passe oublié" subtitle="Indiquez votre e-mail : nous vous enverrons un lien pour choisir un nouveau mot de passe.">
      <ResetRequestForm />
    </AuthShell>
  );
}
