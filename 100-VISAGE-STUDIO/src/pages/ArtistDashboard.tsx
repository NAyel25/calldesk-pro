import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { CalendarPlus, Disc3, Megaphone, Plus, Trash2, Upload, X, AtSign, PlayCircle, Music2, Shirt, Image as ImageIcon } from 'lucide-react'
import { useStudio } from '../store/studio'
import { Button, ColorField, EmptyState, Field, FileButton, PageHeader, Panel, Segmented, TextArea, TextInput, cx, toast } from '../components/ui'
import { ArtistMark } from '../components/brand'
import { FONTS, fontFamily } from '../lib/fonts'
import { NewVisualModal, ProjectCard, ReleaseModal, ReleaseRow, VisualCard } from '../components/shared'
import { importImage, daysUntil } from '../lib/util'
import type { Release } from '../lib/types'
import { MerchQuickCreate } from './Merch'

type Tab = 'overview' | 'identity' | 'photos' | 'visuals' | 'merch' | 'calendar'

export default function ArtistDashboard() {
  const { id = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const nav = useNavigate()
  const tab = (params.get('tab') as Tab) ?? 'overview'
  const setTab = (t: Tab) => setParams({ tab: t })
  const artist = useStudio((s) => s.artists.find((a) => a.id === id))
  const { projects, visuals, releases, collections, updateArtist, removeArtist } = useStudio()
  const [rel, setRel] = useState<Release | 'new' | null>(null)
  const [newVis, setNewVis] = useState<'cover' | 'promo' | null>(null)
  if (!artist) return <EmptyState title="Artiste introuvable" action={<Button onClick={() => nav('/artistes')}>Retour</Button>} />

  const ap = projects.filter((p) => p.artistId === id)
  const av = visuals.filter((v) => v.artistId === id)
  const ar = releases.filter((r) => r.artistId === id).sort((a, b) => a.date.localeCompare(b.date))
  const upcoming = ar.filter((r) => daysUntil(r.date) >= 0)
  const up = (p: Parameters<typeof updateArtist>[1]) => updateArtist(id, p)

  return (
    <div>
      <div className="grain relative mb-8 overflow-hidden rounded-2xl border border-ink-700" style={{ background: `linear-gradient(120deg, ${artist.colors[0]}, #0b0b0b 65%)` }}>
        {artist.photos[0] && <img src={artist.photos[0]} className="absolute inset-y-0 right-0 h-full w-1/2 object-cover opacity-50 [mask-image:linear-gradient(to_left,black,transparent)]" />}
        <div className="relative flex flex-wrap items-end gap-6 p-8">
          <ArtistMark artist={artist} size={110} />
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-semibold uppercase tracking-[0.3em] text-ink-300">Espace artiste{artist.genre ? ' · ' + artist.genre : ''}</div>
            <div className="mt-1 text-6xl leading-none" style={{ fontFamily: fontFamily(artist.font), color: artist.colors[1] }}>{artist.name}</div>
            <p className="mt-3 line-clamp-2 max-w-2xl text-sm text-ink-200">{artist.bio}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" onClick={() => setRel('new')}><CalendarPlus size={15} /> Sortie</Button>
            <Button onClick={() => setNewVis('cover')}><Disc3 size={15} /> Pochette</Button>
            <Button onClick={() => setNewVis('promo')}><Megaphone size={15} /> Promo</Button>
          </div>
        </div>
      </div>

      <Segmented className="mb-6 w-full max-w-3xl" value={tab} onChange={setTab} options={[
        { value: 'overview', label: 'Vue d’ensemble' }, { value: 'identity', label: 'Identité' }, { value: 'photos', label: 'Photos' },
        { value: 'visuals', label: `Visuels (${av.length})` }, { value: 'merch', label: `Merch (${ap.length})` }, { value: 'calendar', label: `Calendrier (${ar.length})` },
      ]} />

      {tab === 'overview' && (
        <div className="grid gap-6 xl:grid-cols-[1fr_400px]">
          <div className="space-y-6">
            <Panel title="Derniers visuels" actions={<button className="text-xs text-ink-300" onClick={() => setTab('visuals')}>Tout voir</button>}>
              {av.length ? <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{av.slice(0, 4).map((v) => <VisualCard key={v.id} v={v} />)}</div> : <p className="text-sm text-ink-400">Aucun visuel pour l’instant.</p>}
            </Panel>
            <Panel title="Merch" actions={<button className="text-xs text-ink-300" onClick={() => setTab('merch')}>Tout voir</button>}>
              {ap.length ? <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{ap.slice(0, 4).map((p) => <ProjectCard key={p.id} p={p} />)}</div> : <p className="text-sm text-ink-400">Aucune pièce.</p>}
            </Panel>
          </div>
          <div className="space-y-6">
            <Panel title="Prochaines sorties">{upcoming.length ? <div className="-mx-2">{upcoming.map((r) => <ReleaseRow key={r.id} r={r} onEdit={setRel} />)}</div> : <p className="text-sm text-ink-400">Rien de planifié.</p>}</Panel>
            <Panel title="Identité">
              <div className="flex gap-2">{artist.colors.map((c, i) => <div key={i} className="flex-1"><div className="h-12 rounded-lg border border-ink-600" style={{ background: c }} /><div className="mt-1 font-mono text-[10px] text-ink-400">{c.toUpperCase()}</div></div>)}</div>
              <div className="mt-3 text-sm text-ink-300">Police : <span style={{ fontFamily: fontFamily(artist.font) }} className="text-lg text-white">{FONTS.find((f) => f.id === artist.font)?.label}</span></div>
              <div className="mt-2 flex gap-3 text-xs text-ink-300">
                {artist.socials.instagram && <span className="flex items-center gap-1"><AtSign size={12} /> {artist.socials.instagram}</span>}
                {artist.socials.tiktok && <span className="flex items-center gap-1"><Music2 size={12} /> {artist.socials.tiktok}</span>}
                {artist.socials.youtube && <span className="flex items-center gap-1"><PlayCircle size={12} /> {artist.socials.youtube}</span>}
              </div>
            </Panel>
          </div>
        </div>
      )}

      {tab === 'identity' && (
        <div className="grid gap-6 xl:grid-cols-2">
          <Panel title="Profil">
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <Field label="Nom d’artiste"><TextInput value={artist.name} onChange={(e) => up({ name: e.target.value })} /></Field>
                <Field label="Genre"><TextInput value={artist.genre} onChange={(e) => up({ genre: e.target.value })} placeholder="Rap, drill, R&B…" /></Field>
              </div>
              <Field label="Label / structure"><TextInput value={artist.label ?? ''} onChange={(e) => up({ label: e.target.value })} /></Field>
              <Field label="Biographie"><TextArea value={artist.bio} onChange={(e) => up({ bio: e.target.value })} className="min-h-[160px]" /></Field>
              <div className="grid grid-cols-3 gap-3">
                <Field label="Instagram"><TextInput value={artist.socials.instagram ?? ''} onChange={(e) => up({ socials: { ...artist.socials, instagram: e.target.value } })} placeholder="@compte" /></Field>
                <Field label="TikTok"><TextInput value={artist.socials.tiktok ?? ''} onChange={(e) => up({ socials: { ...artist.socials, tiktok: e.target.value } })} placeholder="@compte" /></Field>
                <Field label="YouTube"><TextInput value={artist.socials.youtube ?? ''} onChange={(e) => up({ socials: { ...artist.socials, youtube: e.target.value } })} placeholder="@chaîne" /></Field>
              </div>
            </div>
          </Panel>
          <div className="space-y-6">
            <Panel title="Logo">
              <div className="flex items-center gap-5">
                <div className="checker flex h-32 w-32 items-center justify-center rounded-xl border border-ink-600">{artist.logo ? <img src={artist.logo} className="max-h-full max-w-full p-2" /> : <ArtistMark artist={artist} size={110} />}</div>
                <div className="space-y-2">
                  <FileButton accept="image/png,image/svg+xml,image/jpeg" onFile={async (f) => { up({ logo: await importImage(f, 1600) }); toast('Logo enregistré — disponible dans tous les modules') }}><Upload size={14} /> Importer (PNG, SVG, JPG)</FileButton>
                  {artist.logo && <Button variant="ghost" size="sm" onClick={() => up({ logo: undefined })}>Retirer le logo</Button>}
                  <p className="max-w-xs text-xs text-ink-400">Sans logo, le nom est utilisé dans la police d’identité (pochettes, merch, promo).</p>
                </div>
              </div>
            </Panel>
            <Panel title="Palette">
              <div className="space-y-4">
                {artist.colors.map((c, i) => (
                  <div key={i} className="flex items-end gap-2">
                    <div className="flex-1"><ColorField label={['Principale', 'Contraste', 'Accent', 'Couleur 4', 'Couleur 5'][i]} value={c} onChange={(v) => up({ colors: artist.colors.map((x, j) => (j === i ? v : x)) })} swatches={[]} /></div>
                    {artist.colors.length > 2 && <Button size="sm" variant="ghost" onClick={() => up({ colors: artist.colors.filter((_, j) => j !== i) })}><X size={14} /></Button>}
                  </div>
                ))}
                {artist.colors.length < 5 && <Button size="sm" variant="subtle" onClick={() => up({ colors: [...artist.colors, '#7a7a7a'] })}><Plus size={14} /> Couleur</Button>}
              </div>
            </Panel>
            <Panel title="Police d’identité">
              <div className="grid grid-cols-2 gap-2">
                {FONTS.map((f) => <button key={f.id} onClick={() => up({ font: f.id })} className={cx('rounded-lg border px-3 py-2 text-left text-xl', artist.font === f.id ? 'border-ink-50 bg-ink-800' : 'border-ink-700 hover:border-ink-500')} style={{ fontFamily: f.family }}>{artist.name}</button>)}
              </div>
            </Panel>
            <Button variant="danger" onClick={() => { if (confirm(`Supprimer ${artist.name} ? Ses créations sont conservées sans artiste.`)) { removeArtist(id); nav('/artistes') } }}><Trash2 size={14} /> Supprimer l’artiste</Button>
          </div>
        </div>
      )}

      {tab === 'photos' && (
        <Panel title="Photos presse & shooting" actions={<FileButton size="sm" variant="primary" multiple accept="image/*" onFile={async (f) => { const src = await importImage(f, 2400); useStudio.getState().updateArtist(id, { photos: [...(useStudio.getState().artists.find((a) => a.id === id)?.photos ?? []), src] }) }}><Upload size={14} /> Ajouter</FileButton>}>
          {artist.photos.length ? (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
              {artist.photos.map((p, i) => (
                <div key={i} className="group relative aspect-[4/5] overflow-hidden rounded-xl border border-ink-700">
                  <img src={p} className="h-full w-full object-cover" />
                  <div className="absolute inset-x-0 bottom-0 flex gap-1 bg-black/70 p-2 opacity-0 transition-opacity group-hover:opacity-100">
                    {i > 0 && <button className="text-[10px] underline" onClick={() => up({ photos: [p, ...artist.photos.filter((_, j) => j !== i)] })}>Photo principale</button>}
                    <button className="ml-auto text-red-300" onClick={() => up({ photos: artist.photos.filter((_, j) => j !== i) })}><Trash2 size={13} /></button>
                  </div>
                  {i === 0 && <span className="absolute left-2 top-2 rounded bg-ink-50 px-1.5 py-0.5 text-[9px] font-bold text-ink-900">PRINCIPALE</span>}
                </div>
              ))}
            </div>
          ) : <EmptyState icon={<ImageIcon size={28} />} title="Aucune photo" text="Les photos sont proposées automatiquement dans les modèles de pochettes et de visuels promo." />}
        </Panel>
      )}

      {tab === 'visuals' && (
        <div className="space-y-6">
          {(['cover', 'promo'] as const).map((k) => (
            <Panel key={k} title={k === 'cover' ? 'Pochettes' : 'Visuels promo'} actions={<Button size="sm" variant="subtle" onClick={() => setNewVis(k)}><Plus size={13} /> Nouveau</Button>}>
              {av.filter((v) => v.kind === k).length ? <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">{av.filter((v) => v.kind === k).map((v) => <VisualCard key={v.id} v={v} />)}</div> : <p className="text-sm text-ink-400">Rien pour l’instant.</p>}
            </Panel>
          ))}
        </div>
      )}

      {tab === 'merch' && (
        <div className="space-y-6">
          <MerchQuickCreate artist={artist} />
          {collections.filter((c) => c.artistId === id).map((c) => (
            <Panel key={c.id} title={c.name}>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">{ap.filter((p) => p.collectionId === c.id).map((p) => <ProjectCard key={p.id} p={p} />)}</div>
            </Panel>
          ))}
          {ap.some((p) => !p.collectionId) && <Panel title="Hors collection"><div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">{ap.filter((p) => !p.collectionId).map((p) => <ProjectCard key={p.id} p={p} />)}</div></Panel>}
          {!ap.length && <EmptyState icon={<Shirt size={28} />} title="Aucune pièce merch" />}
        </div>
      )}

      {tab === 'calendar' && (
        <Panel title="Calendrier de l’artiste" actions={<Button size="sm" variant="primary" onClick={() => setRel('new')}><Plus size={13} /> Sortie</Button>}>
          {ar.length ? <div className="-mx-2">{ar.map((r) => <ReleaseRow key={r.id} r={r} onEdit={setRel} />)}</div> : <p className="text-sm text-ink-400">Aucune sortie.</p>}
        </Panel>
      )}

      {rel && <ReleaseModal key={rel === 'new' ? 'new' : rel.id} release={rel} defaults={{ artistId: id }} onClose={() => setRel(null)} />}
      {newVis && <NewVisualModal open kind={newVis} defaults={{ artistId: id }} onClose={() => setNewVis(null)} />}
    </div>
  )
}
