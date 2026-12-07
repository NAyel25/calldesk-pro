"use client";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, aria } from "@/components/forms/field";
import { deleteAccount, updateProfile } from "@/lib/actions/account";
import type { FormState } from "@/lib/actions/auth";
import type { Profile } from "@/lib/types";

export function ProfileForm({ profile, email }: { profile: Profile; email: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(updateProfile, { ok: false });
  const fe = state.fieldErrors ?? {};
  return (
    <form action={action} className="grid max-w-2xl gap-5 sm:grid-cols-2" noValidate>
      {state.error && <FormAlert tone="error" className="sm:col-span-2">{state.error}</FormAlert>}
      {state.ok && <FormAlert tone="success" className="sm:col-span-2">{state.message}</FormAlert>}
      <Field id="fullName" label="Nom complet" error={fe.fullName}>
        <input {...aria("fullName", fe.fullName)} defaultValue={profile.fullName} className="field" autoComplete="name" />
      </Field>
      <Field id="phone" label="Téléphone" error={fe.phone} optional>
        <input {...aria("phone", fe.phone)} defaultValue={profile.phone ?? ""} type="tel" className="field" autoComplete="tel" />
      </Field>
      <Field id="email-ro" label="E-mail" className="sm:col-span-2" hint="L'adresse e-mail sert d'identifiant de connexion.">
        <input id="email-ro" value={email} readOnly disabled className="field" />
      </Field>
      <Field id="bio" label="Présentation" error={fe.bio} className="sm:col-span-2" optional>
        <textarea {...aria("bio", fe.bio)} defaultValue={profile.bio ?? ""} rows={4} maxLength={600} className="field" />
      </Field>
      <div className="sm:col-span-2">
        <Button type="submit" loading={pending}>Enregistrer</Button>
      </div>
    </form>
  );
}

export function DeleteAccountForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(deleteAccount, { ok: false });
  const fe = state.fieldErrors ?? {};
  return (
    <form action={action} className="flex max-w-2xl flex-col gap-3 sm:flex-row sm:items-end">
      <Field id="confirm" label="Tapez SUPPRIMER pour confirmer" error={fe.confirm ?? state.error} className="flex-1">
        <input {...aria("confirm", fe.confirm)} className="field" autoComplete="off" />
      </Field>
      <Button type="submit" variant="danger" loading={pending} className="sm:mb-[1px] sm:h-12">Supprimer mon compte</Button>
    </form>
  );
}
