"use client";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState, useTransition } from "react";
import { Mail, Phone, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { deleteInquiry, updateInquiryStatus } from "@/lib/actions/seller";
import { useToast } from "@/components/providers/toast";
import { INQUIRY_STATUS_LABEL, formatDateTime } from "@/lib/format";
import type { Inquiry, InquiryStatus } from "@/lib/types";
import { cn } from "@/lib/cn";
import { EmptyState } from "./shell";

const FILTERS: { value: InquiryStatus | "all"; label: string }[] = [
  { value: "all", label: "Toutes" },
  { value: "new", label: "Nouvelles" },
  { value: "read", label: "Lues" },
  { value: "replied", label: "Répondues" },
  { value: "archived", label: "Archivées" },
];

export function InquiryList({ inquiries }: { inquiries: Inquiry[] }) {
  const [filter, setFilter] = useState<InquiryStatus | "all">("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [, start] = useTransition();
  const router = useRouter();
  const toast = useToast();
  const shown = useMemo(() => inquiries.filter((i) => filter === "all" || i.status === filter), [inquiries, filter]);

  const setStatus = (id: string, status: InquiryStatus, silent = false) =>
    start(async () => {
      const r = await updateInquiryStatus(id, status);
      if (!silent || !r.ok) toast(r.ok ? `Marquée « ${INQUIRY_STATUS_LABEL[status].toLowerCase()} »` : (r.error ?? "Erreur"), r.ok ? "success" : "error");
      router.refresh();
    });

  return (
    <div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrer les demandes">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            aria-pressed={filter === f.value}
            onClick={() => setFilter(f.value)}
            className={cn("rounded-full border px-3.5 py-1.5 text-[13px] transition-colors", filter === f.value ? "border-ink bg-ink text-paper" : "border-line bg-white hover:border-mist")}
          >
            {f.label} <span className="opacity-60">{f.value === "all" ? inquiries.length : inquiries.filter((i) => i.status === f.value).length}</span>
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <div className="mt-6"><EmptyState title="Aucune demande">Les messages envoyés depuis vos annonces apparaîtront ici.</EmptyState></div>
      ) : (
        <ul className="mt-6 space-y-3">
          <AnimatePresence initial={false}>
            {shown.map((q) => {
              const open = openId === q.id;
              return (
                <motion.li key={q.id} layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: -20 }} className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-white">
                  <button
                    className="flex w-full items-center gap-4 px-5 py-4 text-left"
                    aria-expanded={open}
                    onClick={() => {
                      setOpenId(open ? null : q.id);
                      if (!open && q.status === "new") setStatus(q.id, "read", true);
                    }}
                  >
                    <span className={cn("size-2 shrink-0 rounded-full", q.status === "new" ? "bg-sand-dark" : "bg-transparent")} aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className={cn("block truncate", q.status === "new" && "font-medium")}>{q.name} — {q.listingTitle}</span>
                      <span className="block truncate text-[13px] text-stone">{q.message}</span>
                    </span>
                    <span className="hidden text-[12px] text-mist sm:block">{formatDateTime(q.createdAt)}</span>
                    <span className="rounded-full bg-ivory px-2.5 py-1 text-[11px]">{INQUIRY_STATUS_LABEL[q.status]}</span>
                  </button>
                  <AnimatePresence initial={false}>
                    {open && (
                      <motion.div initial={{ height: 0 }} animate={{ height: "auto" }} exit={{ height: 0 }} transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }} className="overflow-hidden">
                        <div className="border-t border-line px-5 py-5">
                          <p className="whitespace-pre-line text-[15px] leading-relaxed">{q.message}</p>
                          <div className="mt-4 flex flex-wrap gap-4 text-sm text-stone">
                            <span className="inline-flex items-center gap-1.5"><Mail className="size-3.5" aria-hidden /> {q.email}</span>
                            {q.phone && <span className="inline-flex items-center gap-1.5"><Phone className="size-3.5" aria-hidden /> {q.phone}</span>}
                            <Link href={`/biens/${q.listingId}`} className="underline">Voir l&apos;annonce</Link>
                          </div>
                          <div className="mt-5 flex flex-wrap gap-2">
                            <a
                              href={`mailto:${q.email}?subject=${encodeURIComponent(`Votre demande : ${q.listingTitle}`)}`}
                              onClick={() => setStatus(q.id, "replied", true)}
                              className="inline-flex h-9 items-center gap-2 rounded-full bg-ink px-4 text-[13px] text-paper"
                            >
                              <Mail className="size-3.5" aria-hidden /> Répondre par e-mail
                            </a>
                            {q.phone && (
                              <a href={`tel:${q.phone.replace(/[^\d+]/g, "")}`} className="inline-flex h-9 items-center gap-2 rounded-full border border-line px-4 text-[13px]">
                                <Phone className="size-3.5" aria-hidden /> Appeler
                              </a>
                            )}
                            {q.status !== "replied" && <button onClick={() => setStatus(q.id, "replied")} className="h-9 rounded-full border border-line px-4 text-[13px]">Marquer répondue</button>}
                            {q.status !== "archived" && <button onClick={() => setStatus(q.id, "archived")} className="h-9 rounded-full border border-line px-4 text-[13px]">Archiver</button>}
                            <button
                              onClick={() =>
                                confirm("Supprimer définitivement cette demande ?") &&
                                start(async () => {
                                  const r = await deleteInquiry(q.id);
                                  toast(r.ok ? "Demande supprimée" : (r.error ?? "Erreur"), r.ok ? "success" : "error");
                                  router.refresh();
                                })
                              }
                              className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[13px] text-danger hover:bg-danger/5"
                            >
                              <Trash2 className="size-3.5" aria-hidden /> Supprimer
                            </button>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      )}
    </div>
  );
}
