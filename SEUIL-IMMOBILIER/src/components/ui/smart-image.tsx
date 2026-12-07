"use client";
import Image, { type ImageProps } from "next/image";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { LogoMark } from "./logo";

/**
 * Image optimisée (next/image) avec fondu à l'apparition et repli élégant
 * si la source est indisponible.
 */
export function SmartImage({ className, alt, onLoad, ...props }: ImageProps) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(!props.src);

  if (failed) {
    return (
      <div
        className={cn("flex h-full w-full items-center justify-center bg-gradient-to-br from-sand-light via-ivory to-sand/60 text-sand-dark", className)}
        role="img"
        aria-label={alt}
      >
        <LogoMark className="size-10 opacity-60" />
      </div>
    );
  }
  return (
    <Image
      {...props}
      alt={alt}
      className={cn("transition-[opacity,filter] duration-700 ease-out", loaded ? "opacity-100 blur-0" : "opacity-0 blur-sm", className)}
      onLoad={(e) => {
        setLoaded(true);
        onLoad?.(e);
      }}
      onError={() => setFailed(true)}
    />
  );
}
