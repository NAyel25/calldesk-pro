"use client";
import { AnimatePresence, motion } from "motion/react";
import type { ReactNode } from "react";
import { AlertTriangle, CircleCheck } from "lucide-react";
import { cn } from "@/lib/cn";

/** Libellé + champ + message d'erreur animé, reliés pour les lecteurs d'écran. */
export function Field({
  id,
  label,
  error,
  hint,
  children,
  className,
  optional,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  children: ReactNode;
  className?: string;
  optional?: boolean;
}) {
  return (
    <div className={className}>
      <label htmlFor={id} className="label">
        {label}
        {optional && <span className="ml-1 font-normal text-mist">(facultatif)</span>}
      </label>
      {children}
      <AnimatePresence initial={false}>
        {error ? (
          <motion.p
            key="e"
            id={`${id}-error`}
            role="alert"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="mt-1.5 text-[13px] text-danger"
          >
            {error}
          </motion.p>
        ) : hint ? (
          <p className="mt-1.5 text-[12px] text-mist">{hint}</p>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

export function FormAlert({ tone, children, className }: { tone: "error" | "success"; children: ReactNode; className?: string }) {
  const Icon = tone === "error" ? AlertTriangle : CircleCheck;
  return (
    <motion.div
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-2.5 rounded-[var(--radius-field)] px-4 py-3 text-sm",
        tone === "error" ? "bg-danger/8 text-danger" : "bg-success/10 text-success",
        className,
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>{children}</span>
    </motion.div>
  );
}

/** Attributs ARIA d'un champ selon son erreur. */
export function aria(id: string, error?: string) {
  return { id, name: id, "aria-invalid": error ? true : undefined, "aria-describedby": error ? `${id}-error` : undefined } as const;
}
