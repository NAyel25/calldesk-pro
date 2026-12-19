# 100 VISAGE STUDIO

Logiciel de création de vêtements streetwear en 3D, couplé à un espace dédié à l'industrie musicale.
Interface sombre noir / blanc / gris, 100 % en français.

## Lancer

**Windows** : installez [Node.js LTS](https://nodejs.org), puis double-cliquez sur `LANCER-STUDIO.bat`.
Le navigateur s'ouvre sur http://localhost:8787.

**Ligne de commande** :

```bash
npm install
npm run dev     # développement : http://localhost:5173 (API sur :8787)
npm start       # production : compile puis sert tout sur http://localhost:8787
```

Les données sont enregistrées en continu dans le navigateur (IndexedDB). En créant un compte
(page **Compte**), l'espace de travail est aussi sauvegardé sur le serveur (SQLite, `server/data/studio.db`)
et se retrouve depuis un autre poste.

## Studio vêtements

| Module | Contenu |
|---|---|
| Tableau de bord | Créations récentes, sorties à venir, artistes, démarrage rapide |
| Catalogue | 11 patronages : sweat à capuche, T-shirt oversize, maillot, veste coupe-vent, jogging, short, cagoule, bonnet, bob, tour de cou, ensemble complet |
| Atelier 3D | Rotation 360°, zoom, vues face / dos / profils / 3/4, mannequin homme ou femme (blanc, gris, noir, ou invisible), couleurs et matières par zone, 13 imprimés + imprimé personnalisé, coutures (simple, double, flatlock, contrastées) et ourlets, logos PNG / SVG / JPG et textes projetés sur le tissu (placement par clic ou glisser, taille, rotation, courbure, contour), système de calques, annuler / rétablir, variantes (capuche, ouverture de cagoule, revers…), coupe ajustée → oversize, import de modèles 3D réels (GLB) |
| Matières | Coton, coton lourd, polyester, nylon ripstop, mesh respirant, tissu technique, imperméable, molletonné, côte 1×1, velours — rendu physique (brillance, sheen, trame, ajours du mesh) |
| Mes créations / collections | Recherche, filtres, duplication, collections par artiste, lookbook PNG |
| Exportation | PNG HD jusqu'à 4K (fond noir, clair ou transparent), 4 vues techniques, mockup 4K, fiche technique textile imprimable en PDF, modèle 3D GLB (avec ou sans mannequin), sauvegarde JSON |

## Module musique

| Module | Contenu |
|---|---|
| Management | Tous les artistes (LMDS, NOTRACE…) sur un seul écran : compte à rebours, pipeline, frise à 60 jours, points d'attention automatiques (sortie sans pochette, pas de visuel promo à J-14…) |
| Artist Studio | Profil, biographie, logo, palette, police d'identité, réseaux, photos |
| Espace artiste | Projets, visuels, merch et calendrier propres à chaque artiste |
| Music Cover Designer | Pochettes 3000×3000 : éditeur à calques (texte, image, formes, dégradés), 10 polices, filtres photo, modes de fusion, grain, vignettage, VHS, aberration chromatique, bichromie, export PNG / JPG HD |
| Artist Merch | Création en un clic de pièces 3D aux couleurs et au logo de l'artiste |
| Release Manager | Calendrier mensuel et liste, singles / EP / albums / clips / teasers / campagnes, statuts, pochette et collection liées, export agenda `.ics` |
| Promotion Studio | Instagram (post, carré, story / reels), TikTok, YouTube Shorts, miniature et bannière YouTube, Spotify Canvas, bannière X ; modèles OUT NOW, teaser daté, merch drop |

Tout est relié : l'artiste choisi dans la barre du haut filtre chaque module, les modèles de visuels
reprennent son nom, sa police, sa palette et ses photos, les rendus 3D du merch sont insérables dans les visuels promo,
et une pochette se rattache à une sortie du calendrier.

## Technique

React 19 + TypeScript, Vite, Tailwind CSS 4, Three.js / React Three Fiber / drei, Zustand (IndexedDB),
Express + SQLite intégré à Node 22 (comptes, sessions, espaces de travail).

Les vêtements sont des surfaces paramétriques ajustées à la morphologie des mannequins (aisance, tombé, encolures,
plis, ourlets, poches, bord-côtes) avec un UV mapping réel : les imprimés et les coutures sont dessinés à l'échelle
du tissu, et les logos sont projetés sur la surface (decals). Un patronage issu de CLO3D, Marvelous Designer ou Blender
peut être importé au format GLB depuis l'Atelier.
