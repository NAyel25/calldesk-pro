"use client";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useMemo, useState, useTransition, type ReactNode } from "react";
import { toggleFavorite } from "@/lib/actions/favorites";
import type { UserRole } from "@/lib/types";
import { useToast } from "./toast";

export interface ClientSession {
  userId: string;
  email: string;
  fullName: string;
  role: UserRole;
}

interface SessionContextValue {
  session: ClientSession | null;
  backendReady: boolean;
  isFavorite: (id: string) => boolean;
  toggle: (id: string) => void;
  favoritesCount: number;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession doit être utilisé dans <SessionProvider>.");
  return ctx;
}

export function SessionProvider({
  session,
  favoriteIds,
  backendReady,
  children,
}: {
  session: ClientSession | null;
  favoriteIds: string[];
  backendReady: boolean;
  children: ReactNode;
}) {
  const [favorites, setFavorites] = useState(() => new Set(favoriteIds));
  const [syncedKey, setSyncedKey] = useState(favoriteIds.join(","));
  const [, startTransition] = useTransition();
  const router = useRouter();
  const pathname = usePathname();
  const toast = useToast();

  // Resynchronise si le serveur renvoie une nouvelle liste (connexion, déconnexion…)
  const key = favoriteIds.join(",");
  if (key !== syncedKey) {
    setSyncedKey(key);
    setFavorites(new Set(favoriteIds));
  }

  const toggle = useCallback(
    (id: string) => {
      if (!backendReady) {
        toast("Les favoris nécessitent la base de données (mode démonstration).", "info");
        return;
      }
      if (!session) {
        router.push(`/connexion?suite=${encodeURIComponent(pathname)}`);
        return;
      }
      const next = !favorites.has(id);
      setFavorites((prev) => {
        const s = new Set(prev);
        if (next) s.add(id);
        else s.delete(id);
        return s;
      });
      startTransition(async () => {
        const res = await toggleFavorite(id, next);
        if (!res.ok) {
          setFavorites((prev) => {
            const s = new Set(prev);
            if (next) s.delete(id);
            else s.add(id);
            return s;
          });
          toast(res.error === "auth" ? "Votre session a expiré, reconnectez-vous." : (res.error ?? "Erreur."), "error");
        } else {
          toast(next ? "Ajouté à vos favoris" : "Retiré de vos favoris");
        }
      });
    },
    [backendReady, session, favorites, router, pathname, toast],
  );

  const value = useMemo<SessionContextValue>(
    () => ({ session, backendReady, isFavorite: (id) => favorites.has(id), toggle, favoritesCount: favorites.size }),
    [session, backendReady, favorites, toggle],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
