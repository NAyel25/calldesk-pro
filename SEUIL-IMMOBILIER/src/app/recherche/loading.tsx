import { ListingCardSkeleton } from "@/components/listings/listing-card";

export default function Loading() {
  return (
    <div className="pt-20" aria-busy="true" aria-label="Chargement des résultats">
      <div className="border-b border-line">
        <div className="container-page flex gap-2.5 py-4">
          {[120, 280, 300, 160, 110].map((w, i) => (
            <div key={i} className="skeleton h-11 rounded-full" style={{ width: w }} />
          ))}
        </div>
      </div>
      <div className="container-page grid gap-8 pt-8 lg:grid-cols-[1.15fr_1fr]">
        <div>
          <div className="skeleton h-12 w-64 rounded" />
          <div className="mt-8 grid gap-6 sm:grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <ListingCardSkeleton key={i} />
            ))}
          </div>
        </div>
        <div className="skeleton hidden h-[70vh] rounded-[var(--radius-card)] lg:block" />
      </div>
    </div>
  );
}
