import type { ReactNode } from "react";
import { SmartImage } from "@/components/ui/smart-image";
import { Reveal } from "@/components/ui/reveal";
import { EDITORIAL_IMAGES } from "@/lib/demo/listings";

export function AuthShell({ title, subtitle, children }: { title: ReactNode; subtitle: string; children: ReactNode }) {
  return (
    <div className="grid min-h-[100svh] lg:grid-cols-2">
      <div className="flex items-center px-5 pb-16 pt-32 sm:px-10 lg:px-20">
        <div className="mx-auto w-full max-w-md">
          <Reveal>
            <h1 className="display text-[clamp(2.6rem,5vw,4rem)]">{title}</h1>
            <p className="mt-3 text-stone">{subtitle}</p>
          </Reveal>
          <Reveal delay={0.1} className="mt-10">
            {children}
          </Reveal>
        </div>
      </div>
      <div className="relative hidden overflow-hidden bg-ink lg:block">
        <SmartImage src={EDITORIAL_IMAGES.auth} alt="" fill sizes="50vw" className="object-cover opacity-90" priority />
        <div className="absolute inset-0 bg-gradient-to-t from-ink/70 to-transparent" />
        <p className="display absolute bottom-12 left-12 right-12 text-4xl text-white">
          « Une maison n&apos;est pas un lieu, <em>c&apos;est un seuil.</em> »
        </p>
      </div>
    </div>
  );
}
