import type { Metadata } from "next";

export const metadata: Metadata = { title: "Mentions légales" };

export default function LegalPage() {
  return (
    <article className="container-page max-w-3xl pt-36 [&_h2]:display [&_h2]:mt-12 [&_h2]:text-3xl [&_p]:mt-4 [&_p]:leading-relaxed [&_p]:text-graphite">
      <h1 className="display text-6xl">Mentions légales</h1>
      <p>À compléter avant la mise en production (loi n° 2004-575 du 21 juin 2004).</p>
      <h2>Éditeur</h2>
      <p>[Raison sociale, forme juridique, capital, adresse du siège, RCS, n° TVA, directeur de la publication, contact].</p>
      <h2>Hébergeur</h2>
      <p>[Nom, adresse et téléphone de l&apos;hébergeur].</p>
      <h2>Données de démonstration</h2>
      <p>Les annonces marquées « Démo » sont fictives : elles illustrent le fonctionnement de la plateforme et ne correspondent à aucun bien réel. Photographies : Unsplash, sous licence Unsplash.</p>
      <h2>Annonces</h2>
      <p>Les annonces sont publiées sous la responsabilité de leurs auteurs. Tout contenu illicite peut être signalé depuis la page de l&apos;annonce ; il est examiné par l&apos;équipe de modération.</p>
    </article>
  );
}
