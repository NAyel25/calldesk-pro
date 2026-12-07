"use client";
import { useEffect } from "react";
import { Button, ButtonLink } from "@/components/ui/button";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <section className="container-page flex min-h-[80svh] flex-col items-start justify-center pt-28">
      <p className="eyebrow">Une erreur est survenue</p>
      <h1 className="display mt-4 text-[clamp(2.6rem,7vw,6rem)]">Un léger contretemps.</h1>
      <p className="mt-5 max-w-md text-stone">Le service n&apos;a pas pu répondre. Réessayez dans un instant.{error.digest && <> Référence : {error.digest}</>}</p>
      <div className="mt-8 flex gap-3">
        <Button onClick={reset}>Réessayer</Button>
        <ButtonLink href="/" variant="ghost" className="border border-line">Accueil</ButtonLink>
      </div>
    </section>
  );
}
