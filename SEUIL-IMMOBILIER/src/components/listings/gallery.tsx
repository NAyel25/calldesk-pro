"use client";
import { AnimatePresence, motion } from "motion/react";
import { ChevronLeft, ChevronRight, Expand, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { SmartImage } from "@/components/ui/smart-image";
import type { ListingPhoto } from "@/lib/types";
import { cn } from "@/lib/cn";
import { EASE_OUT } from "@/lib/motion";

export function Gallery({ photos, title }: { photos: ListingPhoto[]; title: string }) {
  const [index, setIndex] = useState<number | null>(null);
  const [direction, setDirection] = useState(1);
  const count = photos.length;

  const go = useCallback(
    (delta: number) => {
      setDirection(delta);
      setIndex((i) => (i === null ? i : (i + delta + count) % count));
    },
    [count],
  );

  useEffect(() => {
    if (index === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIndex(null);
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [index, go]);

  if (!count) {
    return <div className="aspect-[16/9] overflow-hidden rounded-[var(--radius-card)]"><SmartImage src="" alt={title} fill /></div>;
  }

  const tiles = photos.slice(0, 5);
  return (
    <>
      <div className={cn("grid gap-2 overflow-hidden rounded-[var(--radius-card)]", tiles.length >= 3 ? "md:grid-cols-4 md:grid-rows-2" : "md:grid-cols-2")}>
        {tiles.map((p, i) => (
          <motion.button
            key={p.id}
            type="button"
            onClick={() => {
              setDirection(1);
              setIndex(i);
            }}
            initial={{ opacity: 0, scale: 1.04 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 1, ease: EASE_OUT, delay: i * 0.08 }}
            className={cn(
              "group relative overflow-hidden bg-ivory",
              i === 0 ? "aspect-[4/3] md:col-span-2 md:row-span-2 md:aspect-auto md:min-h-[520px]" : "hidden aspect-[4/3] md:block",
              tiles.length < 3 && i > 0 && "md:aspect-auto",
              tiles.length === 4 && i === 3 && "md:col-span-2 md:aspect-auto",
            )}
            aria-label={`Agrandir la photo ${i + 1} sur ${count}`}
          >
            <span className="absolute inset-0 transition-transform duration-[1.4s] ease-[cubic-bezier(.16,1,.3,1)] group-hover:scale-105">
              <SmartImage src={p.url} alt={p.alt || title} fill priority={i === 0} sizes={i === 0 ? "(min-width: 768px) 50vw, 100vw" : "25vw"} className="object-cover" />
            </span>
            {i === tiles.length - 1 && count > 1 && (
              <span className="absolute bottom-4 right-4 inline-flex items-center gap-2 rounded-full bg-white/90 px-3.5 py-2 text-[13px] font-medium text-ink backdrop-blur">
                <Expand className="size-3.5" aria-hidden /> {count} photos
              </span>
            )}
          </motion.button>
        ))}
      </div>

      <AnimatePresence>
        {index !== null && (
          <motion.div
            className="fixed inset-0 z-[150] flex flex-col bg-ink/95 text-paper backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            role="dialog"
            aria-modal="true"
            aria-label={`Galerie : ${title}`}
          >
            <div className="flex items-center justify-between px-5 py-4 text-sm">
              <span className="tabular-nums text-paper/70">
                {index + 1} / {count}
              </span>
              <button onClick={() => setIndex(null)} className="rounded-full p-2.5 hover:bg-white/10" aria-label="Fermer la galerie" autoFocus>
                <X className="size-5" />
              </button>
            </div>
            <div className="relative flex-1 overflow-hidden">
              <AnimatePresence initial={false} custom={direction} mode="popLayout">
                <motion.div
                  key={index}
                  custom={direction}
                  initial={{ opacity: 0, x: direction * 80 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: direction * -80 }}
                  transition={{ duration: 0.5, ease: EASE_OUT }}
                  drag="x"
                  dragConstraints={{ left: 0, right: 0 }}
                  onDragEnd={(_, info) => {
                    if (info.offset.x < -80) go(1);
                    else if (info.offset.x > 80) go(-1);
                  }}
                  className="absolute inset-0 mx-auto max-w-6xl px-4 pb-6"
                >
                  <div className="relative h-full w-full">
                    <SmartImage src={photos[index].url} alt={photos[index].alt || title} fill sizes="100vw" className="object-contain" />
                  </div>
                </motion.div>
              </AnimatePresence>
              {count > 1 && (
                <>
                  <button onClick={() => go(-1)} className="absolute left-4 top-1/2 -translate-y-1/2 rounded-full bg-white/10 p-3 hover:bg-white/20" aria-label="Photo précédente">
                    <ChevronLeft className="size-5" />
                  </button>
                  <button onClick={() => go(1)} className="absolute right-4 top-1/2 -translate-y-1/2 rounded-full bg-white/10 p-3 hover:bg-white/20" aria-label="Photo suivante">
                    <ChevronRight className="size-5" />
                  </button>
                </>
              )}
            </div>
            <div className="flex justify-center gap-2 overflow-x-auto px-4 pb-5">
              {photos.map((p, i) => (
                <button
                  key={p.id}
                  onClick={() => {
                    setDirection(i > index ? 1 : -1);
                    setIndex(i);
                  }}
                  className={cn("relative h-14 w-20 shrink-0 overflow-hidden rounded-md transition-opacity", i === index ? "opacity-100 ring-2 ring-paper" : "opacity-50 hover:opacity-80")}
                  aria-label={`Photo ${i + 1}`}
                  aria-current={i === index}
                >
                  <SmartImage src={p.url} alt="" fill sizes="80px" className="object-cover" />
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
