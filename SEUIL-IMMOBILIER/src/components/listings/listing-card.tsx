"use client";
import Link from "next/link";
import { motion } from "motion/react";
import { ArrowUpRight, MapPin } from "lucide-react";
import { SmartImage } from "@/components/ui/smart-image";
import { Badge, DemoBadge } from "@/components/ui/badge";
import { FavoriteButton } from "./favorite-button";
import { ListingSpecs } from "./listing-specs";
import { PROPERTY_TYPE_LABEL, TRANSACTION_VERB, formatPrice } from "@/lib/format";
import type { ListingSummary } from "@/lib/types";
import { cn } from "@/lib/cn";

export function ListingCard({
  listing,
  priority,
  active,
  onHover,
  compact,
  sizes = "(min-width: 1280px) 30vw, (min-width: 768px) 45vw, 100vw",
}: {
  listing: ListingSummary;
  priority?: boolean;
  active?: boolean;
  onHover?: (id: string | null) => void;
  compact?: boolean;
  sizes?: string;
}) {
  const href = `/biens/${listing.id}`;
  return (
    <motion.article
      onMouseEnter={() => onHover?.(listing.id)}
      onMouseLeave={() => onHover?.(null)}
      whileHover={{ y: -6 }}
      transition={{ type: "spring", stiffness: 300, damping: 26 }}
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-[var(--radius-card)] bg-white shadow-soft ring-1 transition-[box-shadow,ring-color] duration-500 hover:shadow-lift",
        active ? "ring-ink/40" : "ring-ink/[0.04]",
      )}
    >
      <Link href={href} className="relative block aspect-[4/3] overflow-hidden bg-ivory" tabIndex={-1} aria-hidden>
        <div className="h-full w-full transition-transform duration-[1.4s] ease-[cubic-bezier(.16,1,.3,1)] group-hover:scale-[1.06]">
          <SmartImage
            src={listing.cover?.url ?? ""}
            alt={listing.cover?.alt || listing.title}
            fill
            sizes={sizes}
            priority={priority}
            className="object-cover"
          />
        </div>
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink/35 via-transparent to-transparent opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
      </Link>

      <div className="pointer-events-none absolute left-3 top-3 z-10 flex gap-1.5">
        <Badge tone="glass">{TRANSACTION_VERB[listing.transaction]}</Badge>
        <Badge tone="glass">{PROPERTY_TYPE_LABEL[listing.propertyType]}</Badge>
        {listing.isDemo && <DemoBadge />}
      </div>
      <FavoriteButton listingId={listing.id} className="absolute right-3 top-3 z-20" />

      <div className={cn("flex flex-1 flex-col", compact ? "p-4" : "p-5")}>
        <p className="font-display text-[28px] leading-none tracking-[-0.01em]">{formatPrice(listing.price, listing.transaction)}</p>
        <h3 className="mt-2.5 line-clamp-1 text-[15px] font-medium text-ink">
          <Link href={href} className="after:absolute after:inset-0 after:z-0 focus-visible:outline-none">
            {listing.title}
          </Link>
        </h3>
        <p className="mt-1 flex items-center gap-1.5 text-[13px] text-stone">
          <MapPin className="size-3.5 shrink-0" aria-hidden />
          <span className="truncate">
            {listing.address}, {listing.postalCode} {listing.city}
          </span>
        </p>
        <ListingSpecs className="mt-3.5" {...listing} />
        {!compact && <p className="mt-3.5 line-clamp-2 text-[13px] leading-relaxed text-stone">{listing.description}</p>}
        <div className="mt-auto flex items-center justify-between pt-4">
          <Link
            href={href}
            aria-label={`Voir le bien : ${listing.title}`}
            className="relative z-10 inline-flex items-center gap-1.5 rounded-full text-[13px] font-medium text-ink"
          >
            Voir le bien
            <ArrowUpRight className="size-4 transition-transform duration-500 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden />
          </Link>
          {listing.photoCount > 1 && <span className="text-[12px] text-mist">{listing.photoCount} photos</span>}
        </div>
      </div>
    </motion.article>
  );
}

export function ListingCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-[var(--radius-card)] bg-white shadow-soft">
      <div className="skeleton aspect-[4/3]" />
      <div className="space-y-3 p-5">
        <div className="skeleton h-7 w-1/2 rounded" />
        <div className="skeleton h-4 w-4/5 rounded" />
        <div className="skeleton h-3 w-2/3 rounded" />
        <div className="skeleton h-3 w-full rounded" />
      </div>
    </div>
  );
}
