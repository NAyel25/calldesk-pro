import type { Metadata, Viewport } from "next";
import "./globals.css";
import { fontDisplay, fontSans } from "@/lib/fonts";
import { Header } from "@/components/layout/header";
import { Footer } from "@/components/layout/footer";
import { IntroCurtain } from "@/components/layout/intro";
import { ToastProvider } from "@/components/providers/toast";
import { SessionProvider } from "@/components/providers/session";
import { getFavoriteIds, getSession } from "@/lib/data/session";
import { SITE_URL, isSupabaseConfigured } from "@/lib/env";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Seuil — Trouvez l'endroit où votre histoire commence",
    template: "%s · Seuil",
  },
  description:
    "Achetez, louez ou vendez un bien immobilier en France : appartements, maisons et terrains, recherche sur carte, alertes et espace vendeur.",
  applicationName: "Seuil",
  openGraph: {
    type: "website",
    locale: "fr_FR",
    siteName: "Seuil",
  },
  twitter: { card: "summary_large_image" },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#faf8f4",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [session, favoriteIds] = await Promise.all([getSession(), getFavoriteIds()]);
  const clientSession = session
    ? { userId: session.userId, email: session.email, fullName: session.profile.fullName, role: session.profile.role }
    : null;

  return (
    <html lang="fr" className={`${fontSans.variable} ${fontDisplay.variable}`} suppressHydrationWarning>
      <head>
        <script
          // Évite de rejouer l'animation d'ouverture dans la même session
          dangerouslySetInnerHTML={{
            __html: "try{if(sessionStorage.getItem('seuil-intro'))document.documentElement.classList.add('intro-seen')}catch(e){}",
          }}
        />
        <noscript>
          <style>{".intro-curtain{display:none}"}</style>
        </noscript>
      </head>
      <body className="min-h-dvh">
        <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[300] focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-paper">
          Aller au contenu
        </a>
        <ToastProvider>
          <SessionProvider session={clientSession} favoriteIds={favoriteIds} backendReady={isSupabaseConfigured()}>
            <IntroCurtain />
            <Header />
            <main id="contenu">{children}</main>
            <Footer />
          </SessionProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
