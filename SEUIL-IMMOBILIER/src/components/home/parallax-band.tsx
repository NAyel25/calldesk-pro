import { Parallax } from "@/components/ui/parallax";
import { SmartImage } from "@/components/ui/smart-image";
import { ButtonLink } from "@/components/ui/button";
import { Reveal } from "@/components/ui/reveal";

export function ParallaxBand({ image }: { image: string }) {
  return (
    <section className="relative" aria-labelledby="band-title">
      <Parallax className="h-[78vh] min-h-[520px]" strength={90}>
        <SmartImage src={image} alt="" fill sizes="100vw" className="object-cover" />
        <div className="absolute inset-0 bg-ink/45" />
      </Parallax>
      <div className="absolute inset-0 flex items-center">
        <div className="container-page text-white">
          <Reveal>
            <p className="eyebrow !text-white/70">Vendre avec Seuil</p>
            <h2 id="band-title" className="display mt-5 max-w-3xl text-[clamp(2.6rem,6vw,5.4rem)]">
              Votre bien mérite d&apos;être <em className="text-sand-light">regardé</em> autrement.
            </h2>
            <p className="mt-6 max-w-md text-white/80">
              Des annonces mises en valeur par la photographie, une modération attentive et un tableau de bord pour suivre chaque demande.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <ButtonLink href="/vendeur/annonces/nouvelle" variant="light" size="lg">
                Publier une annonce
              </ButtonLink>
              <ButtonLink href="/vendre" variant="outline-light" size="lg">
                En savoir plus
              </ButtonLink>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
