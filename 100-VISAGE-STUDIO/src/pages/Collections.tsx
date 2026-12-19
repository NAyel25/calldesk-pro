import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Layers3, Plus, Pencil, Trash2, Download } from 'lucide-react'
import { useStudio } from '../store/studio'
import type { Collection } from '../lib/types'
import { Button, EmptyState, Field, Modal, PageHeader, Select, TextArea, TextInput, toast } from '../components/ui'
import { ArtistMark, GarmentIcon } from '../components/brand'
import { ReleaseRow, useScoped } from '../components/shared'
import { getGarment } from '../three/garments'
import { downloadDataURL, loadImage, slugify } from '../lib/util'
import { ensureFont } from '../lib/fonts'

export function CollectionModal({ col, onClose }: { col: Collection | 'new'; onClose: () => void }) {
  const { artists, addCollection, updateCollection, activeArtistId } = useStudio()
  const [f, setF] = useState<Partial<Collection>>(col === 'new' ? { name: '', season: '', description: '', artistId: activeArtistId ?? undefined } : { ...col })
  const save = () => {
    if (!f.name?.trim()) return toast('Nom requis')
    if (col === 'new') addCollection(f)
    else updateCollection(col.id, f)
    onClose()
  }
  return (
    <Modal open onClose={onClose} title={col === 'new' ? 'Nouvelle collection' : 'Modifier la collection'} footer={<><Button variant="ghost" onClick={onClose}>Annuler</Button><Button variant="primary" onClick={save}>Enregistrer</Button></>}>
      <div className="space-y-4">
        <Field label="Nom"><TextInput autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Drop 02 — Hiver" /></Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Artiste"><Select value={f.artistId ?? ''} onChange={(v) => setF({ ...f, artistId: v || undefined })} options={[{ value: '', label: '100 VISAGE (maison)' }, ...artists.map((a) => ({ value: a.id, label: a.name }))]} /></Field>
          <Field label="Saison / occasion"><TextInput value={f.season} onChange={(e) => setF({ ...f, season: e.target.value })} placeholder="Été, tournée, release party…" /></Field>
        </div>
        <Field label="Description"><TextArea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
      </div>
    </Modal>
  )
}

async function exportLookbook(c: Collection, items: { name: string; thumbnail?: string }[]) {
  await ensureFont('Anton')
  const cols = Math.min(4, Math.max(1, items.length))
  const rows = Math.ceil(items.length / cols)
  const cw = 600, ch = 750, pad = 60, head = 260
  const cv = document.createElement('canvas')
  cv.width = pad * 2 + cols * cw + (cols - 1) * 30
  cv.height = head + pad + rows * (ch + 90)
  const ctx = cv.getContext('2d')!
  ctx.fillStyle = '#0b0b0b'
  ctx.fillRect(0, 0, cv.width, cv.height)
  ctx.fillStyle = '#7a7a7a'
  ctx.font = '600 28px Inter'
  ctx.fillText('100 VISAGE STUDIO — LOOKBOOK', pad, 90)
  ctx.fillStyle = '#f2f2f0'
  ctx.font = '110px Anton'
  ctx.fillText(c.name.toUpperCase(), pad, 210)
  for (let i = 0; i < items.length; i++) {
    const x = pad + (i % cols) * (cw + 30), y = head + Math.floor(i / cols) * (ch + 90)
    ctx.fillStyle = '#141414'
    ctx.fillRect(x, y, cw, ch)
    if (items[i].thumbnail) ctx.drawImage(await loadImage(items[i].thumbnail!), x, y, cw, ch)
    ctx.fillStyle = '#d4d4d4'
    ctx.font = '600 26px Inter'
    ctx.fillText(items[i].name, x, y + ch + 44)
  }
  downloadDataURL(cv.toDataURL('image/png'), `lookbook-${slugify(c.name)}.png`)
}

export default function Collections() {
  const nav = useNavigate()
  const { artists, projects, releases, removeCollection } = useStudio()
  const cols = useScoped(useStudio((s) => s.collections))
  const [edit, setEdit] = useState<Collection | 'new' | null>(null)
  return (
    <div>
      <PageHeader eyebrow="Studio" title="Mes collections" subtitle="Regroupez les pièces par drop, saison ou tournée — chaque collection peut être rattachée à un artiste et à une sortie." actions={<Button variant="primary" onClick={() => setEdit('new')}><Plus size={15} /> Nouvelle collection</Button>} />
      {!cols.length && <EmptyState icon={<Layers3 size={32} />} title="Aucune collection" action={<Button variant="primary" onClick={() => setEdit('new')}>Créer une collection</Button>} />}
      <div className="space-y-6">
        {cols.map((c) => {
          const items = projects.filter((p) => p.collectionId === c.id)
          const rel = releases.filter((r) => r.collectionId === c.id)
          const artist = artists.find((a) => a.id === c.artistId)
          return (
            <section key={c.id} className="rounded-2xl border border-ink-700 bg-ink-850 p-5">
              <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-4">
                  <ArtistMark artist={artist} size={52} />
                  <div>
                    <div className="font-display text-2xl font-bold">{c.name}</div>
                    <div className="text-xs text-ink-400">{artist?.name ?? '100 VISAGE'}{c.season ? ' · ' + c.season : ''} · {items.length} pièce{items.length > 1 ? 's' : ''}</div>
                    {c.description && <p className="mt-1 max-w-xl text-sm text-ink-300">{c.description}</p>}
                  </div>
                </div>
                <div className="flex gap-1.5">
                  <Button size="sm" variant="subtle" onClick={() => nav(`/nouveau?collection=${c.id}${c.artistId ? '&artist=' + c.artistId : ''}`)}><Plus size={14} /> Pièce</Button>
                  <Button size="sm" variant="ghost" disabled={!items.length} onClick={() => exportLookbook(c, items)}><Download size={14} /> Lookbook</Button>
                  <Button size="sm" variant="ghost" onClick={() => setEdit(c)}><Pencil size={14} /></Button>
                  <Button size="sm" variant="ghost" onClick={() => confirm(`Supprimer la collection « ${c.name} » ? Les pièces sont conservées.`) && removeCollection(c.id)}><Trash2 size={14} /></Button>
                </div>
              </div>
              <div className="flex gap-3 overflow-x-auto pb-1">
                {items.map((p) => (
                  <Link key={p.id} to={`/atelier/${p.id}`} className="w-40 shrink-0 overflow-hidden rounded-xl border border-ink-700 hover:border-ink-400">
                    <div className="flex aspect-[4/5] items-center justify-center bg-ink-800">{p.thumbnail ? <img src={p.thumbnail} className="h-full w-full object-cover" /> : <GarmentIcon id={p.design.garment} className="h-14 w-14 text-ink-500" />}</div>
                    <div className="truncate px-2.5 py-2 text-xs font-medium">{p.name}<div className="text-[10px] text-ink-400">{getGarment(p.design.garment).name}</div></div>
                  </Link>
                ))}
                {!items.length && <p className="text-sm text-ink-400">Aucune pièce. Ajoutez-en depuis « Pièce » ou depuis l’Atelier (menu collection).</p>}
              </div>
              {rel.length > 0 && <div className="mt-4 border-t border-ink-700 pt-3"><div className="mb-1 text-[10px] uppercase tracking-[0.2em] text-ink-500">Sorties liées</div>{rel.map((r) => <ReleaseRow key={r.id} r={r} onEdit={() => nav('/sorties')} />)}</div>}
            </section>
          )
        })}
      </div>
      {edit && <CollectionModal col={edit} onClose={() => setEdit(null)} />}
    </div>
  )
}
