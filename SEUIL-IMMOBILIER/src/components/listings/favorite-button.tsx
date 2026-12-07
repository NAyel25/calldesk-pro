"use client";
import { AnimatePresence, motion } from "motion/react";
import { Heart } from "lucide-react";
import { useSession } from "@/components/providers/session";
import { cn } from "@/lib/cn";

export function FavoriteButton({ listingId, className, variant = "glass" }: { listingId: string; className?: string; variant?: "glass" | "plain" }) {
  const { isFavorite, toggle } = useSession();
  const active = isFavorite(listingId);
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.85 }}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggle(listingId);
      }}
      aria-pressed={active}
      aria-label={active ? "Retirer des favoris" : "Ajouter aux favoris"}
      className={cn(
        "inline-flex size-10 items-center justify-center rounded-full transition-colors",
        variant === "glass" ? "bg-white/85 text-ink backdrop-blur-md hover:bg-white" : "border border-line bg-white hover:border-ink",
        className?.includes("absolute") ? "" : "relative",
        className,
      )}
    >
      <motion.span animate={active ? { scale: [1, 1.35, 1] } : { scale: 1 }} transition={{ duration: 0.45 }} className="flex">
        <Heart className={cn("size-[18px] transition-colors", active ? "fill-danger text-danger" : "")} aria-hidden />
      </motion.span>
      <AnimatePresence>
        {active && (
          <motion.span
            key="burst"
            initial={{ scale: 0.4, opacity: 0.6 }}
            animate={{ scale: 1.8, opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.6 }}
            className="pointer-events-none absolute inset-0 rounded-full border border-danger"
          />
        )}
      </AnimatePresence>
    </motion.button>
  );
}
