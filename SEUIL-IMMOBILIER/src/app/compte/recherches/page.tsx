import { EmptyState } from "@/components/dashboard/shell";
import { SavedSearchRow } from "@/components/dashboard/saved-search-row";
import { ButtonLink } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/data/session";

export default async function SavedSearchesPage() {
  const session = await requireUser("/compte/recherches");
  const supabase = await createClient();
  const { data } = await supabase.from("saved_searches").select("id, name, query, created_at").eq("user_id", session.userId).order("created_at", { ascending: false });
  if (!data?.length) {
    return (
      <EmptyState title="Aucune recherche enregistrée" action={<ButtonLink href="/recherche">Lancer une recherche</ButtonLink>}>
        Depuis la page de résultats, cliquez sur « Enregistrer » pour retrouver vos critères en un clic.
      </EmptyState>
    );
  }
  return (
    <ul className="max-w-3xl divide-y divide-line border-y border-line">
      {data.map((s) => (
        <SavedSearchRow key={s.id} id={s.id} name={s.name} query={s.query} createdAt={s.created_at} />
      ))}
    </ul>
  );
}
