"use client";
import Link from "next/link";
import { useTransition } from "react";
import { Archive, Eye, Pencil, RotateCcw, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { deleteListing, setListingArchived } from "@/lib/actions/seller";
import { useToast } from "@/components/providers/toast";
import type { ListingStatus } from "@/lib/types";

export function ListingRowActions({ id, status }: { id: string; status: ListingStatus }) {
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, success: string) =>
    start(async () => {
      const r = await fn();
      toast(r.ok ? success : (r.error ?? "Erreur"), r.ok ? "success" : "error");
      if (r.ok) router.refresh();
    });
  const btn = "inline-flex size-9 items-center justify-center rounded-full text-stone transition-colors hover:bg-ivory hover:text-ink disabled:opacity-40";
  return (
    <div className={`flex items-center justify-end gap-0.5 ${pending ? "opacity-50" : ""}`}>
      <Link href={`/biens/${id}`} className={btn} aria-label="Voir l'annonce" title="Voir">
        <Eye className="size-4" />
      </Link>
      <Link href={`/vendeur/annonces/${id}`} className={btn} aria-label="Modifier l'annonce" title="Modifier">
        <Pencil className="size-4" />
      </Link>
      {status === "archived" ? (
        <button className={btn} disabled={pending} onClick={() => run(() => setListingArchived(id, false), "Annonce renvoyée en validation")} aria-label="Réactiver" title="Réactiver">
          <RotateCcw className="size-4" />
        </button>
      ) : (
        <button className={btn} disabled={pending} onClick={() => run(() => setListingArchived(id, true), "Annonce archivée (hors ligne)")} aria-label="Archiver" title="Archiver (retirer de la vente)">
          <Archive className="size-4" />
        </button>
      )}
      <button
        className={`${btn} hover:!bg-danger/5 hover:!text-danger`}
        disabled={pending}
        onClick={() => confirm("Supprimer définitivement cette annonce et ses photos ?") && run(() => deleteListing(id), "Annonce supprimée")}
        aria-label="Supprimer"
        title="Supprimer"
      >
        <Trash2 className="size-4" />
      </button>
    </div>
  );
}
