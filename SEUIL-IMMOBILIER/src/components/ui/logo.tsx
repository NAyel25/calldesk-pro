import Link from "next/link";
import { cn } from "@/lib/cn";

/** Emblème : une arche (le « seuil ») et sa marche. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden className={cn("size-7", className)}>
      <path d="M8 27V14a8 8 0 0 1 16 0v13" stroke="currentColor" strokeWidth="1.6" />
      <path d="M12.5 27v-11a3.5 3.5 0 0 1 7 0v11" stroke="currentColor" strokeWidth="1.6" opacity=".55" />
      <path d="M4 27.2h24" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ className, onClick }: { className?: string; onClick?: () => void }) {
  return (
    <Link href="/" onClick={onClick} className={cn("group inline-flex items-center gap-2.5", className)} aria-label="Seuil — accueil">
      <LogoMark className="transition-transform duration-500 ease-[cubic-bezier(.16,1,.3,1)] group-hover:-translate-y-0.5" />
      <span className="font-display text-[28px] leading-none tracking-[-0.02em]">Seuil</span>
    </Link>
  );
}
