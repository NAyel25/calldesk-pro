import { Download } from "lucide-react";
import { ProfileForm, DeleteAccountForm } from "@/components/dashboard/profile-forms";
import { requireUser } from "@/lib/data/session";
import { formatDate } from "@/lib/format";

export default async function AccountPage() {
  const session = await requireUser("/compte");
  return (
    <div className="space-y-16">
      <section>
        <h2 className="text-lg font-medium">Informations personnelles</h2>
        <p className="mt-1 text-sm text-stone">Membre depuis le {formatDate(session.profile.createdAt)}.</p>
        <div className="mt-6">
          <ProfileForm profile={session.profile} email={session.email} />
        </div>
      </section>
      <section className="border-t border-line pt-10">
        <h2 className="text-lg font-medium">Vos données personnelles</h2>
        <p className="mt-1 max-w-2xl text-sm text-stone">
          Conformément au RGPD, vous pouvez télécharger l&apos;ensemble de vos données (droit d&apos;accès et à la portabilité) ou supprimer définitivement votre compte (droit à l&apos;effacement). La suppression efface aussi vos annonces, favoris, recherches et photos.
        </p>
        <a href="/compte/export" className="mt-5 inline-flex items-center gap-2 rounded-full border border-line px-4 py-2.5 text-sm transition-colors hover:border-ink">
          <Download className="size-4" aria-hidden /> Télécharger mes données (JSON)
        </a>
        <div className="mt-8">
          <DeleteAccountForm />
        </div>
      </section>
    </div>
  );
}
