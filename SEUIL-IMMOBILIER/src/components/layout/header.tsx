"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { AnimatePresence, motion, useMotionValueEvent, useScroll } from "motion/react";
import { Heart, Menu, X, Plus, User, LayoutDashboard, Shield, LogOut, Bookmark, Inbox, ChevronDown } from "lucide-react";
import { Suspense, useEffect, useRef, useState } from "react";
import { Logo } from "@/components/ui/logo";
import { ButtonLink } from "@/components/ui/button";
import { useSession } from "@/components/providers/session";
import { signOut } from "@/lib/actions/auth";
import { cn } from "@/lib/cn";
import { EASE_OUT } from "@/lib/motion";

const NAV = [
  { label: "Acheter", href: "/recherche?transaction=sale", match: (p: string, t: string | null) => p === "/recherche" && t !== "rent" },
  { label: "Louer", href: "/recherche?transaction=rent", match: (p: string, t: string | null) => p === "/recherche" && t === "rent" },
  { label: "Vendre", href: "/vendre", match: (p: string) => p === "/vendre" },
];

export function Header() {
  return (
    <Suspense fallback={<div className="h-20" />}>
      <HeaderInner />
    </Suspense>
  );
}

function HeaderInner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const transaction = searchParams.get("transaction");
  const { session, favoritesCount } = useSession();
  const { scrollY } = useScroll();
  const [scrolled, setScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const isHome = pathname === "/";
  const overlay = isHome && !scrolled && !mobileOpen;

  useMotionValueEvent(scrollY, "change", (y) => {
    const prev = scrollY.getPrevious() ?? 0;
    setScrolled(y > 40);
    setHidden(pathname !== "/recherche" && y > 320 && y > prev && !mobileOpen);
  });

  // Ferme le menu mobile à chaque navigation
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setMobileOpen(false);
  }

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  return (
    <>
      <motion.header
        initial={false}
        animate={{ y: hidden ? "-100%" : "0%" }}
        transition={{ duration: 0.5, ease: EASE_OUT }}
        className={cn(
          "fixed inset-x-0 top-0 z-50 transition-[background-color,color,border-color,backdrop-filter] duration-500",
          overlay ? "border-b border-transparent text-white" : "border-b border-line/70 bg-paper/85 text-ink backdrop-blur-xl",
        )}
      >
        <div className="container-page flex h-20 items-center justify-between gap-6">
          <Logo />

          <nav aria-label="Navigation principale" className="hidden items-center gap-1 md:flex">
            {NAV.map((item) => {
              const active = item.match(pathname, transaction);
              return (
                <Link
                  key={item.label}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn("relative px-4 py-2 text-[14px] font-medium transition-opacity", overlay ? "hover:opacity-80" : "hover:text-stone")}
                >
                  {item.label}
                  {active && (
                    <motion.span
                      layoutId="nav-active"
                      className={cn("absolute inset-x-4 -bottom-0.5 h-px", overlay ? "bg-white" : "bg-ink")}
                      transition={{ type: "spring", stiffness: 380, damping: 32 }}
                    />
                  )}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <Link
              href={session ? "/compte/favoris" : "/connexion?suite=/compte/favoris"}
              className={cn("relative hidden rounded-full p-2.5 transition-colors sm:inline-flex", overlay ? "hover:bg-white/10" : "hover:bg-ink/5")}
              aria-label={`Mes favoris${favoritesCount ? ` (${favoritesCount})` : ""}`}
            >
              <Heart className="size-[18px]" />
              <AnimatePresence>
                {favoritesCount > 0 && (
                  <motion.span
                    key={favoritesCount}
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    exit={{ scale: 0 }}
                    className="absolute right-1 top-1 flex size-4 items-center justify-center rounded-full bg-sand-dark text-[9px] font-semibold text-white"
                  >
                    {favoritesCount}
                  </motion.span>
                )}
              </AnimatePresence>
            </Link>

            {session ? (
              <AccountMenu overlay={overlay} />
            ) : (
              <Link
                href={`/connexion${pathname !== "/" ? `?suite=${encodeURIComponent(pathname)}` : ""}`}
                className={cn("hidden rounded-full px-4 py-2 text-[14px] font-medium transition-colors md:inline-flex", overlay ? "hover:bg-white/10" : "hover:bg-ink/5")}
              >
                Connexion
              </Link>
            )}

            <span className="hidden md:block">
              <ButtonLink href="/vendeur/annonces/nouvelle" size="sm" variant={overlay ? "light" : "primary"} className="h-10 px-5">
                <Plus className="size-4" aria-hidden />
                Publier une annonce
              </ButtonLink>
            </span>

            <button
              type="button"
              onClick={() => setMobileOpen((o) => !o)}
              className="relative rounded-full p-2.5 md:hidden"
              aria-expanded={mobileOpen}
              aria-controls="mobile-menu"
              aria-label={mobileOpen ? "Fermer le menu" : "Ouvrir le menu"}
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={mobileOpen ? "x" : "m"}
                  initial={{ rotate: -90, opacity: 0 }}
                  animate={{ rotate: 0, opacity: 1 }}
                  exit={{ rotate: 90, opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  className="block"
                >
                  {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
                </motion.span>
              </AnimatePresence>
            </button>
          </div>
        </div>
      </motion.header>

      <MobileMenu open={mobileOpen} onClose={() => setMobileOpen(false)} />
    </>
  );
}

function AccountMenu({ overlay }: { overlay: boolean }) {
  const { session } = useSession();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!session) return null;
  const initials = (session.fullName || session.email)
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const items = [
    { href: "/compte", label: "Mon profil", icon: User },
    { href: "/compte/favoris", label: "Mes favoris", icon: Heart },
    { href: "/compte/recherches", label: "Mes recherches", icon: Bookmark },
    { href: "/compte/messages", label: "Mes messages", icon: Inbox },
    { href: "/vendeur", label: "Espace vendeur", icon: LayoutDashboard },
    ...(session.role === "admin" ? [{ href: "/admin", label: "Administration", icon: Shield }] : []),
  ];

  return (
    <div ref={ref} className="relative hidden md:block">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        className={cn("flex items-center gap-2 rounded-full py-1 pl-1 pr-3 transition-colors", overlay ? "hover:bg-white/10" : "hover:bg-ink/5")}
      >
        <span className={cn("flex size-8 items-center justify-center rounded-full text-[12px] font-semibold", overlay ? "bg-white text-ink" : "bg-ink text-paper")}>
          {initials}
        </span>
        <ChevronDown className={cn("size-3.5 transition-transform duration-300", open && "rotate-180")} aria-hidden />
        <span className="sr-only">Menu du compte</span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, y: -8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.25, ease: EASE_OUT }}
            style={{ transformOrigin: "top right" }}
            className="absolute right-0 top-[calc(100%+10px)] w-64 overflow-hidden rounded-[var(--radius-card)] border border-line bg-paper p-1.5 text-ink shadow-lift"
          >
            <div className="px-3 pb-2 pt-2.5">
              <p className="truncate text-sm font-medium">{session.fullName || "Mon compte"}</p>
              <p className="truncate text-xs text-stone">{session.email}</p>
            </div>
            <div className="my-1 h-px bg-line" />
            {items.map(({ href, label, icon: Icon }) => (
              <Link key={href} href={href} role="menuitem" className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors hover:bg-ivory">
                <Icon className="size-4 text-stone" aria-hidden />
                {label}
              </Link>
            ))}
            <div className="my-1 h-px bg-line" />
            <form action={signOut}>
              <button type="submit" role="menuitem" className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-danger transition-colors hover:bg-danger/5">
                <LogOut className="size-4" aria-hidden />
                Déconnexion
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function MobileMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { session } = useSession();
  const links = [
    ...NAV.map((n) => ({ href: n.href, label: n.label })),
    { href: "/vendeur/annonces/nouvelle", label: "Publier une annonce" },
  ];
  const secondary = session
    ? [
        { href: "/compte", label: "Mon profil" },
        { href: "/compte/favoris", label: "Mes favoris" },
        { href: "/compte/recherches", label: "Mes recherches" },
        { href: "/compte/messages", label: "Mes messages" },
        { href: "/vendeur", label: "Espace vendeur" },
        ...(session.role === "admin" ? [{ href: "/admin", label: "Administration" }] : []),
      ]
    : [
        { href: "/connexion", label: "Connexion" },
        { href: "/inscription", label: "Créer un compte" },
      ];

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          id="mobile-menu"
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
          initial={{ clipPath: "inset(0 0 100% 0)" }}
          animate={{ clipPath: "inset(0 0 0% 0)" }}
          exit={{ clipPath: "inset(0 0 100% 0)" }}
          transition={{ duration: 0.6, ease: [0.76, 0, 0.24, 1] }}
          className="fixed inset-0 z-40 flex flex-col bg-paper px-6 pb-10 pt-28 md:hidden"
          onKeyDown={(e) => e.key === "Escape" && onClose()}
        >
          <motion.ul
            className="space-y-1"
            initial="hidden"
            animate="show"
            variants={{ hidden: {}, show: { transition: { staggerChildren: 0.06, delayChildren: 0.25 } } }}
          >
            {links.map((l) => (
              <motion.li key={l.href} variants={{ hidden: { opacity: 0, y: 30 }, show: { opacity: 1, y: 0, transition: { duration: 0.6, ease: EASE_OUT } } }}>
                <Link href={l.href} onClick={onClose} className="display block py-1.5 text-[44px]">
                  {l.label}
                </Link>
              </motion.li>
            ))}
          </motion.ul>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { delay: 0.55 } }}
            className="mt-auto grid grid-cols-2 gap-x-4 gap-y-3 border-t border-line pt-6 text-sm"
          >
            {secondary.map((l) => (
              <Link key={l.href} href={l.href} onClick={onClose} className="text-graphite">
                {l.label}
              </Link>
            ))}
            {session && (
              <form action={signOut}>
                <button type="submit" className="text-danger">
                  Déconnexion
                </button>
              </form>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
