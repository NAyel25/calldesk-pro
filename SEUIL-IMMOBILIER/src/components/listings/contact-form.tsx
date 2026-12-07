"use client";
import { useActionState, useRef } from "react";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, aria } from "@/components/forms/field";
import { sendInquiry, type PublicFormState } from "@/lib/actions/listing-public";
import { useSession } from "@/components/providers/session";

export function ContactForm({ listingId, listingTitle, isOwner }: { listingId: string; listingTitle: string; isOwner: boolean }) {
  const { session } = useSession();
  const [state, action, pending] = useActionState<PublicFormState, FormData>(sendInquiry, { ok: false });
  const formRef = useRef<HTMLFormElement>(null);
  const fe = state.fieldErrors ?? {};

  if (isOwner) {
    return <p className="rounded-[var(--radius-field)] bg-ivory p-4 text-sm text-stone">C&apos;est votre annonce : les demandes reçues apparaissent dans votre espace vendeur.</p>;
  }
  if (state.ok) {
    return <FormAlert tone="success">{state.message}</FormAlert>;
  }

  return (
    <form ref={formRef} action={action} className="space-y-4" noValidate>
      <input type="hidden" name="listingId" value={listingId} />
      {/* Champ piège anti-robots, invisible pour les humains */}
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Site web <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      {state.error && <FormAlert tone="error">{state.error}</FormAlert>}
      <Field id="name" label="Nom" error={fe.name}>
        <input {...aria("name", fe.name)} className="field" autoComplete="name" defaultValue={session?.fullName ?? ""} required />
      </Field>
      <Field id="email" label="E-mail" error={fe.email}>
        <input {...aria("email", fe.email)} type="email" className="field" autoComplete="email" defaultValue={session?.email ?? ""} required />
      </Field>
      <Field id="phone" label="Téléphone" error={fe.phone} optional>
        <input {...aria("phone", fe.phone)} type="tel" className="field" autoComplete="tel" />
      </Field>
      <Field id="message" label="Message" error={fe.message}>
        <textarea
          {...aria("message", fe.message)}
          rows={5}
          className="field resize-y"
          defaultValue={`Bonjour, je suis intéressé(e) par votre bien « ${listingTitle} ». Pourrions-nous organiser une visite ?`}
          required
        />
      </Field>
      <label className="flex items-start gap-2.5 text-[12px] leading-relaxed text-stone">
        <input type="checkbox" name="consent" className="mt-0.5 size-4 accent-ink" aria-invalid={fe.consent ? true : undefined} />
        <span>
          J&apos;accepte que mes coordonnées soient transmises au vendeur afin qu&apos;il me recontacte. Voir notre{" "}
          <a href="/confidentialite" className="underline">politique de confidentialité</a>.
          {fe.consent && <span className="mt-1 block text-danger">{fe.consent}</span>}
        </span>
      </label>
      <Button type="submit" className="w-full" size="lg" loading={pending}>
        {!pending && <Send className="size-4" aria-hidden />}
        Envoyer ma demande
      </Button>
    </form>
  );
}
