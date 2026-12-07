"use client";
import { motion } from "motion/react";
import { useState } from "react";

/** Histogramme des vues sur 30 jours (une seule série, valeurs au survol, alternative textuelle). */
export function ViewsChart({ data }: { data: { day: string; views: number }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.views));
  const total = data.reduce((s, d) => s + d.views, 0);
  const fmt = (d: string) => new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" }).format(new Date(d));
  const shown = hover !== null ? data[hover] : null;

  return (
    <figure className="rounded-[var(--radius-card)] border border-line bg-white p-6">
      <div className="flex items-baseline justify-between">
        <figcaption className="text-sm font-medium">Vues des 30 derniers jours</figcaption>
        <p className="text-sm text-stone" aria-live="polite">
          {shown ? (
            <>
              <span className="font-medium text-ink">{shown.views}</span> vue{shown.views > 1 ? "s" : ""} le {fmt(shown.day)}
            </>
          ) : (
            <>
              <span className="font-medium text-ink">{total}</span> au total
            </>
          )}
        </p>
      </div>
      <div className="mt-6 flex h-40 items-end gap-[3px]" role="img" aria-label={`${total} vues sur 30 jours, maximum ${max} en une journée`} onMouseLeave={() => setHover(null)}>
        {data.map((d, i) => (
          <div key={d.day} className="flex h-full flex-1 items-end" onMouseEnter={() => setHover(i)}>
            <motion.div
              className={`w-full rounded-t-[3px] ${hover === i ? "bg-ink" : d.views ? "bg-sand-dark" : "bg-line"}`}
              initial={{ height: 0 }}
              whileInView={{ height: `${Math.max(d.views ? (d.views / max) * 100 : 2, 2)}%` }}
              viewport={{ once: true }}
              transition={{ duration: 0.8, delay: i * 0.015, ease: [0.16, 1, 0.3, 1] }}
            />
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-[11px] text-mist">
        <span>{fmt(data[0].day)}</span>
        <span>{fmt(data[data.length - 1].day)}</span>
      </div>
    </figure>
  );
}
