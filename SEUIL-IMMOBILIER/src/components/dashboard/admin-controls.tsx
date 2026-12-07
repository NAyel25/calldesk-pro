"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { Check, Trash2, X, Ban, ShieldCheck, ShieldOff, RotateCcw } from "lucide-react";
import { adminDeleteListing, moderateListing, resolveReport, setUserRole, setUserSuspended } from "@/lib/actions/admin";
import { useToast } from "@/components/providers/toast";
import { Button } from "@/components/ui/button";
import type { ActionResult, UserRole } from "@/lib/types";

function useRunner() {
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  const run = (fn: () => Promise<ActionResult>, success: string, after?: () => void) =>
    start(async () => {
      const r = await fn();
      toast(r.ok ? success : (r.error ?? "Erreur"), r.ok ? "success" : "error");
      if (r.ok) {
        after?.();
        router.refresh();
      }
    });
  return { pending, run };
}

export function ModerationControls({ id, status }: { id: string; status: string }) {
  const { pending, run } = useRunner();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap justify-end gap-1.5">
        {status !== "published" && (
          <Button size="sm" disabled={pending} onClick={() => run(() => moderateListing(id, "approve"), "Annonce publiée")}>
            <Check className="size-3.5" aria-hidden /> Valider
          </Button>
        )}
        {status !== "rejected" && (
          <Button size="sm" variant="ghost" className="border border-line" disabled={pending} onClick={() => setRejecting((r) => !r)} aria-expanded={rejecting}>
            <X className="size-3.5" aria-hidden /> Refuser
          </Button>
        )}
        <Button
          size="sm"
          variant="ghost"
          className="text-danger hover:bg-danger/5"
          disabled={pending}
          onClick={() => confirm("Supprimer définitivement cette annonce (fraude, contenu illicite…) ?") && run(() => adminDeleteListing(id), "Annonce supprimée")}
        >
          <Trash2 className="size-3.5" aria-hidden /> Supprimer
        </Button>
      </div>
      <AnimatePresence>
        {rejecting && (
          <motion.form
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="flex gap-2 overflow-hidden"
            onSubmit={(e) => {
              e.preventDefault();
              run(() => moderateListing(id, "reject", reason), "Annonce refusée", () => setRejecting(false));
            }}
          >
            <label htmlFor={`reason-${id}`} className="sr-only">Motif du refus</label>
            <input id={`reason-${id}`} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Motif communiqué au vendeur" className="field h-9 text-sm" maxLength={500} />
            <Button size="sm" type="submit" variant="danger" loading={pending}>Confirmer</Button>
          </motion.form>
        )}
      </AnimatePresence>
    </div>
  );
}

export function UserControls({ id, role, suspended, isSelf }: { id: string; role: UserRole; suspended: boolean; isSelf: boolean }) {
  const { pending, run } = useRunner();
  if (isSelf) return <span className="text-[12px] text-mist">Vous</span>;
  return (
    <div className={`flex justify-end gap-1.5 ${pending ? "opacity-50" : ""}`}>
      <Button
        size="sm"
        variant="ghost"
        className="border border-line"
        disabled={pending}
        onClick={() => confirm(role === "admin" ? "Retirer les droits d'administration ?" : "Accorder les droits d'administration ?") && run(() => setUserRole(id, role === "admin" ? "user" : "admin"), "Rôle mis à jour")}
      >
        {role === "admin" ? <ShieldOff className="size-3.5" aria-hidden /> : <ShieldCheck className="size-3.5" aria-hidden />}
        {role === "admin" ? "Retirer admin" : "Rendre admin"}
      </Button>
      <Button
        size="sm"
        variant={suspended ? "secondary" : "ghost"}
        className={suspended ? "" : "text-danger hover:bg-danger/5"}
        disabled={pending}
        onClick={() =>
          (suspended || confirm("Suspendre ce compte ? Ses annonces en ligne seront retirées.")) &&
          run(() => setUserSuspended(id, !suspended), suspended ? "Compte réactivé" : "Compte suspendu")
        }
      >
        {suspended ? <RotateCcw className="size-3.5" aria-hidden /> : <Ban className="size-3.5" aria-hidden />}
        {suspended ? "Réactiver" : "Suspendre"}
      </Button>
    </div>
  );
}

export function ReportControls({ id }: { id: string }) {
  const { pending, run } = useRunner();
  return (
    <div className="flex flex-wrap justify-end gap-1.5">
      <Button size="sm" variant="danger" disabled={pending} onClick={() => confirm("Supprimer l'annonce signalée ?") && run(() => resolveReport(id, "resolved", true), "Annonce supprimée, signalement traité")}>
        <Trash2 className="size-3.5" aria-hidden /> Supprimer l&apos;annonce
      </Button>
      <Button size="sm" disabled={pending} onClick={() => run(() => resolveReport(id, "resolved"), "Signalement traité")}>
        <Check className="size-3.5" aria-hidden /> Traité
      </Button>
      <Button size="sm" variant="ghost" className="border border-line" disabled={pending} onClick={() => run(() => resolveReport(id, "dismissed"), "Signalement classé")}>
        Classer
      </Button>
    </div>
  );
}
