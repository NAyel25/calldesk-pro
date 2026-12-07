"use client";
import { AnimatePresence, motion } from "motion/react";
import { CircleCheck, Info, AlertTriangle, X } from "lucide-react";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { EASE_OUT } from "@/lib/motion";

type ToastTone = "success" | "error" | "info";
interface Toast {
  id: number;
  message: string;
  tone: ToastTone;
}

const ToastContext = createContext<(message: string, tone?: ToastTone) => void>(() => {});

export function useToast() {
  return useContext(ToastContext);
}

let counter = 0;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const push = useCallback(
    (message: string, tone: ToastTone = "success") => {
      const id = ++counter;
      setToasts((t) => [...t.slice(-2), { id, message, tone }]);
      window.setTimeout(() => dismiss(id), 4200);
    },
    [dismiss],
  );
  const value = useMemo(() => push, [push]);
  const icons = { success: CircleCheck, error: AlertTriangle, info: Info };

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-5 z-[100] flex flex-col items-center gap-2 px-4">
        <AnimatePresence initial={false}>
          {toasts.map((t) => {
            const Icon = icons[t.tone];
            return (
              <motion.div
                key={t.id}
                layout
                initial={{ opacity: 0, y: 24, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 12, scale: 0.96 }}
                transition={{ duration: 0.45, ease: EASE_OUT }}
                role={t.tone === "error" ? "alert" : "status"}
                className="pointer-events-auto flex max-w-md items-center gap-3 rounded-full bg-ink py-2.5 pl-4 pr-2.5 text-sm text-paper shadow-lift"
              >
                <Icon className={t.tone === "error" ? "size-4 text-[#f0a08f]" : "size-4 text-sand"} aria-hidden />
                <span>{t.message}</span>
                <button onClick={() => dismiss(t.id)} className="rounded-full p-1 text-paper/60 hover:bg-white/10 hover:text-paper" aria-label="Fermer la notification">
                  <X className="size-3.5" />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}
