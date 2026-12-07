"use client";
import { Share2 } from "lucide-react";
import { useToast } from "@/components/providers/toast";

export function ShareButton({ title }: { title: string }) {
  const toast = useToast();
  return (
    <button
      type="button"
      onClick={async () => {
        const url = window.location.href;
        try {
          if (navigator.share) await navigator.share({ title, url });
          else {
            await navigator.clipboard.writeText(url);
            toast("Lien copié dans le presse-papiers");
          }
        } catch {
          /* partage annulé */
        }
      }}
      className="inline-flex size-10 items-center justify-center rounded-full border border-line bg-white transition-colors hover:border-ink"
      aria-label="Partager l'annonce"
    >
      <Share2 className="size-[18px]" aria-hidden />
    </button>
  );
}
