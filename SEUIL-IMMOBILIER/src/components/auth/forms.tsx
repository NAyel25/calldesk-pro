"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, aria } from "@/components/forms/field";
import { requestPasswordReset, signIn, signUp, updatePassword, type FormState } from "@/lib/actions/auth";

function PasswordInput({ id, error, autoComplete }: { id: string; error?: string; autoComplete: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input {...aria(id, error)} type={show ? "text" : "password"} className="field pr-12" autoComplete={autoComplete} required />
      <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-2 text-stone hover:text-ink" aria-label={show ? "Masquer le mot de passe" : "Afficher le mot de passe"}>
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

export function SignInForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(signIn, { ok: false });
  const fe = state.fieldErrors ?? {};
  return (
    <form action={action} className="space-y-5" noValidate>
      <input type="hidden" name="suite" value={next} />
      {state.error && <FormAlert tone="error">{state.error}</FormAlert>}
      <Field id="email" label="E-mail" error={fe.email}>
        <input {...aria("email", fe.email)} type="email" className="field" autoComplete="email" defaultValue={state.values?.email} required autoFocus />
      </Field>
      <Field id="password" label="Mot de passe" error={fe.password}>
        <PasswordInput id="password" error={fe.password} autoComplete="current-password" />
      </Field>
      <div className="flex justify-end">
        <Link href="/mot-de-passe-oublie" className="link-underline text-sm text-stone hover:text-ink">Mot de passe oublié ?</Link>
      </div>
      <Button type="submit" size="lg" className="w-full" loading={pending}>Se connecter</Button>
      <p className="text-center text-sm text-stone">
        Pas encore de compte ?{" "}
        <Link href={`/inscription?suite=${encodeURIComponent(next)}`} className="font-medium text-ink underline underline-offset-4">Créer un compte</Link>
      </p>
    </form>
  );
}

export function SignUpForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(signUp, { ok: false });
  const fe = state.fieldErrors ?? {};
  if (state.ok && state.message) return <FormAlert tone="success">{state.message}</FormAlert>;
  return (
    <form action={action} className="space-y-5" noValidate>
      <input type="hidden" name="suite" value={next} />
      {state.error && <FormAlert tone="error">{state.error}</FormAlert>}
      <Field id="fullName" label="Nom complet" error={fe.fullName}>
        <input {...aria("fullName", fe.fullName)} className="field" autoComplete="name" defaultValue={state.values?.fullName} required autoFocus />
      </Field>
      <Field id="email" label="E-mail" error={fe.email}>
        <input {...aria("email", fe.email)} type="email" className="field" autoComplete="email" defaultValue={state.values?.email} required />
      </Field>
      <Field id="password" label="Mot de passe" error={fe.password} hint="8 caractères minimum, avec au moins une lettre et un chiffre.">
        <PasswordInput id="password" error={fe.password} autoComplete="new-password" />
      </Field>
      <label className="flex items-start gap-2.5 text-[13px] leading-relaxed text-stone">
        <input type="checkbox" name="consent" className="mt-0.5 size-4 accent-ink" />
        <span>
          J&apos;accepte la <Link href="/confidentialite" className="underline">politique de confidentialité</Link> et le traitement de mes données pour la gestion de mon compte.
          {fe.consent && <span className="mt-1 block text-danger" role="alert">{fe.consent}</span>}
        </span>
      </label>
      <Button type="submit" size="lg" className="w-full" loading={pending}>Créer mon compte</Button>
      <p className="text-center text-sm text-stone">
        Déjà inscrit ? <Link href={`/connexion?suite=${encodeURIComponent(next)}`} className="font-medium text-ink underline underline-offset-4">Se connecter</Link>
      </p>
    </form>
  );
}

export function ResetRequestForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(requestPasswordReset, { ok: false });
  const fe = state.fieldErrors ?? {};
  if (state.ok) return <FormAlert tone="success">{state.message}</FormAlert>;
  return (
    <form action={action} className="space-y-5" noValidate>
      {state.error && <FormAlert tone="error">{state.error}</FormAlert>}
      <Field id="email" label="E-mail" error={fe.email}>
        <input {...aria("email", fe.email)} type="email" className="field" autoComplete="email" required autoFocus />
      </Field>
      <Button type="submit" size="lg" className="w-full" loading={pending}>Recevoir un lien</Button>
      <p className="text-center text-sm"><Link href="/connexion" className="text-stone underline underline-offset-4 hover:text-ink">Retour à la connexion</Link></p>
    </form>
  );
}

export function UpdatePasswordForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(updatePassword, { ok: false });
  const fe = state.fieldErrors ?? {};
  return (
    <form action={action} className="space-y-5" noValidate>
      {state.error && <FormAlert tone="error">{state.error}</FormAlert>}
      {state.ok && <FormAlert tone="success">{state.message}</FormAlert>}
      <Field id="password" label="Nouveau mot de passe" error={fe.password} hint="8 caractères minimum, avec au moins une lettre et un chiffre.">
        <PasswordInput id="password" error={fe.password} autoComplete="new-password" />
      </Field>
      <Field id="confirm" label="Confirmation" error={fe.confirm}>
        <PasswordInput id="confirm" error={fe.confirm} autoComplete="new-password" />
      </Field>
      <Button type="submit" loading={pending}>Mettre à jour le mot de passe</Button>
    </form>
  );
}
