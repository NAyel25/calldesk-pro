"use client";
import { useActionState, useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Flag, X } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, aria } from "@/components/forms/field";
import { reportListing, type PublicFormState } from "@/lib/actions/listing-public";
import { REPORT_REASON_LABEL } from "@/lib/format";
import { useSession } from "@/components/providers/session";
import { EASE_OUT } from "@/lib/motion";

export function ReportDialog({ listingId }: { listingId: string }) {
  const [open, setOpen] = useState(false);
  const { session } = useSession();
  const [state, action, pending] = useActionState<PublicFormState, FormData>(reportListing, { ok: false });
  const fe = state.fieldErrors ?? {};

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 text-[13px] text-stone transition-colors hover:text-danger">
        <Flag className="size-3.5" aria-hidden /> Signaler cette annonce
      </button>
      <AnimatePresence>
        {open && (
          <motion.div className="fixed inset-0 z-[150] flex items-end justify-center bg-ink/50 p-4 backdrop-blur-sm sm:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)}>
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="report-title"
              onClick={(e) => e.stopPropagation()}
              initial={{ opacity: 0, y: 40, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 30, scale: 0.98 }}
              transition={{ duration: 0.45, ease: EASE_OUT }}
              className="w-full max-w-md rounded-[var(--radius-card)] bg-paper p-6 shadow-lift"
            >
              <div className="flex items-start justify-between">
                <h2 id="report-title" className="display text-3xl">Signaler l&apos;annonce</h2>
                <button onClick={() => setOpen(false)} className="rounded-full p-2 hover:bg-ivory" aria-label="Fermer">
                  <X className="size-4" />
                </button>
              </div>
              {!session ? (
                <p className="mt-4 text-sm text-stone">
                  <Link href={`/connexion?suite=/biens/${listingId}`} className="font-medium text-ink underline">Connectez-vous</Link> pour signaler une annonce à notre équipe de modération.
                </p>
              ) : state.ok ? (
                <FormAlert tone="success" className="mt-4">{state.message}</FormAlert>
              ) : (
                <form action={action} className="mt-5 space-y-4">
                  <input type="hidden" name="listingId" value={listingId} />
                  {state.error && <FormAlert tone="error">{state.error}</FormAlert>}
                  <fieldset>
                    <legend className="label">Motif</legend>
                    <div className="space-y-1.5">
                      {Object.entries(REPORT_REASON_LABEL).map(([value, label]) => (
                        <label key={value} className="flex cursor-pointer items-center gap-3 rounded-[var(--radius-field)] border border-line bg-white px-3.5 py-2.5 text-sm has-[:checked]:border-ink">
                          <input type="radio" name="reason" value={value} className="accent-ink" required />
                          {label}
                        </label>
                      ))}
                    </div>
                    {fe.reason && <p className="mt-1.5 text-[13px] text-danger">{fe.reason}</p>}
                  </fieldset>
                  <Field id="details" label="Précisions" error={fe.details} optional>
                    <textarea {...aria("details", fe.details)} rows={3} maxLength={1000} className="field" />
                  </Field>
                  <Button type="submit" variant="danger" className="w-full" loading={pending}>Envoyer le signalement</Button>
                </form>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
