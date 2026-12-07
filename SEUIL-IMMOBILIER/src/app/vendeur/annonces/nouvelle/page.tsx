import { ListingForm } from "@/components/dashboard/listing-form";
import { requireUser } from "@/lib/data/session";

export const metadata = { title: "Publier une annonce" };

export default async function NewListingPage() {
  const session = await requireUser("/vendeur/annonces/nouvelle");
  return <ListingForm userId={session.userId} />;
}
