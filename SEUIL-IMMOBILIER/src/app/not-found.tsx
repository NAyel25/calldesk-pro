import { ButtonLink } from "@/components/ui/button";

export default function NotFound() {
  return (
    <section className="container-page flex min-h-[80svh] flex-col items-start justify-center pt-28">
      <p className="eyebrow">Erreur 404</p>
      <h1 className="display mt-4 text-[clamp(3rem,9vw,8rem)]">
        Cette porte <em>ne s&apos;ouvre pas</em>.
      </h1>
      <p className="mt-5 max-w-md text-stone">La page demandée n&apos;existe pas, ou l&apos;annonce a été retirée par son auteur.</p>
      <div className="mt-8 flex gap-3">
        <ButtonLink href="/">Accueil</ButtonLink>
        <ButtonLink href="/recherche" variant="ghost" className="border border-line">Voir les annonces</ButtonLink>
      </div>
    </section>
  );
}
