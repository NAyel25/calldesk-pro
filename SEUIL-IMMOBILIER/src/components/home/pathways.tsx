"use client";
import Link from "next/link";
import { motion } from "motion/react";
import { ArrowUpRight } from "lucide-react";
import { SmartImage } from "@/components/ui/smart-image";
import { EASE_OUT } from "@/lib/motion";

export function Pathways({ images }: { images: { buy: string; rent: string; sell: string } }) {
  const items = [
    { href: "/recherche?transaction=sale", title: "Acheter", text: "Résidence principale, investissement ou terrain à bâtir : filtrez, comparez, visitez.", image: images.buy, n: "01" },
    { href: "/recherche?transaction=rent", title: "Louer", text: "Des locations vides ou meublées, avec loyer, surface et charges clairement affichés.", image: images.rent, n: "02" },
    { href: "/vendre", title: "Vendre", text: "Publiez votre annonce, recevez des demandes qualifiées et suivez vos statistiques.", image: images.sell, n: "03" },
  ];
  return (
    <div className="grid gap-5 md:grid-cols-3">
      {items.map((item, i) => (
        <motion.div
          key={item.title}
          initial={{ opacity: 0, y: 50 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "0px 0px -10% 0px" }}
          transition={{ duration: 1, ease: EASE_OUT, delay: i * 0.12 }}
        >
          <Link href={item.href} className="group relative block aspect-[3/4] overflow-hidden rounded-[var(--radius-card)] bg-ink text-white md:aspect-[4/5]">
            <div className="absolute inset-0 transition-transform duration-[1.6s] ease-[cubic-bezier(.16,1,.3,1)] group-hover:scale-[1.07]">
              <SmartImage src={item.image} alt="" fill sizes="(min-width: 768px) 33vw, 100vw" className="object-cover opacity-90" />
            </div>
            <div className="absolute inset-0 bg-gradient-to-t from-ink/85 via-ink/20 to-transparent transition-opacity duration-700 group-hover:from-ink/90" />
            <div className="absolute inset-x-0 top-0 flex justify-between p-6 text-xs text-white/70">
              <span>{item.n}</span>
              <span className="flex size-10 items-center justify-center rounded-full border border-white/30 transition-all duration-500 group-hover:rotate-45 group-hover:bg-white group-hover:text-ink">
                <ArrowUpRight className="size-4" aria-hidden />
              </span>
            </div>
            <div className="absolute inset-x-0 bottom-0 p-6">
              <h3 className="display text-5xl">{item.title}</h3>
              <p className="mt-3 max-w-xs text-sm leading-relaxed text-white/75 transition-all duration-700 md:translate-y-3 md:opacity-0 md:group-hover:translate-y-0 md:group-hover:opacity-100">
                {item.text}
              </p>
            </div>
          </Link>
        </motion.div>
      ))}
    </div>
  );
}
