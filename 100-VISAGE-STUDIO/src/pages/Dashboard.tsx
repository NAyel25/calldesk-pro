import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Box, Disc3, Megaphone, PlusSquare, ShoppingBag, CalendarDays } from 'lucide-react'
import { useStudio } from '../store/studio'
import { Button, Panel, Stat, EmptyState } from '../components/ui'
import { ArtistMark, GarmentIcon, LogoMark } from '../components/brand'
import { ProjectCard, ReleaseRow, useScoped } from '../components/shared'
import { daysUntil } from '../lib/util'

export default function Dashboard() {
  const nav = useNavigate()
  const { artists, collections, visuals, activeArtistId } = useStudio()
  const allProjects = useStudio((s) => s.projects)
  const allReleases = useStudio((s) => s.releases)
  const projects = useScoped(allProjects)
  const releases = useScoped(allReleases)
  const vis = useScoped(visuals)
  const upcoming = releases.filter((r) => daysUntil(r.date) >= 0).sort((a, b) => a.date.localeCompare(b.date))
  const active = artists.find((a) => a.id === activeArtistId)

  return (
    <div className="space-y-8">
      <div className="grain relative overflow-hidden rounded-2xl border border-ink-700 bg-[radial-gradient(ellipse_at_top_right,#262626,#0b0b0b_60%)] p-8 md:p-10">
        <LogoMark size={260} className="absolute -right-10 -top-10 text-ink-800/60" />
        <div className="relative">
          <div className="text-[11px] font-semibold uppercase tracking-[0.3em] text-ink-400">{active ? `Espace ${active.name}` : 'Tableau de bord'}</div>
          <h1 className="mt-3 max-w-2xl font-display text-4xl font-extrabold leading-[1.05] tracking-tight md:text-5xl">Concevez, habillez et lancez vos drops.</h1>
          <p className="mt-3 max-w-xl text-sm text-ink-300">Atelier 3D textile, pochettes, visuels réseaux et calendrier des sorties — un seul studio pour l’univers 100 VISAGE.</p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Button variant="primary" size="lg" onClick={() => nav('/nouveau')}><PlusSquare size={16} /> Nouveau vêtement 3D</Button>
            <Button size="lg" onClick={() => nav('/pochettes')}><Disc3 size={16} /> Créer une pochette</Button>
            <Button size="lg" variant="ghost" onClick={() => nav('/promo')}><Megaphone size={16} /> Visuel promo</Button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="Créations 3D" value={projects.length} />
        <Stat label="Collections" value={activeArtistId ? collections.filter((c) => c.artistId === activeArtistId).length : collections.length} />
        <Stat label="Visuels" value={vis.length} />
        <Stat label="Sorties à venir" value={upcoming.length} sub={upcoming[0] ? `Prochaine : ${upcoming[0].title}` : undefined} />
        <Stat label="Artistes" value={artists.length} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <Panel title="Créations récentes" actions={<Link to="/creations" className="flex items-center gap-1 text-xs text-ink-300 hover:text-white">Tout voir <ArrowRight size={12} /></Link>}>
          {projects.length ? (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
              {[...projects].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 8).map((p) => <ProjectCard key={p.id} p={p} />)}
            </div>
          ) : (
            <EmptyState icon={<Box size={32} />} title="Aucune création" text="Démarrez depuis le catalogue." action={<Button variant="primary" onClick={() => nav('/catalogue')}>Ouvrir le catalogue</Button>} />
          )}
        </Panel>
        <div className="space-y-6">
          <Panel title="Calendrier des sorties" actions={<Link to="/sorties" className="flex items-center gap-1 text-xs text-ink-300 hover:text-white"><CalendarDays size={12} /> Ouvrir</Link>}>
            {upcoming.length ? <div className="-mx-2">{upcoming.slice(0, 5).map((r) => <ReleaseRow key={r.id} r={r} onEdit={() => nav('/sorties')} />)}</div> : <p className="text-sm text-ink-400">Rien de planifié.</p>}
          </Panel>
          <Panel title="Artistes" actions={<Link to="/management" className="text-xs text-ink-300 hover:text-white">Management</Link>}>
            <div className="space-y-2">
              {artists.map((a) => (
                <Link key={a.id} to={`/artistes/${a.id}`} className="flex items-center gap-3 rounded-lg p-2 hover:bg-ink-800">
                  <ArtistMark artist={a} size={40} />
                  <div className="flex-1">
                    <div className="text-sm font-semibold">{a.name}</div>
                    <div className="text-[11px] text-ink-400">{allProjects.filter((p) => p.artistId === a.id).length} pièces merch · {allReleases.filter((r) => r.artistId === a.id).length} sorties</div>
                  </div>
                  <ShoppingBag size={14} className="text-ink-400" />
                </Link>
              ))}
            </div>
          </Panel>
        </div>
      </div>

      <Panel title="Démarrage rapide — catalogue">
        <div className="grid grid-cols-3 gap-2 md:grid-cols-6 xl:grid-cols-11">
          {['hoodie', 'tshirt', 'jersey', 'jacket', 'jogging', 'shorts', 'balaclava', 'beanie', 'bucket', 'gaiter', 'set'].map((g) => (
            <button key={g} onClick={() => nav(`/nouveau?g=${g}`)} className="flex aspect-square flex-col items-center justify-center rounded-xl border border-ink-700 text-ink-300 transition-colors hover:border-ink-400 hover:text-white">
              <GarmentIcon id={g} className="h-10 w-10" />
            </button>
          ))}
        </div>
      </Panel>
    </div>
  )
}
