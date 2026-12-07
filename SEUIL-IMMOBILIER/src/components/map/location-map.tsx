"use client";
import dynamic from "next/dynamic";
import type { ListingSummary } from "@/lib/types";

const ListingsMap = dynamic(() => import("./listings-map").then((m) => m.ListingsMap), {
  ssr: false,
  loading: () => <div className="skeleton h-full w-full" />,
});

export function LocationMap({ listing, className }: { listing: ListingSummary; className?: string }) {
  return <ListingsMap listings={[listing]} single fitKey={listing.id} className={className} />;
}
