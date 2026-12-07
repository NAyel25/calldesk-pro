import { InquiryList } from "@/components/dashboard/inquiry-list";
import { requireUser } from "@/lib/data/session";
import { getReceivedInquiries } from "@/lib/data/seller";

export const metadata = { title: "Demandes de contact" };

export default async function InquiriesPage() {
  const session = await requireUser("/vendeur/demandes");
  const inquiries = await getReceivedInquiries(session.userId);
  return <InquiryList inquiries={inquiries} />;
}
