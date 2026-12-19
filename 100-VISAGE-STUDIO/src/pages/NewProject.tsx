import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useStudio } from '../store/studio'
import { GARMENTS, CATEGORIES, getGarment } from '../three/garments'
import { Button, Field, PageHeader, Segmented, Select, TextInput, cx } from '../components/ui'
import { GarmentIcon } from '../components/brand'
import type { MannequinKind } from '../lib/types'

export default function NewProject() {
  const [params] = useSearchParams()
  const nav = useNavigate()
  const { artists, collections, createProject, activeArtistId } = useStudio()
  const [garment, setGarment] = useState(params.get('g') ?? 'hoodie')
  const [mannequin, setMannequin] = useState<MannequinKind>('male')
  const [artistId, setArtistId] = useState(params.get('artist') ?? activeArtistId ?? '')
  const [collectionId, setCollectionId] = useState(params.get('collection') ?? '')
  const [name, setName] = useState('')
  const g = getGarment(garment)
  const artist = artists.find((a) => a.id === artistId)

  const create = () => {
    const id = createProject({ name: name || `${artist ? artist.name + ' — ' : ''}${g.name}`, garment, mannequin, artistId: artistId || undefined, collectionId: collectionId || undefined })
    nav(`/atelier/${id}`)
  }
  return (
    <div>
      <PageHeader eyebrow="Studio" title="Nouveau projet" subtitle="Choisissez un patronage, un mannequin et rattachez la pièce à un artiste ou une collection." />
      <div className="grid gap-8 xl:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          {CATEGORIES.map((cat) => (
            <div key={cat}>
              <div className="mb-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-ink-400">{cat}</div>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
                {GARMENTS.filter((x) => x.category === cat).map((x) => (
                  <button key={x.id} onClick={() => setGarment(x.id)} className={cx('flex items-center gap-4 rounded-xl border p-4 text-left transition-colors', garment === x.id ? 'border-ink-50 bg-ink-800' : 'border-ink-700 bg-ink-850 hover:border-ink-500')}>
                    <GarmentIcon id={x.id} className="h-12 w-12 shrink-0" />
                    <div>
                      <div className="text-sm font-semibold">{x.name}</div>
                      <div className="text-[11px] leading-snug text-ink-400">{x.description}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="h-fit space-y-4 rounded-xl border border-ink-700 bg-ink-850 p-5 xl:sticky xl:top-4">
          <div className="flex items-center gap-4">
            <GarmentIcon id={g.id} className="h-16 w-16" />
            <div>
              <div className="font-display text-xl font-bold">{g.name}</div>
              <div className="text-xs text-ink-400">{g.techName} · {g.zones.length} zones</div>
            </div>
          </div>
          <Field label="Nom du projet"><TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder={`${artist ? artist.name + ' — ' : ''}${g.name}`} /></Field>
          <Field label="Mannequin"><Segmented value={mannequin} onChange={setMannequin} options={[{ value: 'male', label: 'Homme' }, { value: 'female', label: 'Femme' }]} /></Field>
          <Field label="Artiste"><Select value={artistId} onChange={setArtistId} options={[{ value: '', label: 'Sans artiste' }, ...artists.map((a) => ({ value: a.id, label: a.name }))]} /></Field>
          <Field label="Collection"><Select value={collectionId} onChange={setCollectionId} options={[{ value: '', label: 'Sans collection' }, ...collections.filter((c) => !artistId || c.artistId === artistId).map((c) => ({ value: c.id, label: c.name }))]} /></Field>
          <Button variant="primary" size="lg" className="w-full" onClick={create}>Ouvrir dans l’Atelier 3D</Button>
        </div>
      </div>
    </div>
  )
}
