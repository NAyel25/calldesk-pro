import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Copy, Trash2, MoreHorizontal, Disc3 } from 'lucide-react'
import type { ID, Project, Release, ReleaseStatus, ReleaseType, Visual, VisualKind } from '../lib/types'
import { useStudio } from '../store/studio'
import { getGarment } from '../three/garments'
import { ArtistMark, GarmentIcon } from './brand'
import { Badge, Button, Field, Modal, Select, TextArea, TextInput, cx, toast } from './ui'
import { daysUntil, formatDate, timeAgo, todayISO } from '../lib/util'
import { FORMATS, getFormat, templatesFor } from '../editor2d/templates'

export const RELEASE_TYPES: { value: ReleaseType; label: string }[] = [
  { value: 'single', label: 'Single' }, { value: 'ep', label: 'EP' }, { value: 'album', label: 'Album' }, { value: 'clip', label: 'Clip' },
  { value: 'teaser', label: 'Teaser' }, { value: 'campaign', label: 'Campagne promo' }, { value: 'live', label: 'Concert / live' }, { value: 'merch', label: 'Drop merch' },
]
export const RELEASE_STATUS: { value: ReleaseStatus; label: string; tone: 'default' | 'blue' | 'amber' | 'green' | 'light' }[] = [
  { value: 'idea', label: 'Idée', tone: 'default' }, { value: 'planned', label: 'Planifié', tone: 'blue' }, { value: 'production', label: 'En production', tone: 'amber' },
  { value: 'ready', label: 'Prêt', tone: 'green' }, { value: 'released', label: 'Sorti', tone: 'light' },
]
export const typeLabel = (t: ReleaseType) => RELEASE_TYPES.find((x) => x.value === t)?.label ?? t
export const TYPE_COLOR: Record<ReleaseType, string> = { single: '#f2f2f0', ep: '#a8a8a8', album: '#ffffff', clip: '#c1121f', teaser: '#7a7a7a', campaign: '#f7c548', live: '#1f6feb', merch: '#0f766e' }

export function StatusBadge({ s }: { s: ReleaseStatus }) {
  const st = RELEASE_STATUS.find((x) => x.value === s)!
  return <Badge tone={st.tone}>{st.label}</Badge>
}

/** filtre selon l'artiste actif de la barre supérieure */
export function useScoped<T extends { artistId?: ID }>(items: T[]) {
  const active = useStudio((s) => s.activeArtistId)
  return active ? items.filter((i) => i.artistId === active) : items
}

export function ProjectCard({ p }: { p: Project }) {
  const { artists, duplicateProject, removeProject, collections } = useStudio()
  const nav = useNavigate()
  const g = getGarment(p.design.garment)
  const artist = artists.find((a) => a.id === p.artistId)
  const [menu, setMenu] = useState(false)
  return (
    <div className="group relative overflow-hidden rounded-xl border border-ink-700 bg-ink-850 transition-colors hover:border-ink-500">
      <Link to={`/atelier/${p.id}`} className="block">
        <div className="relative aspect-[4/5] bg-gradient-to-b from-ink-750 to-ink-900">
          {p.thumbnail ? <img src={p.thumbnail} className="h-full w-full object-cover" /> : <GarmentIcon id={g.id} className="absolute inset-0 m-auto h-24 w-24 text-ink-500" />}
          <div className="absolute left-2 top-2"><Badge>{g.name}</Badge></div>
        </div>
        <div className="flex items-center gap-2.5 p-3">
          <ArtistMark artist={artist} size={28} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold">{p.name}</div>
            <div className="truncate text-[11px] text-ink-400">{collections.find((c) => c.id === p.collectionId)?.name ?? 'Sans collection'} · {timeAgo(p.updatedAt)}</div>
          </div>
        </div>
      </Link>
      <button onClick={() => setMenu(!menu)} className="absolute right-2 top-2 rounded-md bg-ink-900/80 p-1.5 text-ink-200 opacity-0 transition-opacity group-hover:opacity-100" aria-label="Actions"><MoreHorizontal size={14} /></button>
      {menu && (
        <div className="absolute right-2 top-10 z-10 w-40 rounded-lg border border-ink-600 bg-ink-800 p-1 text-xs shadow-xl" onMouseLeave={() => setMenu(false)}>
          <button className="flex w-full items-center gap-2 rounded px-2 py-1.5 hover:bg-ink-700" onClick={() => { const n = duplicateProject(p.id); setMenu(false); if (n) { toast('Vêtement dupliqué'); nav('/atelier/' + n) } }}><Copy size={13} /> Dupliquer</button>
          <button className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-red-300 hover:bg-ink-700" onClick={() => { if (confirm(`Supprimer « ${p.name} » ?`)) removeProject(p.id); setMenu(false) }}><Trash2 size={13} /> Supprimer</button>
        </div>
      )}
    </div>
  )
}

export function VisualCard({ v }: { v: Visual }) {
  const { artists, removeVisual, duplicateVisual } = useStudio()
  const nav = useNavigate()
  const f = getFormat(v.format)
  const artist = artists.find((a) => a.id === v.artistId)
  const base = v.kind === 'cover' ? '/pochettes' : '/promo'
  return (
    <div className="group overflow-hidden rounded-xl border border-ink-700 bg-ink-850 hover:border-ink-500">
      <Link to={`${base}/${v.id}`} className="checker flex aspect-square items-center justify-center p-3">
        {v.thumbnail ? <img src={v.thumbnail} className="max-h-full max-w-full shadow-lg" /> : <Disc3 className="text-ink-500" size={48} />}
      </Link>
      <div className="flex items-center gap-2.5 p-3">
        <ArtistMark artist={artist} size={26} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold">{v.name}</div>
          <div className="truncate text-[11px] text-ink-400">{f.group} · {f.label}</div>
        </div>
        <div className="flex opacity-0 transition-opacity group-hover:opacity-100">
          <button className="rounded p-1 text-ink-300 hover:text-white" title="Dupliquer" onClick={() => { const n = duplicateVisual(v.id); if (n) nav(`${base}/${n}`) }}><Copy size={13} /></button>
          <button className="rounded p-1 text-ink-300 hover:text-red-300" title="Supprimer" onClick={() => confirm('Supprimer ce visuel ?') && removeVisual(v.id)}><Trash2 size={13} /></button>
        </div>
      </div>
    </div>
  )
}

export function ReleaseRow({ r, onEdit }: { r: Release; onEdit?: (r: Release) => void }) {
  const { artists, visuals } = useStudio()
  const a = artists.find((x) => x.id === r.artistId)
  const cover = visuals.find((v) => v.id === r.coverId)
  const d = daysUntil(r.date)
  return (
    <button onClick={() => onEdit?.(r)} className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-ink-800">
      <div className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-lg border border-ink-600 bg-ink-900">
        <span className="text-[9px] uppercase text-ink-400">{formatDate(r.date, { month: 'short' })}</span>
        <span className="font-display text-base font-bold leading-none">{formatDate(r.date, { day: 'numeric' })}</span>
      </div>
      {cover?.thumbnail && <img src={cover.thumbnail} className="h-11 w-11 rounded-md object-cover" />}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: TYPE_COLOR[r.type] }} />
          <span className="truncate text-sm font-semibold">{r.title}</span>
        </div>
        <div className="truncate text-[11px] text-ink-400">{a?.name ?? 'Sans artiste'} · {typeLabel(r.type)} · {d === 0 ? "aujourd'hui" : d > 0 ? `dans ${d} j` : `il y a ${-d} j`}</div>
      </div>
      <StatusBadge s={r.status} />
    </button>
  )
}

export function ReleaseModal({ release, onClose, defaults }: { release: Release | null | 'new'; onClose: () => void; defaults?: Partial<Release> }) {
  const { artists, collections, visuals, addRelease, updateRelease, removeRelease, activeArtistId } = useStudio()
  const isNew = release === 'new'
  const [f, setF] = useState<Partial<Release>>(() => (release && release !== 'new' ? { ...release } : { title: '', type: 'single', status: 'planned', date: todayISO(), notes: '', artistId: activeArtistId ?? artists[0]?.id, ...defaults }))
  if (!release) return null
  const save = () => {
    if (!f.title?.trim()) return toast('Donnez un titre à la sortie')
    if (isNew) addRelease(f)
    else updateRelease(release.id, f)
    toast(isNew ? 'Sortie ajoutée au calendrier' : 'Sortie mise à jour')
    onClose()
  }
  const covers = visuals.filter((v) => v.kind === 'cover' && (!f.artistId || v.artistId === f.artistId))
  return (
    <Modal open onClose={onClose} title={isNew ? 'Nouvelle sortie' : 'Modifier la sortie'} footer={<>
      {!isNew && <Button variant="danger" className="mr-auto" onClick={() => { if (confirm('Supprimer cette sortie ?')) { removeRelease(release.id); onClose() } }}><Trash2 size={14} /> Supprimer</Button>}
      <Button variant="ghost" onClick={onClose}>Annuler</Button>
      <Button variant="primary" onClick={save}>Enregistrer</Button>
    </>}>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="md:col-span-2"><Field label="Titre"><TextInput autoFocus value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Nom du single, de l’album, du clip…" /></Field></div>
        <Field label="Artiste"><Select value={f.artistId ?? ''} onChange={(v) => setF({ ...f, artistId: v || undefined })} options={[{ value: '', label: '—' }, ...artists.map((a) => ({ value: a.id, label: a.name }))]} /></Field>
        <Field label="Type"><Select value={f.type ?? 'single'} onChange={(v) => setF({ ...f, type: v })} options={RELEASE_TYPES} /></Field>
        <Field label="Date"><TextInput type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        <Field label="Statut"><Select value={f.status ?? 'planned'} onChange={(v) => setF({ ...f, status: v })} options={RELEASE_STATUS.map((s) => ({ value: s.value, label: s.label }))} /></Field>
        <Field label="Pochette"><Select value={f.coverId ?? ''} onChange={(v) => setF({ ...f, coverId: v || undefined })} options={[{ value: '', label: 'Aucune' }, ...covers.map((c) => ({ value: c.id, label: c.name }))]} /></Field>
        <Field label="Collection merch liée"><Select value={f.collectionId ?? ''} onChange={(v) => setF({ ...f, collectionId: v || undefined })} options={[{ value: '', label: 'Aucune' }, ...collections.filter((c) => !f.artistId || c.artistId === f.artistId).map((c) => ({ value: c.id, label: c.name }))]} /></Field>
        <div className="md:col-span-2"><Field label="Notes / plan de campagne"><TextArea value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="Distribution, tournage, stories J-7, pré-save…" /></Field></div>
      </div>
    </Modal>
  )
}

/** Création d'un visuel (pochette ou promo) à partir d'un modèle, relié à l'artiste et à la sortie */
export function NewVisualModal({ kind, open, onClose, defaults }: { kind: VisualKind; open: boolean; onClose: () => void; defaults?: { artistId?: ID; releaseId?: ID; image?: string } }) {
  const { artists, releases, projects, addVisual, activeArtistId } = useStudio()
  const nav = useNavigate()
  const [artistId, setArtistId] = useState(defaults?.artistId ?? activeArtistId ?? artists[0]?.id ?? '')
  const [releaseId, setReleaseId] = useState(defaults?.releaseId ?? '')
  const [format, setFormat] = useState(kind === 'cover' ? 'cover' : 'ig-post')
  const [tpl, setTpl] = useState(kind === 'cover' ? 'minimal' : 'out-now')
  if (!open) return null
  const artist = artists.find((a) => a.id === artistId)
  const release = releases.find((r) => r.id === releaseId)
  const formats = FORMATS.filter((f) => f.kind === kind)
  const create = () => {
    const fmt = getFormat(format)
    const t = templatesFor(kind).find((x) => x.id === tpl)!
    const merch = projects.find((p) => p.thumbnail && p.artistId === artistId)?.thumbnail
    const image = defaults?.image ?? (tpl === 'merch-drop' ? merch : artist?.photos[0]) ?? undefined
    const doc = t.build({ artist, release, format: fmt, image })
    const name = `${artist?.name ?? 'Visuel'} — ${release?.title ?? t.label}`
    const id = addVisual({ kind, name, format, artistId: artistId || undefined, releaseId: releaseId || undefined, doc })
    onClose()
    nav(`${kind === 'cover' ? '/pochettes' : '/promo'}/${id}`)
  }
  return (
    <Modal open onClose={onClose} title={kind === 'cover' ? 'Nouvelle pochette' : 'Nouveau visuel promo'} width="max-w-2xl" footer={<><Button variant="ghost" onClick={onClose}>Annuler</Button><Button variant="primary" onClick={create}>Créer et ouvrir l’éditeur</Button></>}>
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Artiste"><Select value={artistId} onChange={setArtistId} options={[{ value: '', label: 'Sans artiste' }, ...artists.map((a) => ({ value: a.id, label: a.name }))]} /></Field>
        <Field label="Sortie liée"><Select value={releaseId} onChange={setReleaseId} options={[{ value: '', label: 'Aucune' }, ...releases.filter((r) => !artistId || r.artistId === artistId).map((r) => ({ value: r.id, label: `${r.title} (${typeLabel(r.type)})` }))]} /></Field>
        {kind === 'promo' && (
          <div className="md:col-span-2">
            <Field label="Format">
              <div className="grid grid-cols-2 gap-1.5 md:grid-cols-3">
                {formats.map((f) => (
                  <button key={f.id} onClick={() => setFormat(f.id)} className={cx('flex items-center gap-2 rounded-lg border p-2 text-left', format === f.id ? 'border-ink-50 bg-ink-800' : 'border-ink-700 hover:border-ink-500')}>
                    <span className="shrink-0 rounded-sm border border-ink-400" style={{ width: 18 * Math.min(1, f.width / f.height), height: 18 * Math.min(1, f.height / f.width) }} />
                    <span><span className="block text-xs font-medium">{f.label}</span><span className="text-[10px] text-ink-400">{f.group} · {f.width}×{f.height}</span></span>
                  </button>
                ))}
              </div>
            </Field>
          </div>
        )}
        <div className="md:col-span-2">
          <Field label="Modèle de départ">
            <div className="grid grid-cols-3 gap-1.5 md:grid-cols-4">
              {templatesFor(kind).map((t) => (
                <button key={t.id} onClick={() => setTpl(t.id)} className={cx('rounded-lg border px-2 py-3 text-xs font-medium', tpl === t.id ? 'border-ink-50 bg-ink-50 text-ink-900' : 'border-ink-700 text-ink-200 hover:border-ink-500')}>{t.label}</button>
              ))}
            </div>
          </Field>
          <p className="mt-2 text-xs text-ink-400">Le modèle reprend automatiquement le nom, la police, la palette et la première photo de l’artiste, ainsi que le titre et la date de la sortie.</p>
        </div>
      </div>
    </Modal>
  )
}
