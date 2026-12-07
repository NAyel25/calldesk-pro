import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Reveal, ImageReveal } from "@/components/ui/reveal";
import { SmartImage } from "@/components/ui/smart-image";
import { EDITORIAL_IMAGES } from "@/lib/demo/listings";

export const metadata: Metadata = {
  title: "Vendre ou louer votre bien",
  description: "Publiez votre annonce immobilière sur Seuil : photos, carte, demandes de contact et statistiques, avec une modération attentive.",
};

const steps = [
  { n: "01", title: "Décrivez votre bien", text: "Type, surface, pièces, prestations : un formulaire clair, validé au fil de la saisie." },
  { n: "02", title: "Ajoutez vos photographies", text: "Jusqu'à 20 photos, optimisées automatiquement. Choisissez la couverture, réorganisez par glisser-déposer." },
  { n: "03", title: "Placez-le sur la carte", text: "Recherche d'adresse via la Base Adresse Nationale, ajustement précis du repère." },
  { n: "04", title: "Validation puis publication", text: "Notre équipe vérifie l'annonce. Vous suivez ensuite vues, favoris et demandes depuis votre tableau de bord." },
];

export default function SellPage() {
  return (
    <>
      <section className="container-page grid items-end gap-12 pt-36 lg:grid-cols-2">
        <Reveal>
          <p className="eyebrow">Vendre · Louer</p>
          <h1 className="display mt-5 text-[clamp(3rem,7vw,6.4rem)]">
            Confiez-nous la <em>première impression</em>.
          </h1>
          <p className="mt-6 max-w-lg text-[17px] leading-relaxed text-stone">
            Publier sur Seuil est gratuit. Votre annonce est mise en valeur, géolocalisée et visible des acheteurs et locataires qui cherchent exactement ce que vous proposez.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <ButtonLink href="/vendeur/annonces/nouvelle" size="lg">
              Publier une annonce <ArrowRight className="size-4" aria-hidden />
            </ButtonLink>
            <ButtonLink href="/vendeur" size="lg" variant="ghost" className="border border-line">
              Mon espace vendeur
            </ButtonLink>
          </div>
        </Reveal>
        <ImageReveal className="relative aspect-[4/5] overflow-hidden rounded-[var(--radius-card)] lg:aspect-[5/6]">
          <SmartImage src={EDITORIAL_IMAGES.sell} alt="Maison contemporaine éclairée au crépuscule" fill priority sizes="(min-width: 1024px) 50vw, 100vw" className="object-cover" />
        </ImageReveal>
      </section>

      <section className="container-page pt-32" aria-labelledby="steps">
        <h2 id="steps" className="display text-[clamp(2.4rem,5vw,4.2rem)]">En quatre temps</h2>
        <ol className="mt-12 grid gap-px overflow-hidden rounded-[var(--radius-card)] border border-line bg-line md:grid-cols-2 lg:grid-cols-4">
          {steps.map((s, i) => (
            <Reveal as="li" key={s.n} delay={i * 0.08} className="bg-paper p-8">
              <span className="text-xs tabular-nums text-mist">{s.n}</span>
              <h3 className="display mt-8 text-3xl">{s.title}</h3>
              <p className="mt-3 text-sm leading-relaxed text-stone">{s.text}</p>
            </Reveal>
          ))}
        </ol>
      </section>
    </>
  );
}
