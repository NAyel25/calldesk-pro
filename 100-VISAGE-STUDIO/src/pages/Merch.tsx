import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Layers3 } from 'lucide-react'
import { useStudio } from '../store/studio'
import type { Artist } from '../lib/types'
import { Button, PageHeader, Panel, Select, Segmented, toast } from '../components/ui'
import { ArtistMark, GarmentIcon } from '../components/brand'
import { ProjectCard } from '../components/shared'
import { getGarment } from '../three/garments'
import { artistDesign } from '../lib/merch'
import { CollectionModal } from './Collections'

const MERCH = ['balaclava', 'jersey', 'hoodie', 'tshirt', 'jacket', 'jogging', 'beanie', 'bucket', 'gaiter', 'set']

/** Création express d'une pièce aux couleurs de l'artiste */
export function MerchQuickCreate({ artist }: { artist: Artist }) {
  const nav = useNavigate()
  const { collections, createProject } = useStudio()
  const cols = collections.filter((c) => c.artistId === artist.id)
  const [col, setCol] = useState(cols[0]?.id ?? '')
  const [mannequin, setMannequin] = useState<'male' | 'female'>('male')
  const create = (gid: string) => {
    const id = createProject({ name: `${artist.name} — ${getGarment(gid).name}`, garment: gid, mannequin, artistId: artist.id, collectionId: col || undefined, design: artistDesign(artist, gid, mannequin) })
    toast(`Pièce créée aux couleurs de ${artist.name}`)
    nav(`/atelier/${id}`)
  }
  return (
    <Panel title={`Créer du merch ${artist.name}`} actions={<div className="flex items-center gap-2">
      <Segmented value={mannequin} onChange={setMannequin} options={[{ value: 'male', label: 'H' }, { value: 'female', label: 'F' }]} />
      <Select className="h-8 w-48 py-1 text-xs" value={col} onChange={setCol} options={[{ value: '', label: 'Sans collection' }, ...cols.map((c) => ({ value: c.id, label: c.name }))]} />
    </div>}>
      <div className="grid grid-cols-5 gap-2 md:grid-cols-10">
        {MERCH.map((g) => (
          <button key={g} onClick={() => create(g)} className="group flex flex-col items-center gap-1.5 rounded-xl border border-ink-700 p-3 transition-colors hover:border-ink-300" style={{ background: `linear-gradient(160deg, ${artist.colors[0]}, #0b0b0b)` }}>
            <GarmentIcon id={g} className="h-10 w-10" />
            <span className="text-center text-[10px] text-ink-200 group-hover:text-white">{getGarment(g).name}</span>
          </button>
        ))}
      </div>
      <p className="mt-3 text-xs text-ink-400">Palette, police, logo et emplacements de marquage repris automatiquement depuis l’Artist Studio.</p>
    </Panel>
  )
}

export default function Merch() {
  const { artists, projects, collections, activeArtistId } = useStudio()
  const [newCol, setNewCol] = useState(false)
  const shown = activeArtistId ? artists.filter((a) => a.id === activeArtistId) : artists
  return (
    <div>
      <PageHeader eyebrow="Musique" title="Artist Merch" subtitle="Collections de vêtements 3D par artiste : cagoules, maillots, sweats, vestes et accessoires." actions={<Button onClick={() => setNewCol(true)}><Layers3 size={15} /> Nouvelle collection</Button>} />
      <div className="space-y-10">
        {shown.map((a) => {
          const ap = projects.filter((p) => p.artistId === a.id)
          const cols = collections.filter((c) => c.artistId === a.id)
          return (
            <section key={a.id} className="space-y-4">
              <div className="flex items-center gap-3">
                <ArtistMark artist={a} size={44} />
                <div>
                  <h2 className="font-display text-2xl font-extrabold">{a.name}</h2>
                  <div className="text-xs text-ink-400">{ap.length} pièces · {cols.length} collections</div>
                </div>
              </div>
              <MerchQuickCreate artist={a} />
              {cols.map((c) => {
                const items = ap.filter((p) => p.collectionId === c.id)
                return (
                  <div key={c.id}>
                    <div className="mb-2 flex items-center gap-2 text-sm font-semibold">{c.name}<span className="text-xs font-normal text-ink-400">{c.season}</span></div>
                    {items.length ? <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">{items.map((p) => <ProjectCard key={p.id} p={p} />)}</div> : <p className="text-xs text-ink-400">Collection vide.</p>}
                  </div>
                )
              })}
              {ap.some((p) => !p.collectionId) && (
                <div>
                  <div className="mb-2 text-sm font-semibold">Hors collection</div>
                  <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">{ap.filter((p) => !p.collectionId).map((p) => <ProjectCard key={p.id} p={p} />)}</div>
                </div>
              )}
            </section>
          )
        })}
      </div>
      {newCol && <CollectionModal col="new" onClose={() => setNewCol(false)} />}
      {!shown.length && <Button onClick={() => setNewCol(true)}><Plus size={14} /> Créer</Button>}
    </div>
  )
}
