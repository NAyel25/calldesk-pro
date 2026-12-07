import Link from "next/link";
import { LogoMark } from "@/components/ui/logo";

const columns = [
  {
    title: "Explorer",
    links: [
      { href: "/recherche?transaction=sale", label: "Acheter" },
      { href: "/recherche?transaction=rent", label: "Louer" },
      { href: "/recherche?transaction=sale&type=house", label: "Maisons" },
      { href: "/recherche?transaction=sale&type=land", label: "Terrains" },
    ],
  },
  {
    title: "Vendeurs",
    links: [
      { href: "/vendre", label: "Vendre avec Seuil" },
      { href: "/vendeur/annonces/nouvelle", label: "Publier une annonce" },
      { href: "/vendeur", label: "Espace vendeur" },
    ],
  },
  {
    title: "Seuil",
    links: [
      { href: "/inscription", label: "Créer un compte" },
      { href: "/confidentialite", label: "Confidentialité" },
      { href: "/mentions-legales", label: "Mentions légales" },
    ],
  },
];

export function Footer() {
  return (
    <footer className="relative mt-32 overflow-hidden bg-ink text-paper">
      <div className="container-page grid gap-14 pb-10 pt-20 lg:grid-cols-[1.3fr_2fr]">
        <div className="max-w-sm">
          <LogoMark className="size-9 text-sand" />
          <p className="display mt-6 text-4xl text-paper">Le bon lieu, au bon moment.</p>
          <p className="mt-4 text-sm leading-relaxed text-paper/60">
            Seuil réunit acheteurs, locataires et vendeurs autour d&apos;annonces vérifiées et d&apos;outils pensés pour décider sereinement.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-10 sm:grid-cols-3">
          {columns.map((c) => (
            <div key={c.title}>
              <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-sand">{c.title}</p>
              <ul className="mt-5 space-y-3">
                {c.links.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className="link-underline text-sm text-paper/75 transition-colors hover:text-paper">
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
      <div className="container-page" aria-hidden>
        <p className="display select-none whitespace-nowrap text-[26vw] leading-[0.78] tracking-[-0.04em] text-paper/[0.06] lg:text-[22vw]">Seuil</p>
      </div>
      <div className="border-t border-white/10">
        <div className="container-page flex flex-col gap-2 py-6 text-xs text-paper/45 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} Seuil. Plateforme immobilière.</p>
          <p>Les annonces marquées « Démo » sont des données de démonstration et ne correspondent à aucun bien réel.</p>
        </div>
      </div>
    </footer>
  );
}
