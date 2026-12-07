"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface NavItem {
  href: string;
  label: string;
  badge?: number;
}

export function DashboardShell({ eyebrow, title, nav, children }: { eyebrow: string; title: ReactNode; nav: NavItem[]; children: ReactNode }) {
  const pathname = usePathname();
  const isActive = (href: string) => (href === nav[0].href ? pathname === href : pathname === href || pathname.startsWith(`${href}/`));
  return (
    <div className="container-page pt-32">
      <p className="eyebrow">{eyebrow}</p>
      <h1 className="display mt-3 text-[clamp(2.6rem,5vw,4.4rem)]">{title}</h1>
      <nav aria-label={eyebrow} className="mt-8 flex gap-1 overflow-x-auto border-b border-line">
        {nav.map((item) => {
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn("relative flex shrink-0 items-center gap-2 px-4 py-3.5 text-sm transition-colors", active ? "text-ink" : "text-stone hover:text-ink")}
            >
              {item.label}
              {!!item.badge && <span className="rounded-full bg-ink px-1.5 py-0.5 text-[10px] leading-none text-paper">{item.badge}</span>}
              {active && <motion.span layoutId={`dash-${eyebrow}`} className="absolute inset-x-2 -bottom-px h-0.5 bg-ink" transition={{ type: "spring", stiffness: 400, damping: 34 }} />}
            </Link>
          );
        })}
      </nav>
      <div className="pt-10">{children}</div>
    </div>
  );
}

export function StatCard({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="rounded-[var(--radius-card)] border border-line bg-white p-5">
      <p className="text-[12px] text-stone">{label}</p>
      <p className="mt-2 font-display text-4xl leading-none">{value}</p>
      {hint && <p className="mt-2 text-[12px] text-mist">{hint}</p>}
    </div>
  );
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-[var(--radius-card)] border border-dashed border-line px-6 py-16 text-center">
      <p className="display text-3xl">{title}</p>
      {children && <p className="mx-auto mt-3 max-w-md text-sm text-stone">{children}</p>}
      {action && <div className="mt-6 flex justify-center">{action}</div>}
    </div>
  );
}
