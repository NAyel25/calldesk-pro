import type { Metadata } from "next";

export const metadata: Metadata = { title: "Politique de confidentialité" };

export default function PrivacyPage() {
  return (
    <article className="container-page max-w-3xl pt-36 [&_h2]:display [&_h2]:mt-12 [&_h2]:text-3xl [&_li]:mt-1.5 [&_p]:mt-4 [&_p]:leading-relaxed [&_p]:text-graphite [&_ul]:mt-4 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:text-graphite">
      <p className="eyebrow !mt-0">Données personnelles</p>
      <h1 className="display mt-4 text-6xl">Politique de confidentialité</h1>
      <p>Cette politique décrit les données traitées par la plateforme Seuil, leurs finalités et vos droits, conformément au Règlement général sur la protection des données (RGPD). Complétez les mentions entre crochets avant la mise en production.</p>

      <h2>Responsable du traitement</h2>
      <p>[Raison sociale, adresse, e-mail de contact du délégué à la protection des données].</p>

      <h2>Données collectées</h2>
      <ul>
        <li>Compte : nom, adresse e-mail, mot de passe (stocké sous forme chiffrée par Supabase Auth), téléphone et présentation facultatifs.</li>
        <li>Annonces : informations sur le bien, adresse, position géographique et photographies publiées.</li>
        <li>Demandes de contact : nom, e-mail, téléphone facultatif et message, transmis au seul vendeur de l&apos;annonce.</li>
        <li>Usage : favoris, recherches enregistrées, nombre de consultations des annonces (compteur agrégé, sans profilage).</li>
      </ul>

      <h2>Finalités et bases légales</h2>
      <ul>
        <li>Gestion du compte et publication d&apos;annonces : exécution du contrat (art. 6.1.b).</li>
        <li>Mise en relation acheteurs / vendeurs : consentement recueilli lors de l&apos;envoi du message (art. 6.1.a).</li>
        <li>Modération et lutte contre la fraude : intérêt légitime (art. 6.1.f).</li>
      </ul>

      <h2>Cookies</h2>
      <p>Seuil n&apos;utilise que des cookies strictement nécessaires à l&apos;authentification (session sécurisée). Aucun cookie publicitaire ni de mesure d&apos;audience tierce n&apos;est déposé ; aucun bandeau de consentement n&apos;est donc requis. Le stockage local du navigateur sert uniquement à ne pas rejouer l&apos;animation d&apos;ouverture et à ne compter qu&apos;une vue par annonce et par jour.</p>

      <h2>Durées de conservation</h2>
      <p>Les données du compte sont conservées tant que le compte est actif. La suppression du compte efface immédiatement le profil, les annonces, les photographies, les favoris, les recherches et les demandes reçues.</p>

      <h2>Vos droits</h2>
      <p>Depuis « Mon compte », vous pouvez à tout moment modifier vos informations, télécharger l&apos;ensemble de vos données au format JSON (droits d&apos;accès et de portabilité) et supprimer définitivement votre compte (droit à l&apos;effacement). Vous pouvez également introduire une réclamation auprès de la CNIL.</p>

      <h2>Sous-traitants</h2>
      <p>Hébergement de l&apos;application : [Vercel ou autre]. Base de données, authentification et stockage des photographies : Supabase ([région d&apos;hébergement]). Fonds de carte : CARTO / OpenStreetMap. Géocodage des adresses : Géoplateforme de l&apos;IGN.</p>
    </article>
  );
}
