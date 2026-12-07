import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Info, MapPin, Check } from "lucide-react";
import { getListing, getSimilarListings } from "@/lib/data/listings";
import { getSession } from "@/lib/data/session";
import { toSummary } from "@/lib/data/mappers";
import { Gallery } from "@/components/listings/gallery";
import { ContactForm } from "@/components/listings/contact-form";
import { ReportDialog } from "@/components/listings/report-dialog";
import { ViewTracker } from "@/components/listings/view-tracker";
import { FavoriteButton } from "@/components/listings/favorite-button";
import { ShareButton } from "@/components/listings/share-button";
import { ListingCard } from "@/components/listings/listing-card";
import { LocationMap } from "@/components/map/location-map";
import { Badge, DemoBadge } from "@/components/ui/badge";
import { Reveal } from "@/components/ui/reveal";
import { FEATURE_LABEL, PROPERTY_TYPE_LABEL, STATUS_LABEL, TRANSACTION_VERB, formatDate, formatNumber, formatPrice, formatSurface } from "@/lib/format";
import { SITE_URL } from "@/lib/env";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const l = await getListing(id);
  if (!l) return { title: "Annonce introuvable" };
  const title = `${l.title} — ${formatPrice(l.price, l.transaction)}`;
  const description = `${PROPERTY_TYPE_LABEL[l.propertyType]} ${l.transaction === "rent" ? "à louer" : "à vendre"} à ${l.city} (${l.postalCode}) · ${formatSurface(l.surface)}. ${l.description.slice(0, 120)}…`;
  return {
    title,
    description,
    alternates: { canonical: `/biens/${l.id}` },
    robots: l.status === "published" && !l.isDemo ? undefined : { index: false, follow: true },
    openGraph: { title, description, type: "article", images: l.photos[0] ? [{ url: l.photos[0].url }] : undefined },
  };
}

export default async function ListingPage({ params }: Props) {
  const { id } = await params;
  const [listing, session] = await Promise.all([getListing(id), getSession()]);
  if (!listing) notFound();
  const similar = listing.status === "published" ? await getSimilarListings(listing) : [];
  const isOwner = session?.userId === listing.ownerId;
  const summary = toSummary(listing);

  const facts = [
    { label: "Type", value: PROPERTY_TYPE_LABEL[listing.propertyType] },
    { label: listing.propertyType === "land" ? "Surface du terrain" : "Surface habitable", value: formatSurface(listing.surface) },
    ...(listing.propertyType !== "land"
      ? [
          { label: "Pièces", value: formatNumber(listing.rooms) },
          { label: "Chambres", value: formatNumber(listing.bedrooms) },
          { label: "Salles de bain", value: formatNumber(listing.bathrooms) },
        ]
      : []),
    ...(listing.landSurface ? [{ label: "Terrain", value: formatSurface(listing.landSurface) }] : []),
    ...(listing.floor !== null ? [{ label: "Étage", value: listing.floor === 0 ? "Rez-de-chaussée" : `${listing.floor}ᵉ` }] : []),
    ...(listing.yearBuilt ? [{ label: "Construction", value: String(listing.yearBuilt) }] : []),
    ...(listing.energyClass ? [{ label: "Classe énergie (DPE)", value: listing.energyClass }] : []),
    ...(listing.transaction === "sale" && listing.propertyType !== "land"
      ? [{ label: "Prix au m²", value: `${formatNumber(Math.round(listing.price / listing.surface))} €` }]
      : []),
  ];

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "RealEstateListing",
    name: listing.title,
    description: listing.description,
    url: `${SITE_URL}/biens/${listing.id}`,
    datePosted: listing.publishedAt ?? listing.createdAt,
    image: listing.photos.map((p) => p.url),
    offers: {
      "@type": "Offer",
      price: listing.price,
      priceCurrency: "EUR",
      businessFunction: listing.transaction === "rent" ? "http://purl.org/goodrelations/v1#LeaseOut" : "http://purl.org/goodrelations/v1#Sell",
    },
    contentLocation: {
      "@type": "Place",
      address: { "@type": "PostalAddress", streetAddress: listing.address, postalCode: listing.postalCode, addressLocality: listing.city, addressCountry: "FR" },
      geo: { "@type": "GeoCoordinates", latitude: listing.latitude, longitude: listing.longitude },
    },
  };

  return (
    <article className="container-page pt-28">
      {listing.status === "published" && <ViewTracker listingId={listing.id} />}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />

      <Link href={`/recherche?transaction=${listing.transaction}`} className="inline-flex items-center gap-2 text-sm text-stone transition-colors hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden /> Retour aux annonces
      </Link>

      {listing.isDemo && (
        <div className="mt-5 flex items-start gap-3 rounded-[var(--radius-field)] bg-sand-light/70 px-4 py-3 text-sm text-graphite">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p>
            <strong className="font-medium">Annonce de démonstration.</strong> Ce bien n&apos;existe pas : il illustre le fonctionnement de la plateforme. Les messages envoyés sont reçus par le compte de démonstration.
          </p>
        </div>
      )}
      {listing.status !== "published" && (
        <div className="mt-5 flex items-start gap-3 rounded-[var(--radius-field)] bg-warning/10 px-4 py-3 text-sm text-warning">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p>
            Statut : <strong>{STATUS_LABEL[listing.status]}</strong>. Cette annonce n&apos;est visible que par vous{session?.profile.role === "admin" ? " (administrateur)" : ""}.
            {listing.rejectionReason && <> Motif : {listing.rejectionReason}</>}
          </p>
        </div>
      )}

      <header className="mt-8 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <Reveal>
          <div className="flex flex-wrap gap-1.5">
            <Badge tone="dark">{TRANSACTION_VERB[listing.transaction]}</Badge>
            <Badge>{PROPERTY_TYPE_LABEL[listing.propertyType]}</Badge>
            {listing.isDemo && <DemoBadge className="!bg-sand-light" />}
          </div>
          <h1 className="display mt-4 max-w-3xl text-[clamp(2.4rem,5vw,4.4rem)]">{listing.title}</h1>
          <p className="mt-3 flex items-center gap-2 text-stone">
            <MapPin className="size-4" aria-hidden />
            {listing.address}, {listing.postalCode} {listing.city}
          </p>
        </Reveal>
        <Reveal delay={0.1} className="flex items-end gap-4 lg:flex-col lg:items-end">
          <p className="display text-5xl">{formatPrice(listing.price, listing.transaction)}</p>
          <div className="flex gap-2">
            <ShareButton title={listing.title} />
            <FavoriteButton listingId={listing.id} variant="plain" />
          </div>
        </Reveal>
      </header>

      <div className="mt-10">
        <Gallery photos={listing.photos} title={listing.title} />
      </div>

      <div className="mt-14 grid gap-14 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="space-y-16">
          <Reveal as="section">
            <h2 className="eyebrow">Caractéristiques</h2>
            <dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-card)] border border-line bg-line sm:grid-cols-3">
              {facts.map((f) => (
                <div key={f.label} className="bg-paper p-5">
                  <dt className="text-[12px] text-stone">{f.label}</dt>
                  <dd className="mt-1.5 font-display text-2xl">{f.value}</dd>
                </div>
              ))}
            </dl>
          </Reveal>

          <Reveal as="section">
            <h2 className="eyebrow">Description</h2>
            <p className="mt-6 whitespace-pre-line text-[17px] leading-[1.8] text-graphite">{listing.description}</p>
            <p className="mt-6 text-[13px] text-mist">
              Publiée le {formatDate(listing.publishedAt ?? listing.createdAt)} · Réf. {listing.id.slice(0, 8).toUpperCase()}
            </p>
          </Reveal>

          {listing.features.length > 0 && (
            <Reveal as="section">
              <h2 className="eyebrow">Prestations</h2>
              <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {listing.features.map((f) => (
                  <li key={f} className="flex items-center gap-2.5 text-[15px]">
                    <span className="flex size-6 items-center justify-center rounded-full bg-sand-light">
                      <Check className="size-3.5" aria-hidden />
                    </span>
                    {FEATURE_LABEL[f] ?? f}
                  </li>
                ))}
              </ul>
            </Reveal>
          )}

          <Reveal as="section">
            <h2 className="eyebrow">Localisation</h2>
            <p className="mt-4 text-[15px] text-graphite">
              {listing.address}, {listing.postalCode} {listing.city}
            </p>
            <div className="mt-6 h-[380px] overflow-hidden rounded-[var(--radius-card)] border border-line">
              <LocationMap listing={summary} className="h-full w-full" />
            </div>
          </Reveal>
        </div>

        <aside className="lg:sticky lg:top-28 lg:self-start" aria-labelledby="contact-title">
          <div className="rounded-[var(--radius-card)] border border-line bg-white p-6 shadow-soft">
            <h2 id="contact-title" className="display text-3xl">Contacter le vendeur</h2>
            <p className="mt-2 text-sm text-stone">Votre message est transmis directement au vendeur, qui vous répondra par e-mail ou téléphone.</p>
            <div className="mt-6">
              <ContactForm listingId={listing.id} listingTitle={listing.title} isOwner={isOwner} />
            </div>
          </div>
          <div className="mt-4 flex justify-center">
            <ReportDialog listingId={listing.id} />
          </div>
        </aside>
      </div>

      {similar.length > 0 && (
        <section className="mt-28" aria-labelledby="similar">
          <h2 id="similar" className="display text-[clamp(2rem,4vw,3.4rem)]">
            Biens <em>similaires</em>
          </h2>
          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {similar.map((s) => (
              <Reveal key={s.id}>
                <ListingCard listing={s} />
              </Reveal>
            ))}
          </div>
        </section>
      )}
    </article>
  );
}
