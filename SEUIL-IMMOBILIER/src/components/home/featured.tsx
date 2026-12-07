"use client";
import { motion } from "motion/react";
import { ListingCard } from "@/components/listings/listing-card";
import type { ListingSummary } from "@/lib/types";
import { EASE_OUT } from "@/lib/motion";

export function FeaturedGrid({ listings }: { listings: ListingSummary[] }) {
  return (
    <motion.div
      className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3"
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, margin: "0px 0px -10% 0px" }}
      variants={{ hidden: {}, show: { transition: { staggerChildren: 0.1 } } }}
    >
      {listings.map((l) => (
        <motion.div key={l.id} variants={{ hidden: { opacity: 0, y: 40 }, show: { opacity: 1, y: 0, transition: { duration: 0.9, ease: EASE_OUT } } }}>
          <ListingCard listing={l} />
        </motion.div>
      ))}
    </motion.div>
  );
}
