"use client";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { LogoMark } from "@/components/ui/logo";

/**
 * Animation d'ouverture : rideau noir + emblème, jouée une seule fois par session.
 * Rendu côté serveur visible puis retiré : pas de flash de contenu.
 */
export function IntroCurtain() {
  const reduce = useReducedMotion();
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    if (reduce || sessionStorage.getItem("seuil-intro") === "1") {
      setVisible(false);
      return;
    }
    sessionStorage.setItem("seuil-intro", "1");
    const t = window.setTimeout(() => setVisible(false), 1350);
    return () => window.clearTimeout(t);
  }, [reduce]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="intro"
          aria-hidden
          className="intro-curtain fixed inset-0 z-[200] flex items-center justify-center bg-ink text-paper"
          exit={{ clipPath: "inset(0 0 100% 0)" }}
          transition={{ duration: 0.9, ease: [0.76, 0, 0.24, 1] }}
        >
          <motion.div
            className="flex items-center gap-3"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -24 }}
            transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
          >
            <LogoMark className="size-10 text-sand" />
            <span className="font-display text-5xl tracking-[-0.02em]">Seuil</span>
          </motion.div>
          <motion.div
            className="absolute bottom-[18%] left-1/2 h-px w-40 origin-left -translate-x-1/2 bg-paper/30"
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 1.1, ease: [0.65, 0, 0.35, 1] }}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
