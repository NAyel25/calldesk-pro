import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Box, Plus, Search } from 'lucide-react'
import { useStudio } from '../store/studio'
import { Button, EmptyState, PageHeader, Select, TextInput } from '../components/ui'
import { ProjectCard, useScoped } from '../components/shared'
import { GARMENTS } from '../three/garments'

export default function Creations() {
  const nav = useNavigate()
  const all = useScoped(useStudio((s) => s.projects))
  const collections = useStudio((s) => s.collections)
  const [q, setQ] = useState('')
  const [type, setType] = useState('')
  const [col, setCol] = useState('')
  const [sort, setSort] = useState<'recent' | 'name'>('recent')
  const list = useMemo(() => all
    .filter((p) => (!q || p.name.toLowerCase().includes(q.toLowerCase())) && (!type || p.design.garment === type) && (!col || p.collectionId === col))
    .sort((a, b) => (sort === 'recent' ? b.updatedAt - a.updatedAt : a.name.localeCompare(b.name))), [all, q, type, col, sort])
  return (
    <div>
      <PageHeader eyebrow="Studio" title="Mes créations" subtitle={`${all.length} vêtements 3D`} actions={<Button variant="primary" onClick={() => nav('/nouveau')}><Plus size={15} /> Nouveau</Button>} />
      <div className="mb-6 flex flex-wrap gap-2">
        <div className="relative w-64"><Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" /><TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher…" className="pl-9" /></div>
        <Select className="w-48" value={type} onChange={setType} options={[{ value: '', label: 'Tous les types' }, ...GARMENTS.map((g) => ({ value: g.id, label: g.name }))]} />
        <Select className="w-56" value={col} onChange={setCol} options={[{ value: '', label: 'Toutes les collections' }, ...collections.map((c) => ({ value: c.id, label: c.name }))]} />
        <Select className="w-40" value={sort} onChange={setSort} options={[{ value: 'recent', label: 'Plus récents' }, { value: 'name', label: 'Nom A→Z' }]} />
      </div>
      {list.length ? (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">{list.map((p) => <ProjectCard key={p.id} p={p} />)}</div>
      ) : (
        <EmptyState icon={<Box size={32} />} title="Aucune création trouvée" action={<Button variant="primary" onClick={() => nav('/nouveau')}>Créer un vêtement</Button>} />
      )}
    </div>
  )
}
