import { Link, useNavigate } from 'react-router-dom'
import { Plus, Users } from 'lucide-react'
import { useStudio } from '../store/studio'
import { Button, EmptyState, PageHeader, Badge } from '../components/ui'
import { ArtistMark } from '../components/brand'
import { fontFamily } from '../lib/fonts'

export default function Artists() {
  const nav = useNavigate()
  const { artists, projects, visuals, releases, addArtist } = useStudio()
  return (
    <div>
      <PageHeader eyebrow="Musique" title="Artist Studio" subtitle="Identités visuelles, logos, biographies et photos des artistes — partagées avec tous les modules." actions={<Button variant="primary" onClick={() => { const id = addArtist({}); nav(`/artistes/${id}?tab=identity`) }}><Plus size={15} /> Nouvel artiste</Button>} />
      {!artists.length && <EmptyState icon={<Users size={32} />} title="Aucun artiste" />}
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {artists.map((a) => (
          <Link key={a.id} to={`/artistes/${a.id}`} className="group overflow-hidden rounded-2xl border border-ink-700 bg-ink-850 transition-all hover:-translate-y-0.5 hover:border-ink-400">
            <div className="grain relative flex h-48 items-end overflow-hidden p-5" style={{ background: a.photos[0] ? undefined : `radial-gradient(circle at 70% 20%, ${a.colors[2] ?? '#333'}55, ${a.colors[0]} 70%)` }}>
              {a.photos[0] && <img src={a.photos[0]} className="absolute inset-0 h-full w-full object-cover opacity-60 grayscale transition-all group-hover:grayscale-0" />}
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent" />
              <div className="relative text-5xl" style={{ fontFamily: fontFamily(a.font), color: a.colors[1] ?? '#fff' }}>{a.name}</div>
            </div>
            <div className="flex items-center gap-3 p-4">
              <ArtistMark artist={a} size={36} />
              <div className="min-w-0 flex-1">
                <div className="flex gap-1">{a.genre && <Badge>{a.genre}</Badge>}{a.label && <Badge>{a.label}</Badge>}</div>
                <div className="mt-1 text-[11px] text-ink-400">{projects.filter((p) => p.artistId === a.id).length} merch · {visuals.filter((v) => v.artistId === a.id).length} visuels · {releases.filter((r) => r.artistId === a.id).length} sorties</div>
              </div>
              <div className="flex gap-1">{a.colors.map((c, i) => <span key={i} className="h-4 w-4 rounded-full border border-ink-600" style={{ background: c }} />)}</div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  )
}
