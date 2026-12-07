import type { ReactNode } from "react";
import { Reveal } from "@/components/ui/reveal";

export function SectionHeading({ eyebrow, title, children, action }: { eyebrow: string; title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
      <Reveal className="max-w-2xl">
        <p className="eyebrow">{eyebrow}</p>
        <h2 className="display mt-4 text-[clamp(2.4rem,5vw,4.2rem)]">{title}</h2>
        {children && <p className="mt-4 max-w-lg text-[15px] leading-relaxed text-stone">{children}</p>}
      </Reveal>
      {action && <Reveal delay={0.15}>{action}</Reveal>}
    </div>
  );
}
