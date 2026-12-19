import { useNavigate } from 'react-router-dom'
import { GARMENTS, CATEGORIES } from '../three/garments'
import { TEXTILES } from '../lib/textiles'
import { PageHeader, Badge, Panel } from '../components/ui'
import { GarmentIcon } from '../components/brand'

export default function Catalog() {
  const nav = useNavigate()
  return (
    <div>
      <PageHeader eyebrow="Studio" title="Catalogue de vêtements" subtitle="Patronages 3D ajustés aux mannequins homme et femme, avec UV mapping, zones de couleur, coutures et emplacements de marquage." />
      <div className="space-y-10">
        {CATEGORIES.map((cat) => (
          <section key={cat}>
            <h2 className="mb-4 font-display text-xl font-bold">{cat}</h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {GARMENTS.filter((g) => g.category === cat).map((g) => (
                <button key={g.id} onClick={() => nav(`/nouveau?g=${g.id}`)} className="group flex gap-5 rounded-2xl border border-ink-700 bg-ink-850 p-5 text-left transition-all hover:-translate-y-0.5 hover:border-ink-400">
                  <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-xl bg-ink-900 text-ink-200 group-hover:text-white"><GarmentIcon id={g.id} className="h-16 w-16" /></div>
                  <div className="min-w-0">
                    <div className="font-display text-lg font-bold">{g.name}</div>
                    <div className="text-xs text-ink-400">{g.techName}</div>
                    <p className="mt-2 text-sm text-ink-300">{g.description}</p>
                    <div className="mt-3 flex flex-wrap gap-1">
                      {g.zones.slice(0, 5).map((z) => <Badge key={z.id}>{z.label}</Badge>)}
                      {g.variants && <Badge tone="light">{g.variants.length} variantes</Badge>}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </section>
        ))}
        <Panel title="Bibliothèque textile">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            {TEXTILES.map((t) => (
              <div key={t.id} className="rounded-lg border border-ink-700 p-3">
                <div className="text-sm font-semibold">{t.label}</div>
                <div className="text-[11px] text-ink-400">{t.composition}</div>
                <div className="mt-1 font-mono text-[10px] text-ink-300">{t.gsm} g/m²</div>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  )
}
