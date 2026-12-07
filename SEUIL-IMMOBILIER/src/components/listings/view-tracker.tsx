"use client";
import { useEffect } from "react";
import { recordView } from "@/lib/actions/listing-public";

/** Compte une vue par navigateur et par annonce et par jour. */
export function ViewTracker({ listingId }: { listingId: string }) {
  useEffect(() => {
    const key = `seuil-view-${listingId}-${new Date().toISOString().slice(0, 10)}`;
    try {
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, "1");
    } catch {
      /* stockage indisponible : on compte quand même */
    }
    void recordView(listingId);
  }, [listingId]);
  return null;
}
