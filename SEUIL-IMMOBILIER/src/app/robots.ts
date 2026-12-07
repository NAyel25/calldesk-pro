import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/env";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/compte", "/vendeur", "/admin", "/auth", "/connexion", "/inscription"] }],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
