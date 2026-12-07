import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type Tone = "neutral" | "dark" | "sand" | "success" | "warning" | "danger" | "glass";

const tones: Record<Tone, string> = {
  neutral: "bg-ivory text-graphite",
  dark: "bg-ink text-paper",
  sand: "bg-sand-light text-ink",
  success: "bg-success/10 text-success",
  warning: "bg-warning/10 text-warning",
  danger: "bg-danger/10 text-danger",
  glass: "bg-white/85 text-ink backdrop-blur-md",
};

export function Badge({ children, tone = "neutral", className, title }: { children: ReactNode; tone?: Tone; className?: string; title?: string }) {
  return (
    <span title={title} className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium tracking-wide", tones[tone], className)}>
      {children}
    </span>
  );
}

export function DemoBadge({ className }: { className?: string }) {
  return (
    <Badge tone="glass" className={className} title="Annonce de démonstration : ce bien n'existe pas">
      Démo
    </Badge>
  );
}
