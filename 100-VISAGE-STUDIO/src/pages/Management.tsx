import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AlertTriangle, CalendarPlus, Disc3, Megaphone, Shirt, ArrowRight, Plus, CheckCircle2 } from 'lucide-react'
import { useStudio } from '../store/studio'
import { Button, PageHeader, Panel, Stat, Badge } from '../components/ui'
import { ArtistMark } from '../components/brand'
import { NewVisualModal, RELEASE_STATUS, ReleaseModal, ReleaseRow, TYPE_COLOR, typeLabel } from '../components/shared'
import { daysUntil, formatDate } from '../lib/util'
import type { ID, Release } from '../lib/types'

export default function Management() {
  const nav = useNavigate()
  const { artists, projects, visuals, releases, collections, addArtist, setActiveArtist } = useStudio()
  const [rel, setRel] = useState<Release | 'new' | null>(null)
  const [relDefaults, setRelDefaults] = useState<{ artistId?: ID }>({})
  const [newVis, setNewVis] = useState<{ kind: 'cover' | 'promo'; artistId?: ID; releaseId?: ID } | null>(null)
  const upcoming = releases.filter((r) => daysUntil(r.date) >= 0).sort((a, b) => a.date.localeCompare(b.date))

  // points d'attention automatiques
  const alerts: { text: string; action: () => void; label: string }[] = []
  for (const r of upcoming) {
    const d = daysUntil(r.date)
    const a = artists.find((x) => x.id === r.artistId)
    if (['single', 'ep', 'album'].includes(r.type) && !r.coverId && d <= 30) alerts.push({ text: `${a?.name ?? '—'} · « ${r.title} » sort dans ${d} j sans pochette`, label: 'Créer la pochette', action: () => setNewVis({ kind: 'cover', artistId: r.artistId, releaseId: r.id }) })
    if (d <= 14 && !visuals.some((v) => v.kind === 'promo' && v.releaseId === r.id)) alerts.push({ text: `${a?.name ?? '—'} · aucun visuel promo pour « ${r.title} » (J-${d})`, label: 'Créer un visuel', action: () => setNewVis({ kind: 'promo', artistId: r.artistId, releaseId: r.id }) })
    if (r.status === 'idea' && d <= 21) alerts.push({ text: `« ${r.title} » est encore au stade d’idée à J-${d}`, label: 'Planifier', action: () => setRel(r) })
  }
  for (const c of collections) if (!projects.some((p) => p.collectionId === c.id)) alerts.push({ text: `La collection « ${c.name} » ne contient aucune pièce`, label: 'Ajouter une pièce', action: () => nav(`/nouveau?collection=${c.id}${c.artistId ? '&artist=' + c.artistId : ''}`) })

  // frise des 60 prochains jours
  const horizon = 60
  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Musique" title="Management" subtitle="Pilotez tous vos artistes depuis un seul tableau de bord : sorties, visuels, merch et points d’attention." actions={<>
        <Button onClick={() => { const id = addArtist({}); nav(`/artistes/${id}?tab=identity`) }}><Plus size={15} /> Artiste</Button>
        <Button variant="primary" onClick={() => { setRelDefaults({}); setRel('new') }}><CalendarPlus size={15} /> Planifier une sortie</Button>
      </>} />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Artistes gérés" value={artists.length} sub={artists.map((a) => a.name).join(' · ')} />
        <Stat label="Sorties à venir" value={upcoming.length} sub={upcoming[0] ? `${upcoming[0].title} — ${formatDate(upcoming[0].date)}` : '—'} />
        <Stat label="Pièces merch" value={projects.filter((p) => p.artistId).length} sub={`${collections.length} collections`} />
        <Stat label="Visuels produits" value={visuals.length} sub={`${visuals.filter((v) => v.kind === 'cover').length} pochettes · ${visuals.filter((v) => v.kind === 'promo').length} promo`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {artists.map((a) => {
          const ar = releases.filter((r) => r.artistId === a.id)
          const next = ar.filter((r) => daysUntil(r.date) >= 0).sort((x, y) => x.date.localeCompare(y.date))[0]
          const counts = RELEASE_STATUS.map((s) => ({ ...s, n: ar.filter((r) => r.status === s.value).length }))
          return (
            <div key={a.id} className="grain relative overflow-hidden rounded-2xl border border-ink-700 p-5" style={{ background: `linear-gradient(135deg, ${a.colors[0]}ee, #0b0b0b 70%)` }}>
              <div className="relative flex items-start gap-4">
                <ArtistMark artist={a} size={72} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-2xl font-extrabold">{a.name}</h2>
                    {a.genre && <Badge>{a.genre}</Badge>}
                  </div>
                  <div className="mt-0.5 text-xs text-ink-300">{projects.filter((p) => p.artistId === a.id).length} pièces · {visuals.filter((v) => v.artistId === a.id).length} visuels · {ar.length} sorties</div>
                  {next ? (
                    <div className="mt-3 flex items-center gap-3 rounded-lg border border-ink-600/70 bg-black/40 px-3 py-2">
                      <div className="text-center"><div className="font-display text-2xl font-extrabold leading-none">J-{daysUntil(next.date)}</div></div>
                      <div className="min-w-0 text-xs"><div className="truncate font-semibold">{next.title}</div><div className="text-ink-300">{typeLabel(next.type)} · {formatDate(next.date)}</div></div>
                    </div>
                  ) : <div className="mt-3 text-xs text-ink-400">Aucune sortie planifiée.</div>}
                  <div className="mt-3 flex h-1.5 overflow-hidden rounded-full bg-ink-700">
                    {counts.filter((c) => c.n).map((c) => <div key={c.value} title={`${c.label} : ${c.n}`} style={{ flex: c.n, background: { default: '#5c5c5c', blue: '#38bdf8', amber: '#f59e0b', green: '#10b981', light: '#f2f2f0' }[c.tone] }} />)}
                  </div>
                </div>
              </div>
              <div className="relative mt-4 flex flex-wrap gap-1.5">
                <Button size="sm" variant="primary" onClick={() => nav(`/artistes/${a.id}`)}>Espace artiste <ArrowRight size={13} /></Button>
                <Button size="sm" variant="subtle" onClick={() => { setRelDefaults({ artistId: a.id }); setRel('new') }}><CalendarPlus size={13} /> Sortie</Button>
                <Button size="sm" variant="subtle" onClick={() => setNewVis({ kind: 'cover', artistId: a.id })}><Disc3 size={13} /> Pochette</Button>
                <Button size="sm" variant="subtle" onClick={() => setNewVis({ kind: 'promo', artistId: a.id })}><Megaphone size={13} /> Promo</Button>
                <Button size="sm" variant="subtle" onClick={() => { setActiveArtist(a.id); nav('/merch') }}><Shirt size={13} /> Merch</Button>
              </div>
            </div>
          )
        })}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_420px]">
        <Panel title={`Frise des ${horizon} prochains jours`}>
          <div className="relative h-[172px]">
            <div className="absolute inset-x-0 top-[78px] h-px bg-ink-600" />
            {Array.from({ length: 9 }, (_, i) => i * (horizon / 8)).map((d) => (
              <div key={d} className="absolute top-[78px] -translate-x-1/2 pt-2 text-[10px] text-ink-500" style={{ left: `${(d / horizon) * 100}%` }}>
                <div className="absolute -top-1 left-1/2 h-2 w-px bg-ink-600" />
                {d === 0 ? "Auj." : formatDate(new Date(Date.now() + d * 86400000).toISOString().slice(0, 10), { day: 'numeric', month: 'short' })}
              </div>
            ))}
            {(() => {
              // répartition sur 4 lignes pour éviter les chevauchements
              const lanes: number[] = [-1, -1, -1, -1]
              return upcoming.filter((r) => daysUntil(r.date) <= horizon).map((r) => {
                const pos = daysUntil(r.date) / horizon
                let lane = lanes.findIndex((last) => pos - last > 0.24)
                if (lane < 0) lane = lanes.indexOf(Math.min(...lanes))
                lanes[lane] = pos
                return { r, pos, lane }
              })
            })().map(({ r, pos, lane }) => {
              const a = artists.find((x) => x.id === r.artistId)
              return (
                <button key={r.id} onClick={() => setRel(r)} className={pos > 0.8 ? 'absolute -translate-x-full text-left' : pos < 0.1 ? 'absolute text-left' : 'absolute -translate-x-1/2 text-left'} style={{ left: `${pos * 100}%`, top: [2, 36, 104, 138][lane] }}>
                  <div className="whitespace-nowrap rounded-md border border-ink-600 bg-ink-800 px-2 py-1 text-[11px] hover:border-ink-300">
                    <span className="mr-1 inline-block h-2 w-2 rounded-full" style={{ background: TYPE_COLOR[r.type] }} />
                    <b>{a?.name}</b> · {r.title}
                  </div>
                </button>
              )
            })}
          </div>
        </Panel>
        <Panel title="Points d’attention">
          {alerts.length ? (
            <div className="space-y-2">
              {alerts.slice(0, 8).map((al, i) => (
                <div key={i} className="flex items-start gap-3 rounded-lg border border-amber-900/40 bg-amber-950/20 p-3">
                  <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-400" />
                  <div className="flex-1 text-xs text-ink-100">{al.text}</div>
                  <button onClick={al.action} className="shrink-0 text-xs font-semibold text-white underline">{al.label}</button>
                </div>
              ))}
            </div>
          ) : <div className="flex items-center gap-2 text-sm text-emerald-300"><CheckCircle2 size={16} /> Tout est en ordre.</div>}
        </Panel>
      </div>

      <Panel title="Toutes les sorties à venir" actions={<Link to="/sorties" className="text-xs text-ink-300 hover:text-white">Calendrier complet</Link>}>
        <div className="-mx-2 grid gap-x-6 md:grid-cols-2">{upcoming.map((r) => <ReleaseRow key={r.id} r={r} onEdit={setRel} />)}</div>
      </Panel>

      {rel && <ReleaseModal key={rel === 'new' ? 'new' : rel.id} release={rel} defaults={relDefaults} onClose={() => setRel(null)} />}
      {newVis && <NewVisualModal open kind={newVis.kind} defaults={newVis} onClose={() => setNewVis(null)} />}
    </div>
  )
}
