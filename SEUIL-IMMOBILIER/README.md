# Seuil — plateforme immobilière

Achat, location et vente d'appartements, maisons et terrains : recherche à filtres, carte interactive,
espace utilisateur, espace vendeur et panneau d'administration avec modération.

**Stack** : Next.js 16 (App Router, Server Actions) · React 19 · TypeScript · Tailwind CSS 4 ·
Motion (Framer Motion) · Supabase (Postgres, Auth, Storage, RLS) · Leaflet · Zod.

> Les annonces marquées **« Démo »** sont des données de démonstration fictives (`is_demo = true`),
> signalées par un badge et un bandeau sur chaque fiche. Elles ne figurent pas dans le sitemap.

---

## 1. Lancer le projet en local

Prérequis : **Node.js 20+** et **Docker** (pour Supabase en local).

```bash
cd SEUIL-IMMOBILIER
npm install

# 1. Démarrer Supabase en local (applique automatiquement supabase/migrations)
npx supabase start

# 2. Créer le fichier d'environnement avec les clés affichées
cp .env.example .env.local
npx supabase status -o env      # copiez API_URL, ANON_KEY, SERVICE_ROLE_KEY dans .env.local

# 3. Charger les annonces de démonstration (+ un compte admin si SEED_ADMIN_* est renseigné)
npm run seed

# 4. Lancer le site
npm run dev                      # http://localhost:3000
```

Sans Supabase configuré, le site démarre quand même en **mode démonstration lecture seule**
(accueil, recherche, carte et fiches fonctionnent sur les données de démo ; connexion, favoris et
publication affichent un message explicite).

### Comptes

| Rôle | Comment l'obtenir |
|---|---|
| Utilisateur / vendeur | « Créer un compte » sur `/inscription` (tout utilisateur peut publier) |
| Administrateur | `SEED_ADMIN_EMAIL` + `SEED_ADMIN_PASSWORD` dans `.env.local` puis `npm run seed`, ou en SQL : `update profiles set role = 'admin' where id = (select id from auth.users where email = '…');` |

E-mails en local (confirmation, mot de passe oublié) : Supabase les capture dans Mailpit
(`http://127.0.0.1:54324`).

### Scripts

| Commande | Rôle |
|---|---|
| `npm run dev` | Serveur de développement |
| `npm run build` / `npm start` | Build et serveur de production |
| `npm run typecheck` | Vérification TypeScript |
| `npm test` | Tests unitaires (filtres, validation) |
| `npm run test:db` | Tests de sécurité de la base (RLS, déclencheurs, stockage) sur Supabase local |
| `npm run seed` | (Re)charge les données de démonstration |

---

## 2. Fonctionnalités

- **Accueil** : rideau d'ouverture (une fois par session), titre animé mot par mot, photo en
  parallaxe, barre de recherche interactive (onglets Acheter/Louer, suggestions de villes au clavier,
  type, budget), dernières annonces, parcours Acheter/Louer/Vendre, villes, bandeau en parallaxe.
- **Recherche** (`/recherche`) : ville, code postal, type (appartement/maison/terrain), prix min/max,
  chambres, salles de bain, surface minimum, prestations, tri, achat/location, réinitialisation,
  enregistrement de la recherche. Filtres dans l'URL (partageables), résultats animés.
- **Carte** (Leaflet) : marqueurs de prix, zoom, survol synchronisé carte ↔ liste, fenêtres
  d'aperçu, bouton « Rechercher dans cette zone », vue carte/liste sur mobile.
- **Fiche annonce** : galerie + visionneuse plein écran (clavier, glisser), caractéristiques,
  prix au m², prestations, carte, formulaire de contact (consentement, anti-robots, limitation
  de débit), signalement, partage, biens similaires, données structurées schema.org.
- **Espace utilisateur** (`/compte`) : profil, mot de passe, favoris, recherches enregistrées,
  messages envoyés, export RGPD des données (JSON) et suppression du compte.
- **Espace vendeur** (`/vendeur`) : statistiques (vues, favoris, demandes, histogramme 30 jours),
  création/modification avec géocodage d'adresse (Base Adresse Nationale) et repère déplaçable,
  envoi de photos (compressées en WebP côté navigateur), couverture et réorganisation par
  glisser-déposer, archivage, suppression, gestion des demandes (lue/répondue/archivée, réponse
  par e-mail ou téléphone).
- **Administration** (`/admin`) : statistiques globales, validation/refus motivé des annonces,
  suppression des annonces frauduleuses, gestion des signalements, gestion des utilisateurs
  (rôle admin, suspension qui retire les annonces en ligne).

## 3. Sécurité et données

- **Row Level Security** sur toutes les tables (`supabase/migrations/…_initial_schema.sql`) ;
  les règles métier critiques sont imposées **en base** par des déclencheurs :
  un vendeur ne peut pas publier lui-même (passage obligatoire par la modération), ni modifier
  ses vues, son rôle ou le destinataire d'une demande de contact.
- Les actions serveur revalident systématiquement l'identité et le rôle, et toutes les saisies
  sont validées par Zod côté client **et** côté serveur.
- Routes `/compte`, `/vendeur`, `/admin` protégées par le proxy Next.js puis par une
  vérification serveur dans chaque layout (`requireUser` / `requireAdmin`).
- Photos : bucket `listing-photos`, écriture limitée au dossier `{user_id}/…`, types et taille
  (8 Mo) contrôlés.
- En-têtes de sécurité (HSTS, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy),
  redirections post-connexion limitées aux chemins internes, pas d'énumération de comptes au
  « mot de passe oublié ».
- La clé `SUPABASE_SERVICE_ROLE_KEY` n'est utilisée que côté serveur (suppression de compte,
  script de démo).

## 4. Mise en production

1. **Supabase** : créez un projet sur [supabase.com](https://supabase.com) (région UE), puis :
   ```bash
   npx supabase login
   npx supabase link --project-ref VOTRE_REF
   npx supabase db push            # applique le schéma, la RLS et le bucket photos
   ```
   Dans *Authentication › URL Configuration* : *Site URL* = `https://votre-domaine.fr` et ajoutez
   `https://votre-domaine.fr/**` aux *Redirect URLs*. Activez la confirmation d'e-mail et
   configurez un SMTP (Resend, Brevo…) pour les e-mails d'authentification. Personnalisez les
   modèles d'e-mail pour pointer vers `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email`
   (et `type=recovery` pour la réinitialisation).
2. **Hébergement** (Vercel recommandé) : importez le dépôt, *Root Directory* = `SEUIL-IMMOBILIER`,
   puis définissez les variables :
   `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`,
   `NEXT_PUBLIC_SITE_URL` (et éventuellement `NEXT_PUBLIC_MAP_TILE_URL` / `NEXT_PUBLIC_MAP_ATTRIBUTION`).
   Toute plateforme Node (`npm run build && npm start`) convient aussi.
3. **Premier administrateur** : créez votre compte sur le site, puis passez-le admin en SQL (voir
   ci-dessus). Données de démonstration : `npm run seed` avec les variables de production, ou ne
   les chargez pas.
4. **Avant l'ouverture** :
   - complétez `/mentions-legales` et `/confidentialite` (champs entre crochets) ;
   - fonds de carte : CARTO/OpenStreetMap convient pour démarrer ; pour un trafic important,
     passez à un fournisseur avec clé (Mapbox, MapTiler, Stadia) via `NEXT_PUBLIC_MAP_TILE_URL` ;
   - la limitation de débit des formulaires est en mémoire (une instance) : pour plusieurs
     instances, ajoutez un stockage partagé (Upstash Redis…) ;
   - photographies de démonstration : Unsplash (licence Unsplash) ; remplacez-les par les vôtres
     pour les visuels éditoriaux (`src/lib/demo/listings.ts › EDITORIAL_IMAGES`).

## 5. Architecture

```
SEUIL-IMMOBILIER/
├── supabase/
│   ├── config.jsonc                 configuration Supabase locale
│   └── migrations/                  schéma, RLS, déclencheurs, stockage
├── scripts/seed.ts                  données de démonstration + admin
├── tests/                           tests unitaires et tests de sécurité de la base
└── src/
    ├── proxy.ts                     rafraîchissement de session + protection des routes
    ├── app/                         pages (App Router)
    │   ├── page.tsx                 accueil
    │   ├── recherche/               moteur de recherche + carte
    │   ├── biens/[id]/              fiche annonce
    │   ├── connexion, inscription, mot-de-passe-oublie, auth/confirm
    │   ├── compte/                  espace utilisateur (+ export RGPD)
    │   ├── vendeur/                 espace vendeur
    │   ├── admin/                   administration
    │   ├── vendre, confidentialite, mentions-legales
    │   └── sitemap.ts, robots.ts, not-found, error, loading, template (transitions)
    ├── components/                  ui, layout, home, search, listings, map, dashboard, auth, forms
    └── lib/
        ├── actions/                 Server Actions (auth, favoris, annonces, admin…)
        ├── data/                    requêtes serveur et correspondance base → objets
        ├── supabase/                clients navigateur / serveur / proxy
        ├── demo/                    données de démonstration
        ├── search.ts                filtres ↔ URL
        └── validation.ts            schémas Zod partagés client/serveur
```
