"use client";
import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { useEffect, useState } from "react";
import { SmartImage } from "@/components/ui/smart-image";
import { HeroSearch } from "@/components/search/hero-search";
import { EASE_OUT } from "@/lib/motion";

const TITLE = [
  { w: "Trouvez" },
  { w: "l'endroit" },
  { w: "où" },
  { w: "votre" },
  { w: "histoire", italic: true },
  { w: "commence." },
];

export function Hero({ image, cities, total }: { image: string; cities: string[]; total: number }) {
  const reduce = useReducedMotion();
  const { scrollY } = useScroll();
  const y = useTransform(scrollY, [0, 900], [0, reduce ? 0 : 220]);
  const scale = useTransform(scrollY, [0, 900], [1.08, reduce ? 1.08 : 1.2]);
  const contentY = useTransform(scrollY, [0, 600], [0, reduce ? 0 : -80]);
  const contentOpacity = useTransform(scrollY, [0, 500], [1, 0.2]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // Laisse le rideau d'ouverture se retirer avant d'animer le titre
    const introPlaying = !document.documentElement.classList.contains("intro-seen") && performance.now() < 2500;
    const t = window.setTimeout(() => setReady(true), introPlaying && !reduce ? 1150 : 50);
    return () => window.clearTimeout(t);
  }, [reduce]);

  return (
    <section className="relative flex min-h-[100svh] items-end overflow-hidden bg-ink text-white" aria-labelledby="hero-title">
      <motion.div style={{ y, scale }} className="absolute inset-0 will-change-transform">
        <motion.div
          className="h-full w-full"
          initial={{ opacity: 0, scale: 1.12 }}
          animate={ready ? { opacity: 1, scale: 1 } : {}}
          transition={{ duration: 2.2, ease: EASE_OUT }}
        >
          <SmartImage src={image} alt="Maison contemporaine baignée de lumière au crépuscule" fill priority sizes="100vw" className="object-cover" />
        </motion.div>
      </motion.div>
      <div className="absolute inset-0 bg-gradient-to-b from-ink/55 via-ink/15 to-ink/75" aria-hidden />

      <motion.div style={{ y: contentY, opacity: contentOpacity }} className="container-page relative z-10 pb-16 pt-36 md:pb-24">
        <motion.p
          className="eyebrow !text-white/75"
          initial={{ opacity: 0, y: 12 }}
          animate={ready ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.8, ease: EASE_OUT }}
        >
          Immobilier · Achat · Location · Vente
        </motion.p>

        <h1 id="hero-title" className="display mt-5 max-w-5xl text-[clamp(3rem,8.4vw,7.6rem)]">
          {TITLE.map((t, i) => (
            <span key={i} className="mr-[0.22em] inline-block overflow-hidden pb-[0.08em] align-bottom">
              <motion.span
                className={t.italic ? "inline-block italic text-sand-light" : "inline-block"}
                initial={{ y: "110%", rotate: 4 }}
                animate={ready ? { y: "0%", rotate: 0 } : {}}
                transition={{ duration: 1.1, ease: EASE_OUT, delay: 0.1 + i * 0.075 }}
              >
                {t.w}
              </motion.span>
            </span>
          ))}
        </h1>

        <motion.p
          className="mt-6 max-w-xl text-[17px] leading-relaxed text-white/80"
          initial={{ opacity: 0, y: 16 }}
          animate={ready ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.9, ease: EASE_OUT, delay: 0.65 }}
        >
          Appartements, maisons et terrains, sélectionnés et vérifiés. Une recherche précise, une carte vivante, des échanges directs avec les vendeurs.
        </motion.p>

        <motion.div
          className="mt-10"
          initial={{ opacity: 0, y: 30 }}
          animate={ready ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 1, ease: EASE_OUT, delay: 0.8 }}
        >
          <HeroSearch cities={cities} />
        </motion.div>

        <motion.div
          className="mt-12 flex items-center justify-between text-xs text-white/60"
          initial={{ opacity: 0 }}
          animate={ready ? { opacity: 1 } : {}}
          transition={{ duration: 1, delay: 1.2 }}
        >
          <span>{total > 0 ? `${new Intl.NumberFormat("fr-FR").format(total)} biens disponibles` : "Nouvelles annonces chaque semaine"}</span>
          <span className="hidden items-center gap-3 sm:flex">
            Défiler
            <span className="relative h-10 w-px overflow-hidden bg-white/25">
              <motion.span
                className="absolute inset-x-0 top-0 h-1/2 bg-white"
                animate={{ y: ["-100%", "200%"] }}
                transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
              />
            </span>
          </span>
        </motion.div>
      </motion.div>
    </section>
  );
}
