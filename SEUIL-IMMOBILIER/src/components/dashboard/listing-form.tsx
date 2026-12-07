"use client";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, Reorder } from "motion/react";
import { ArrowRight, ImagePlus, Loader2, MapPin, Search, Star, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormAlert } from "@/components/forms/field";
import { useToast } from "@/components/providers/toast";
import { getBrowserClient } from "@/lib/supabase/client";
import { addPhotos, deletePhoto, reorderPhotos, saveListing } from "@/lib/actions/seller";
import { listingSchema, fieldErrorsOf } from "@/lib/validation";
import { FEATURES } from "@/lib/format";
import { PHOTO_BUCKET } from "@/lib/env";
import type { Listing, ListingPhoto, PropertyType, TransactionType } from "@/lib/types";
import { cn } from "@/lib/cn";
import { EASE_OUT } from "@/lib/motion";

const LocationPicker = dynamic(() => import("@/components/map/location-picker").then((m) => m.LocationPicker), {
  ssr: false,
  loading: () => <div className="skeleton h-full w-full" />,
});

const MAX_PHOTOS = 20;
const MAX_SIZE = 15 * 1024 * 1024;

interface Values {
  title: string;
  description: string;
  transaction: TransactionType;
  propertyType: PropertyType;
  price: string;
  surface: string;
  landSurface: string;
  rooms: string;
  bedrooms: string;
  bathrooms: string;
  floor: string;
  yearBuilt: string;
  energyClass: string;
  features: string[];
  address: string;
  city: string;
  postalCode: string;
  latitude: number | null;
  longitude: number | null;
}

interface PendingFile {
  key: string;
  file: File;
  preview: string;
}

const s = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n));

function initialValues(l?: Listing): Values {
  return {
    title: l?.title ?? "",
    description: l?.description ?? "",
    transaction: l?.transaction ?? "sale",
    propertyType: l?.propertyType ?? "apartment",
    price: s(l?.price),
    surface: s(l?.surface),
    landSurface: s(l?.landSurface),
    rooms: s(l?.rooms ?? 1),
    bedrooms: s(l?.bedrooms ?? 0),
    bathrooms: s(l?.bathrooms ?? 1),
    floor: s(l?.floor),
    yearBuilt: s(l?.yearBuilt),
    energyClass: l?.energyClass ?? "",
    features: l?.features ?? [],
    address: l?.address ?? "",
    city: l?.city ?? "",
    postalCode: l?.postalCode ?? "",
    latitude: l?.latitude ?? null,
    longitude: l?.longitude ?? null,
  };
}

/** Redimensionne (2400 px max) et convertit en WebP côté navigateur : envois plus rapides, stockage réduit. */
async function compressImage(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.85));
    return blob && blob.size < file.size ? blob : file;
  } catch {
    return file;
  }
}

export function ListingForm({ listing, userId }: { listing?: Listing; userId: string }) {
  const router = useRouter();
  const toast = useToast();
  const [values, setValues] = useState<Values>(() => initialValues(listing));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState<null | "draft" | "pending">(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [photos, setPhotos] = useState<ListingPhoto[]>(listing?.photos ?? []);
  const [pendingFiles, setPendingFiles] = useState<PendingFile[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);
  const isLand = values.propertyType === "land";

  useEffect(() => () => pendingFiles.forEach((p) => URL.revokeObjectURL(p.preview)), [pendingFiles]);

  const set = <K extends keyof Values>(k: K, v: Values[K]) => {
    setValues((prev) => ({ ...prev, [k]: v }));
    if (errors[k as string]) setErrors((e) => ({ ...e, [k]: "" }));
  };

  function addFiles(list: FileList | null) {
    if (!list) return;
    const accepted: PendingFile[] = [];
    for (const file of Array.from(list)) {
      if (!/^image\/(jpeg|png|webp|avif)$/.test(file.type)) {
        toast(`${file.name} : format non pris en charge (JPEG, PNG, WebP, AVIF).`, "error");
        continue;
      }
      if (file.size > MAX_SIZE) {
        toast(`${file.name} : fichier trop lourd (15 Mo max).`, "error");
        continue;
      }
      accepted.push({ key: crypto.randomUUID(), file, preview: URL.createObjectURL(file) });
    }
    const room = MAX_PHOTOS - photos.length - pendingFiles.length;
    if (accepted.length > room) toast(`${MAX_PHOTOS} photos maximum par annonce.`, "info");
    setPendingFiles((p) => [...p, ...accepted.slice(0, Math.max(room, 0))]);
  }

  async function removeExisting(photo: ListingPhoto) {
    if (!confirm("Supprimer définitivement cette photo ?")) return;
    const res = await deletePhoto(photo.id);
    if (res.ok) {
      setPhotos((p) => p.filter((x) => x.id !== photo.id));
      toast("Photo supprimée");
    } else toast(res.error ?? "Erreur", "error");
  }

  async function persistOrder(next: ListingPhoto[]) {
    if (!listing) return;
    const res = await reorderPhotos(listing.id, next.map((p) => p.id));
    if (!res.ok) toast(res.error ?? "Erreur", "error");
  }

  function makeCover(photo: ListingPhoto) {
    const next = [photo, ...photos.filter((p) => p.id !== photo.id)];
    setPhotos(next);
    void persistOrder(next);
  }

  async function submit(status: "draft" | "pending") {
    setFormError(null);
    const payload = {
      ...values,
      latitude: values.latitude ?? "",
      longitude: values.longitude ?? "",
      rooms: isLand ? "0" : values.rooms,
      bedrooms: isLand ? "0" : values.bedrooms,
      bathrooms: isLand ? "0" : values.bathrooms,
      status,
    };
    const check = listingSchema.safeParse(payload);
    if (!check.success) {
      const fe = fieldErrorsOf(check.error);
      setErrors(fe);
      setFormError("Certains champs sont à corriger.");
      const first = Object.keys(fe)[0];
      document.getElementById(`f-${first}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    if (status === "pending" && photos.length + pendingFiles.length === 0) {
      setFormError("Ajoutez au moins une photographie avant de soumettre l'annonce.");
      return;
    }

    setSaving(status);
    try {
      setProgress("Enregistrement de l'annonce…");
      const res = await saveListing(listing?.id ?? null, payload);
      if (!res.ok || !res.data) {
        setErrors(res.fieldErrors ?? {});
        setFormError(res.error ?? "Erreur.");
        return;
      }
      const id = res.data.id;

      if (pendingFiles.length) {
        const supabase = getBrowserClient();
        const uploaded: { path: string; alt: string }[] = [];
        for (const [i, p] of pendingFiles.entries()) {
          setProgress(`Envoi des photos (${i + 1}/${pendingFiles.length})…`);
          const blob = await compressImage(p.file);
          const ext = blob.type === "image/webp" ? "webp" : (p.file.name.split(".").pop() ?? "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
          const path = `${userId}/${id}/${crypto.randomUUID()}.${ext}`;
          const { error } = await supabase.storage.from(PHOTO_BUCKET).upload(path, blob, { contentType: blob.type || p.file.type, cacheControl: "31536000", upsert: false });
          if (error) {
            toast(`Échec de l'envoi de ${p.file.name}`, "error");
            continue;
          }
          uploaded.push({ path, alt: `${values.title} — photo ${photos.length + uploaded.length + 1}` });
        }
        if (uploaded.length) {
          const r = await addPhotos(id, uploaded);
          if (!r.ok) toast(r.error ?? "Erreur photos", "error");
        }
        setPendingFiles([]);
      }

      toast(status === "draft" ? "Brouillon enregistré" : "Annonce soumise à validation");
      router.push("/vendeur");
      router.refresh();
    } catch {
      setFormError("Une erreur réseau est survenue. Réessayez.");
    } finally {
      setSaving(null);
      setProgress(null);
    }
  }

  const err = (k: string) => errors[k] || undefined;
  const fieldProps = (k: keyof Values) => ({
    id: `f-${k}`,
    "aria-invalid": err(k) ? true : undefined,
    "aria-describedby": err(k) ? `f-${k}-error` : undefined,
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit("pending");
      }}
      className="pb-32"
      noValidate
    >
      {listing?.status === "published" && (
        <FormAlert tone="error" className="mb-8 !bg-warning/10 !text-warning">
          Cette annonce est en ligne. Toute modification la renverra en validation avant republication.
        </FormAlert>
      )}
      {listing?.rejectionReason && listing.status === "rejected" && (
        <FormAlert tone="error" className="mb-8">Annonce refusée : {listing.rejectionReason}. Corrigez-la puis soumettez-la à nouveau.</FormAlert>
      )}

      <div className="space-y-14">
        <Section n="01" title="Votre projet">
          <div className="grid gap-6 sm:grid-cols-2">
            <Choice
              label="Transaction"
              value={values.transaction}
              onChange={(v) => set("transaction", v as TransactionType)}
              options={[
                { value: "sale", label: "Vente" },
                { value: "rent", label: "Location" },
              ]}
            />
            <Choice
              label="Type de bien"
              value={values.propertyType}
              onChange={(v) => set("propertyType", v as PropertyType)}
              options={[
                { value: "apartment", label: "Appartement" },
                { value: "house", label: "Maison" },
                { value: "land", label: "Terrain" },
              ]}
            />
          </div>
        </Section>

        <Section n="02" title="Le bien">
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <Field id="f-title" label="Titre de l'annonce" error={err("title")} className="sm:col-span-2 lg:col-span-4" hint="Ex. « Appartement lumineux avec balcon, proche gare »">
              <input {...fieldProps("title")} value={values.title} onChange={(e) => set("title", e.target.value)} maxLength={120} className="field" />
            </Field>
            <Field id="f-price" label={values.transaction === "rent" ? "Loyer mensuel (€, charges comprises)" : "Prix de vente (€)"} error={err("price")} className="lg:col-span-2">
              <input {...fieldProps("price")} value={values.price} onChange={(e) => set("price", e.target.value.replace(/[^\d]/g, ""))} inputMode="numeric" className="field" />
            </Field>
            <Field id="f-surface" label={isLand ? "Surface du terrain (m²)" : "Surface habitable (m²)"} error={err("surface")} className="lg:col-span-2">
              <input {...fieldProps("surface")} value={values.surface} onChange={(e) => set("surface", e.target.value.replace(/[^\d.,]/g, ""))} inputMode="decimal" className="field" />
            </Field>
            {!isLand && (
              <>
                <Field id="f-rooms" label="Pièces" error={err("rooms")}>
                  <input {...fieldProps("rooms")} type="number" min={0} max={50} value={values.rooms} onChange={(e) => set("rooms", e.target.value)} className="field" />
                </Field>
                <Field id="f-bedrooms" label="Chambres" error={err("bedrooms")}>
                  <input {...fieldProps("bedrooms")} type="number" min={0} max={50} value={values.bedrooms} onChange={(e) => set("bedrooms", e.target.value)} className="field" />
                </Field>
                <Field id="f-bathrooms" label="Salles de bain / d'eau" error={err("bathrooms")}>
                  <input {...fieldProps("bathrooms")} type="number" min={0} max={20} value={values.bathrooms} onChange={(e) => set("bathrooms", e.target.value)} className="field" />
                </Field>
                {values.propertyType === "apartment" ? (
                  <Field id="f-floor" label="Étage" error={err("floor")} optional>
                    <input {...fieldProps("floor")} type="number" min={-5} max={200} value={values.floor} onChange={(e) => set("floor", e.target.value)} className="field" />
                  </Field>
                ) : (
                  <Field id="f-landSurface" label="Terrain (m²)" error={err("landSurface")} optional>
                    <input {...fieldProps("landSurface")} value={values.landSurface} onChange={(e) => set("landSurface", e.target.value.replace(/[^\d.,]/g, ""))} inputMode="decimal" className="field" />
                  </Field>
                )}
                <Field id="f-yearBuilt" label="Année de construction" error={err("yearBuilt")} optional>
                  <input {...fieldProps("yearBuilt")} type="number" min={1000} max={2100} value={values.yearBuilt} onChange={(e) => set("yearBuilt", e.target.value)} className="field" />
                </Field>
                <Field id="f-energyClass" label="Classe énergie (DPE)" error={err("energyClass")} optional>
                  <select {...fieldProps("energyClass")} value={values.energyClass} onChange={(e) => set("energyClass", e.target.value)} className="field">
                    <option value="">Non renseignée</option>
                    {"ABCDEFG".split("").map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </Field>
              </>
            )}
            <Field id="f-description" label="Description" error={err("description")} className="sm:col-span-2 lg:col-span-4" hint={`${values.description.length} / 5000 caractères — 40 minimum.`}>
              <textarea {...fieldProps("description")} value={values.description} onChange={(e) => set("description", e.target.value)} rows={7} maxLength={5000} className="field" />
            </Field>
          </div>
        </Section>

        <Section n="03" title="Prestations">
          <div className="flex flex-wrap gap-2">
            {FEATURES.map((f) => {
              const on = values.features.includes(f.value);
              return (
                <motion.button
                  type="button"
                  key={f.value}
                  whileTap={{ scale: 0.94 }}
                  aria-pressed={on}
                  onClick={() => set("features", on ? values.features.filter((x) => x !== f.value) : [...values.features, f.value])}
                  className={cn("rounded-full border px-4 py-2 text-sm transition-colors", on ? "border-ink bg-ink text-paper" : "border-line bg-white hover:border-mist")}
                >
                  {f.label}
                </motion.button>
              );
            })}
          </div>
        </Section>

        <Section n="04" title="Adresse et position">
          <AddressSearch
            onSelect={(a) => {
              setValues((v) => ({ ...v, address: a.address, city: a.city, postalCode: a.postalCode, latitude: a.lat, longitude: a.lng }));
              setErrors((e) => ({ ...e, address: "", city: "", postalCode: "", latitude: "", longitude: "" }));
            }}
          />
          <div className="mt-5 grid gap-5 sm:grid-cols-4">
            <Field id="f-address" label="Adresse (numéro et voie)" error={err("address")} className="sm:col-span-2" hint="Le numéro n'est pas obligatoire si vous préférez rester discret.">
              <input {...fieldProps("address")} value={values.address} onChange={(e) => set("address", e.target.value)} className="field" autoComplete="street-address" />
            </Field>
            <Field id="f-postalCode" label="Code postal" error={err("postalCode")}>
              <input {...fieldProps("postalCode")} value={values.postalCode} onChange={(e) => set("postalCode", e.target.value.replace(/\D/g, "").slice(0, 5))} inputMode="numeric" className="field" />
            </Field>
            <Field id="f-city" label="Ville" error={err("city")}>
              <input {...fieldProps("city")} value={values.city} onChange={(e) => set("city", e.target.value)} className="field" />
            </Field>
          </div>
          <div className="mt-5">
            <p className="label">Position sur la carte</p>
            <div id="f-latitude" className={cn("h-[340px] overflow-hidden rounded-[var(--radius-card)] border", err("latitude") || err("longitude") ? "border-danger" : "border-line")}>
              <LocationPicker
                lat={values.latitude}
                lng={values.longitude}
                onChange={(lat, lng) => {
                  setValues((v) => ({ ...v, latitude: lat, longitude: lng }));
                  setErrors((e) => ({ ...e, latitude: "", longitude: "" }));
                }}
                className="h-full w-full"
              />
            </div>
            <p className={cn("mt-1.5 text-[12px]", err("latitude") ? "text-danger" : "text-mist")}>
              {values.latitude !== null
                ? `Position : ${values.latitude.toFixed(5)}, ${values.longitude?.toFixed(5)} — cliquez ou déplacez le repère pour l'ajuster.`
                : "Recherchez l'adresse ci-dessus ou cliquez sur la carte pour placer le bien."}
            </p>
          </div>
        </Section>

        <Section n="05" title="Photographies">
          <p className="-mt-2 mb-5 text-sm text-stone">
            JPEG, PNG, WebP ou AVIF — {MAX_PHOTOS} photos maximum. La première photo sert de couverture{listing ? " ; glissez les vignettes pour changer l'ordre" : ""}.
          </p>
          {listing && photos.length > 0 && (
            <Reorder.Group
              axis="x"
              values={photos}
              onReorder={setPhotos}
              className="mb-4 flex flex-wrap gap-3"
              as="ul"
            >
              {photos.map((p, i) => (
                <Reorder.Item
                  key={p.id}
                  value={p}
                  onDragEnd={() => void persistOrder(photos)}
                  className="group relative size-36 cursor-grab overflow-hidden rounded-xl bg-ivory active:cursor-grabbing"
                  whileDrag={{ scale: 1.05, boxShadow: "0 20px 40px -10px rgba(0,0,0,.3)" }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.url} alt={p.alt} className="pointer-events-none size-full object-cover" />
                  {i === 0 && <span className="absolute left-2 top-2 rounded-full bg-ink px-2 py-0.5 text-[10px] text-paper">Couverture</span>}
                  <div className="absolute inset-x-0 bottom-0 flex justify-end gap-1 bg-gradient-to-t from-ink/70 to-transparent p-2 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                    {i > 0 && (
                      <button type="button" onClick={() => makeCover(p)} className="rounded-full bg-white/90 p-1.5 text-ink" aria-label="Définir comme couverture">
                        <Star className="size-3.5" />
                      </button>
                    )}
                    <button type="button" onClick={() => void removeExisting(p)} className="rounded-full bg-white/90 p-1.5 text-danger" aria-label="Supprimer la photo">
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </Reorder.Item>
              ))}
            </Reorder.Group>
          )}

          <ul className="flex flex-wrap gap-3">
            <AnimatePresence>
              {pendingFiles.map((p) => (
                <motion.li key={p.key} layout initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} className="relative size-36 overflow-hidden rounded-xl bg-ivory">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.preview} alt="" className="size-full object-cover" />
                  <span className="absolute left-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-[10px]">À envoyer</span>
                  <button
                    type="button"
                    onClick={() => setPendingFiles((f) => f.filter((x) => x.key !== p.key))}
                    className="absolute right-2 top-2 rounded-full bg-white/90 p-1 text-ink"
                    aria-label="Retirer cette photo"
                  >
                    <X className="size-3.5" />
                  </button>
                </motion.li>
              ))}
            </AnimatePresence>
            {photos.length + pendingFiles.length < MAX_PHOTOS && (
              <li>
                <button
                  type="button"
                  onClick={() => fileInput.current?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    addFiles(e.dataTransfer.files);
                  }}
                  className="flex size-36 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-mist text-sm text-stone transition-colors hover:border-ink hover:text-ink"
                >
                  <ImagePlus className="size-6" strokeWidth={1.5} aria-hidden />
                  Ajouter
                </button>
                <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple hidden onChange={(e) => {
                  addFiles(e.target.files);
                  e.target.value = "";
                }} />
              </li>
            )}
          </ul>
        </Section>
      </div>

      {/* Barre d'actions */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper/90 backdrop-blur-xl">
        <div className="container-page flex flex-wrap items-center justify-between gap-3 py-4">
          <div className="min-h-5 text-sm">
            <AnimatePresence mode="wait">
              {progress ? (
                <motion.span key="p" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="inline-flex items-center gap-2 text-stone">
                  <Loader2 className="size-4 animate-spin" aria-hidden /> {progress}
                </motion.span>
              ) : formError ? (
                <motion.span key="e" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="text-danger" role="alert">
                  {formError}
                </motion.span>
              ) : (
                <span className="text-stone">Les annonces sont vérifiées par notre équipe avant publication.</span>
              )}
            </AnimatePresence>
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="ghost" className="border border-line" onClick={() => void submit("draft")} loading={saving === "draft"} disabled={!!saving}>
              Enregistrer le brouillon
            </Button>
            <Button type="submit" loading={saving === "pending"} disabled={!!saving}>
              Soumettre à validation <ArrowRight className="size-4" aria-hidden />
            </Button>
          </div>
        </div>
      </div>
    </form>
  );
}

function Section({ n, title, children }: { n: string; title: string; children: React.ReactNode }) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "0px 0px -10% 0px" }}
      transition={{ duration: 0.7, ease: EASE_OUT }}
      className="grid gap-6 border-t border-line pt-8 lg:grid-cols-[220px_1fr]"
    >
      <div>
        <p className="text-xs tabular-nums text-mist">{n}</p>
        <h2 className="display mt-1 text-3xl">{title}</h2>
      </div>
      <div>{children}</div>
    </motion.section>
  );
}

function Choice({ label, value, options, onChange }: { label: string; value: string; options: { value: string; label: string }[]; onChange: (v: string) => void }) {
  return (
    <fieldset>
      <legend className="label">{label}</legend>
      <div className="flex rounded-full border border-line bg-white p-1">
        {options.map((o) => (
          <button
            type="button"
            key={o.value}
            aria-pressed={value === o.value}
            onClick={() => onChange(o.value)}
            className={cn("relative h-10 flex-1 rounded-full text-sm transition-colors", value === o.value ? "text-paper" : "text-graphite hover:text-ink")}
          >
            {value === o.value && <motion.span layoutId={`choice-${label}`} className="absolute inset-0 rounded-full bg-ink" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
            <span className="relative">{o.label}</span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}

interface AddressResult {
  label: string;
  address: string;
  city: string;
  postalCode: string;
  lat: number;
  lng: number;
}

/** Autocomplétion via le service public de géocodage de l'IGN (Géoplateforme, Base Adresse Nationale). */
function AddressSearch({ onSelect }: { onSelect: (a: AddressResult) => void }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<AddressResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (q.trim().length < 4) {
      setResults([]);
      return;
    }
    const ctrl = new AbortController();
    const t = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`https://data.geopf.fr/geocodage/search?q=${encodeURIComponent(q)}&limit=5&autocomplete=1&index=address`, { signal: ctrl.signal });
        if (!res.ok) throw new Error();
        const json = (await res.json()) as {
          features: { geometry: { coordinates: [number, number] }; properties: { label: string; name: string; postcode: string; city: string } }[];
        };
        setResults(
          json.features.map((f) => ({
            label: f.properties.label,
            address: f.properties.name,
            city: f.properties.city,
            postalCode: f.properties.postcode,
            lng: +f.geometry.coordinates[0].toFixed(6),
            lat: +f.geometry.coordinates[1].toFixed(6),
          })),
        );
        setFailed(false);
      } catch (e) {
        if ((e as Error).name !== "AbortError") setFailed(true);
      } finally {
        setLoading(false);
      }
    }, 300);
    return () => {
      ctrl.abort();
      window.clearTimeout(t);
    };
  }, [q]);

  return (
    <div className="relative">
      <label htmlFor="address-search" className="label">
        Rechercher l&apos;adresse
      </label>
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-stone" aria-hidden />
        <input id="address-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ex. 12 rue de la République, Lyon" className="field pl-10" autoComplete="off" />
        {loading && <Loader2 className="absolute right-4 top-1/2 size-4 -translate-y-1/2 animate-spin text-stone" aria-hidden />}
      </div>
      {failed && <p className="mt-1.5 text-[12px] text-mist">Service d&apos;adresses indisponible : saisissez l&apos;adresse et placez le repère sur la carte.</p>}
      <AnimatePresence>
        {results.length > 0 && (
          <motion.ul initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="absolute inset-x-0 top-full z-[600] mt-2 overflow-hidden rounded-xl border border-line bg-paper p-1.5 shadow-lift">
            {results.map((r) => (
              <li key={`${r.label}-${r.lat}`}>
                <button
                  type="button"
                  onClick={() => {
                    onSelect(r);
                    setQ(r.label);
                    setResults([]);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm hover:bg-ivory"
                >
                  <MapPin className="size-3.5 shrink-0 text-stone" aria-hidden /> {r.label}
                </button>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}

