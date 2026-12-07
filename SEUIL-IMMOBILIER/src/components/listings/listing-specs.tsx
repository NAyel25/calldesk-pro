import { BedDouble, Bath, Ruler, DoorOpen } from "lucide-react";
import { formatSurface, pluralize } from "@/lib/format";
import type { PropertyType } from "@/lib/types";
import { cn } from "@/lib/cn";

export function ListingSpecs({
  propertyType,
  surface,
  rooms,
  bedrooms,
  bathrooms,
  className,
}: {
  propertyType: PropertyType;
  surface: number;
  rooms: number;
  bedrooms: number;
  bathrooms: number;
  className?: string;
}) {
  const items =
    propertyType === "land"
      ? [{ icon: Ruler, label: `${formatSurface(surface)} de terrain` }]
      : [
          { icon: Ruler, label: formatSurface(surface) },
          ...(bedrooms > 0 ? [{ icon: BedDouble, label: pluralize(bedrooms, "chambre") }] : [{ icon: DoorOpen, label: pluralize(rooms, "pièce") }]),
          { icon: Bath, label: pluralize(bathrooms, "salle de bain", "salles de bain") },
        ];
  return (
    <ul className={cn("flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-stone", className)}>
      {items.map(({ icon: Icon, label }) => (
        <li key={label} className="inline-flex items-center gap-1.5">
          <Icon className="size-3.5" aria-hidden />
          {label}
        </li>
      ))}
    </ul>
  );
}
