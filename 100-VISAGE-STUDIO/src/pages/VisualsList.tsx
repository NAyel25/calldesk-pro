import { useState } from 'react'
import { Disc3, Megaphone, Plus } from 'lucide-react'
import { useStudio } from '../store/studio'
import type { VisualKind } from '../lib/types'
import { Button, EmptyState, PageHeader, Segmented } from '../components/ui'
import { NewVisualModal, VisualCard, useScoped } from '../components/shared'
import { FORMATS } from '../editor2d/templates'

export default function VisualsList({ kind }: { kind: VisualKind }) {
  const all = useScoped(useStudio((s) => s.visuals)).filter((v) => v.kind === kind)
  const [open, setOpen] = useState(false)
  const [group, setGroup] = useState('all')
  const groups = Array.from(new Set(FORMATS.filter((f) => f.kind === kind).map((f) => f.group)))
  const list = group === 'all' ? all : all.filter((v) => FORMATS.find((f) => f.id === v.format)?.group === group)
  const cover = kind === 'cover'
  return (
    <div>
      <PageHeader eyebrow="Musique" title={cover ? 'Music Cover Designer' : 'Promotion Studio'}
        subtitle={cover ? 'Pochettes de singles, EP et albums : éditeur graphique à calques, import d’images, typographies, effets et export HD 3000×3000.' : 'Visuels Instagram, TikTok, YouTube Shorts, teasers et annonces de sorties — reliés aux artistes et au calendrier.'}
        actions={<Button variant="primary" onClick={() => setOpen(true)}><Plus size={15} /> {cover ? 'Nouvelle pochette' : 'Nouveau visuel'}</Button>} />
      {!cover && groups.length > 1 && <Segmented className="mb-6 w-fit" value={group} onChange={setGroup} options={[{ value: 'all', label: 'Tous' }, ...groups.map((g) => ({ value: g, label: g }))]} />}
      {list.length ? (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">{list.map((v) => <VisualCard key={v.id} v={v} />)}</div>
      ) : (
        <EmptyState icon={cover ? <Disc3 size={36} /> : <Megaphone size={36} />} title={cover ? 'Aucune pochette' : 'Aucun visuel'} text="Partez d’un modèle : il reprend automatiquement l’identité de l’artiste et les infos de la sortie." action={<Button variant="primary" onClick={() => setOpen(true)}>Commencer</Button>} />
      )}
      {open && <NewVisualModal open kind={kind} onClose={() => setOpen(false)} />}
    </div>
  )
}
