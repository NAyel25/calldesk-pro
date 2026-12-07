"use client";
import Link from "next/link";
import { motion } from "motion/react";
import { ArrowRight } from "lucide-react";
import { searchHref } from "@/lib/search";
import { EASE_OUT } from "@/lib/motion";

export function CityList({ cities }: { cities: { city: string; count: number }[] }) {
  return (
    <ul className="border-t border-line">
      {cities.map((c, i) => (
        <motion.li
          key={c.city}
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.8, ease: EASE_OUT, delay: i * 0.05 }}
          className="border-b border-line"
        >
          <Link href={searchHref({ city: c.city, transaction: "sale" })} className="group flex items-center justify-between gap-6 py-6 md:py-7">
            <span className="flex items-baseline gap-5">
              <span className="w-8 text-xs tabular-nums text-mist">{String(i + 1).padStart(2, "0")}</span>
              <span className="display text-[clamp(2rem,4.5vw,3.6rem)] transition-[transform,color] duration-700 ease-[cubic-bezier(.16,1,.3,1)] group-hover:translate-x-4 group-hover:italic">
                {c.city}
              </span>
            </span>
            <span className="flex items-center gap-4 text-sm text-stone">
              <span className="hidden sm:inline">
                {c.count} {c.count > 1 ? "annonces" : "annonce"}
              </span>
              <span className="flex size-11 items-center justify-center rounded-full border border-line transition-all duration-500 group-hover:border-ink group-hover:bg-ink group-hover:text-paper">
                <ArrowRight className="size-4" aria-hidden />
              </span>
            </span>
          </Link>
        </motion.li>
      ))}
    </ul>
  );
}
