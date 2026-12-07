"use client";
import Link from "next/link";
import { useTransition } from "react";
import { motion } from "motion/react";
import { ArrowUpRight, Trash2 } from "lucide-react";
import { deleteSearch } from "@/lib/actions/searches";
import { useToast } from "@/components/providers/toast";
import { formatDate } from "@/lib/format";

export function SavedSearchRow({ id, name, query, createdAt }: { id: string; name: string; query: string; createdAt: string }) {
  const [pending, start] = useTransition();
  const toast = useToast();
  return (
    <motion.li layout exit={{ opacity: 0, x: -20 }} className={`flex items-center justify-between gap-4 py-5 ${pending ? "opacity-50" : ""}`}>
      <div>
        <Link href={`/recherche?${query}`} className="group inline-flex items-center gap-2 text-[17px] font-medium">
          {name}
          <ArrowUpRight className="size-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden />
        </Link>
        <p className="mt-1 text-[13px] text-stone">Enregistrée le {formatDate(createdAt)}</p>
      </div>
      <button
        onClick={() =>
          start(async () => {
            const r = await deleteSearch(id);
            toast(r.ok ? "Recherche supprimée" : (r.error ?? "Erreur"), r.ok ? "success" : "error");
          })
        }
        className="rounded-full p-2.5 text-stone transition-colors hover:bg-danger/5 hover:text-danger"
        aria-label={`Supprimer la recherche ${name}`}
      >
        <Trash2 className="size-4" />
      </button>
    </motion.li>
  );
}
