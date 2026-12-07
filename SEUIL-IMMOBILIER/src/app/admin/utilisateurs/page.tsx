import { requireAdmin } from "@/lib/data/session";
import { createClient } from "@/lib/supabase/server";
import { UserControls } from "@/components/dashboard/admin-controls";
import { Badge } from "@/components/ui/badge";
import { formatDate } from "@/lib/format";
import type { UserRole } from "@/lib/types";

interface Row {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  is_suspended: boolean;
  created_at: string;
  listings_count: number;
}

export default async function AdminUsers({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const session = await requireAdmin();
  const { q = "" } = await searchParams;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_list_users");
  if (error) throw new Error(error.message);
  const term = q.trim().toLowerCase();
  const users = ((data ?? []) as Row[]).filter((u) => !term || u.email.toLowerCase().includes(term) || u.full_name.toLowerCase().includes(term));

  return (
    <div>
      <form className="flex justify-end" action="/admin/utilisateurs">
        <label htmlFor="user-q" className="sr-only">Rechercher un utilisateur</label>
        <input id="user-q" name="q" defaultValue={q} placeholder="Nom ou e-mail" className="field h-10 w-64" />
      </form>
      <div className="mt-6 overflow-x-auto rounded-[var(--radius-card)] border border-line bg-white">
        <table className="w-full min-w-[820px] text-sm">
          <thead className="border-b border-line text-left text-[12px] text-stone">
            <tr>
              <th className="px-5 py-3 font-normal">Utilisateur</th>
              <th className="px-3 py-3 font-normal">Rôle</th>
              <th className="px-3 py-3 font-normal">Inscription</th>
              <th className="px-3 py-3 text-right font-normal">Annonces</th>
              <th className="px-5 py-3 text-right font-normal"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {users.map((u) => (
              <tr key={u.id} className={u.is_suspended ? "bg-danger/[0.03]" : ""}>
                <td className="px-5 py-3">
                  <p className="font-medium">{u.full_name || "—"}</p>
                  <p className="text-[12px] text-stone">{u.email}</p>
                </td>
                <td className="px-3 py-3">
                  <div className="flex gap-1">
                    <Badge tone={u.role === "admin" ? "dark" : "neutral"}>{u.role === "admin" ? "Admin" : "Utilisateur"}</Badge>
                    {u.is_suspended && <Badge tone="danger">Suspendu</Badge>}
                  </div>
                </td>
                <td className="px-3 py-3 text-stone">{formatDate(u.created_at)}</td>
                <td className="px-3 py-3 text-right tabular-nums">{u.listings_count}</td>
                <td className="px-5 py-3"><UserControls id={u.id} role={u.role} suspended={u.is_suspended} isSelf={u.id === session.userId} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
