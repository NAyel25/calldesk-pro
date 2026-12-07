import { ListingCard } from "@/components/listings/listing-card";
import { EmptyState } from "@/components/dashboard/shell";
import { ButtonLink } from "@/components/ui/button";
import { getFavoriteIds } from "@/lib/data/session";
import { getListingsByIds } from "@/lib/data/listings";
import { Reveal } from "@/components/ui/reveal";

export default async function FavoritesPage() {
  const ids = await getFavoriteIds();
  const listings = await getListingsByIds(ids);
  if (!listings.length) {
    return (
      <EmptyState title="Aucun favori pour l'instant" action={<ButtonLink href="/recherche">Parcourir les annonces</ButtonLink>}>
        Touchez le cœur sur une annonce pour la retrouver ici.
      </EmptyState>
    );
  }
  return (
    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {listings.map((l, i) => (
        <Reveal key={l.id} delay={Math.min(i, 6) * 0.05}>
          <ListingCard listing={l} />
        </Reveal>
      ))}
    </div>
  );
}
