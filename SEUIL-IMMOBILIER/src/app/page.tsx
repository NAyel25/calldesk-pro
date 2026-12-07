import { Hero } from "@/components/home/hero";
import { SectionHeading } from "@/components/home/section-heading";
import { FeaturedGrid } from "@/components/home/featured";
import { Pathways } from "@/components/home/pathways";
import { CityList } from "@/components/home/cities";
import { ParallaxBand } from "@/components/home/parallax-band";
import { ButtonLink } from "@/components/ui/button";
import { Reveal } from "@/components/ui/reveal";
import { ArrowRight, ShieldCheck, Map, MessagesSquare } from "lucide-react";
import { getCityHighlights, getLatestListings } from "@/lib/data/listings";
import { EDITORIAL_IMAGES } from "@/lib/demo/listings";

export default async function HomePage() {
  const [latest, cities] = await Promise.all([getLatestListings(6), getCityHighlights(8)]);
  const total = cities.reduce((s, c) => s + c.count, 0);

  return (
    <>
      <Hero image={EDITORIAL_IMAGES.hero} cities={cities.map((c) => c.city)} total={total} />

      <section className="container-page pt-28 md:pt-36" aria-labelledby="latest">
        <SectionHeading
          eyebrow="Nouveautés"
          title={
            <span id="latest">
              Les dernières <em>adresses</em>
            </span>
          }
          action={
            <ButtonLink href="/recherche" variant="ghost" className="border border-line">
              Toutes les annonces <ArrowRight className="size-4" aria-hidden />
            </ButtonLink>
          }
        >
          Une sélection fraîchement publiée, validée par notre équipe de modération avant sa mise en ligne.
        </SectionHeading>
        <div className="mt-14">
          {latest.length ? (
            <FeaturedGrid listings={latest} />
          ) : (
            <p className="rounded-[var(--radius-card)] border border-dashed border-line p-10 text-center text-stone">
              Aucune annonce publiée pour le moment. Lancez <code className="rounded bg-ivory px-1.5">npm run seed</code> pour charger les données de démonstration.
            </p>
          )}
        </div>
      </section>

      <section className="container-page pt-28 md:pt-40" aria-labelledby="paths">
        <SectionHeading eyebrow="Votre projet" title={<span id="paths">Trois façons d&apos;avancer</span>} />
        <div className="mt-14">
          <Pathways images={EDITORIAL_IMAGES} />
        </div>
      </section>

      <section className="container-page grid gap-16 pt-28 md:pt-40 lg:grid-cols-[1fr_1.6fr]" aria-labelledby="cities">
        <div className="lg:sticky lg:top-32 lg:self-start">
          <SectionHeading eyebrow="Explorer" title={<span id="cities">Par ville</span>}>
            Des quartiers que l&apos;on aime, des biens que l&apos;on a vérifiés. Choisissez une ville pour voir ses annonces sur la carte.
          </SectionHeading>
        </div>
        <CityList cities={cities} />
      </section>

      <section className="container-page pt-28 md:pt-40" aria-label="Nos engagements">
        <div className="grid gap-10 border-t border-line pt-14 md:grid-cols-3">
          {[
            { icon: ShieldCheck, title: "Annonces modérées", text: "Chaque annonce est relue avant publication. Les signalements sont traités par notre équipe." },
            { icon: Map, title: "Carte interactive", text: "Explorez les biens par quartier, zoomez, et relancez la recherche dans la zone visible." },
            { icon: MessagesSquare, title: "Contact direct", text: "Écrivez au vendeur depuis l'annonce. Vos coordonnées ne sont transmises qu'à lui." },
          ].map(({ icon: Icon, title, text }, i) => (
            <Reveal key={title} delay={i * 0.1}>
              <Icon className="size-6 text-sand-dark" strokeWidth={1.5} aria-hidden />
              <h3 className="mt-5 text-lg font-medium">{title}</h3>
              <p className="mt-2 max-w-xs text-sm leading-relaxed text-stone">{text}</p>
            </Reveal>
          ))}
        </div>
      </section>

      <div className="pt-28 md:pt-40">
        <ParallaxBand image={EDITORIAL_IMAGES.band} />
      </div>
    </>
  );
}
