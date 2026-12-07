import { notFound } from "next/navigation";
import { ListingForm } from "@/components/dashboard/listing-form";
import { requireUser } from "@/lib/data/session";
import { getListing } from "@/lib/data/listings";

export const metadata = { title: "Modifier l'annonce" };

export default async function EditListingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireUser(`/vendeur/annonces/${id}`);
  const listing = await getListing(id);
  if (!listing || listing.ownerId !== session.userId) notFound();
  return <ListingForm listing={listing} userId={session.userId} />;
}
