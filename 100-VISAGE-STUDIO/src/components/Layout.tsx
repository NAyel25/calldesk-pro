import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard, PlusSquare, Shirt, Box, FolderOpen, Layers3, Download, Users, Disc3, ShoppingBag, CalendarDays, Megaphone, Crown, Cloud, CloudOff, Loader2, UserCircle2,
} from 'lucide-react'
import { Logo, ArtistMark } from './brand'
import { cx, Toaster } from './ui'
import { useStudio } from '../store/studio'
import { useSync } from '../store/sync'

const STUDIO = [
  { to: '/', label: 'Tableau de bord', icon: LayoutDashboard, end: true },
  { to: '/nouveau', label: 'Nouveau projet', icon: PlusSquare },
  { to: '/catalogue', label: 'Catalogue', icon: Shirt },
  { to: '/atelier', label: 'Atelier 3D', icon: Box },
  { to: '/creations', label: 'Mes créations', icon: FolderOpen },
  { to: '/collections', label: 'Mes collections', icon: Layers3 },
  { to: '/export', label: 'Exportation', icon: Download },
]
const MUSIC = [
  { to: '/management', label: 'Management', icon: Crown },
  { to: '/artistes', label: 'Artist Studio', icon: Users },
  { to: '/pochettes', label: 'Cover Designer', icon: Disc3 },
  { to: '/merch', label: 'Artist Merch', icon: ShoppingBag },
  { to: '/sorties', label: 'Release Manager', icon: CalendarDays },
  { to: '/promo', label: 'Promotion Studio', icon: Megaphone },
]

function NavItem({ to, label, icon: Icon, end }: { to: string; label: string; icon: typeof Box; end?: boolean }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        cx('group flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors', isActive ? 'bg-ink-50 text-ink-900' : 'text-ink-300 hover:bg-ink-800 hover:text-white')
      }
    >
      <Icon size={16} strokeWidth={1.8} />
      {label}
    </NavLink>
  )
}

function SyncBadge() {
  const { status, user, serverAvailable } = useSync()
  const nav = useNavigate()
  const label = !user ? (serverAvailable ? 'Local — se connecter' : 'Mode local') : status === 'syncing' ? 'Synchronisation…' : status === 'error' ? 'Erreur de synchro' : status === 'offline' ? 'Serveur injoignable' : 'Synchronisé'
  const Icon = !user ? CloudOff : status === 'syncing' ? Loader2 : Cloud
  return (
    <button onClick={() => nav('/compte')} className="flex w-full items-center gap-2.5 rounded-lg border border-ink-700 px-3 py-2 text-left text-xs text-ink-300 hover:border-ink-500">
      {user ? <UserCircle2 size={16} /> : <Icon size={15} />}
      <div className="min-w-0 flex-1">
        <div className="truncate font-medium text-ink-100">{user?.name ?? 'Invité'}</div>
        <div className={cx('flex items-center gap-1 truncate', status === 'error' && 'text-red-300')}>
          {user && <Icon size={11} className={status === 'syncing' ? 'animate-spin' : ''} />}
          {label}
        </div>
      </div>
    </button>
  )
}

function ArtistSwitcher() {
  const { artists, activeArtistId, setActiveArtist } = useStudio()
  return (
    <div className="flex items-center gap-1.5 overflow-x-auto">
      <span className="mr-1 hidden text-[10px] font-semibold uppercase tracking-[0.2em] text-ink-400 md:inline">Artiste</span>
      <button onClick={() => setActiveArtist(null)} className={cx('h-8 rounded-full border px-3 text-xs font-medium transition-colors', !activeArtistId ? 'border-ink-50 bg-ink-50 text-ink-900' : 'border-ink-600 text-ink-300 hover:border-ink-400')}>
        Tous
      </button>
      {artists.map((a) => (
        <button key={a.id} onClick={() => setActiveArtist(a.id)} className={cx('flex h-8 items-center gap-2 rounded-full border pl-1 pr-3 text-xs font-semibold transition-colors', activeArtistId === a.id ? 'border-ink-50 bg-ink-50 text-ink-900' : 'border-ink-600 text-ink-200 hover:border-ink-400')}>
          <ArtistMark artist={a} size={24} className="rounded-full" />
          {a.name}
        </button>
      ))}
    </div>
  )
}

export default function Layout() {
  const loc = useLocation()
  const fullBleed = /^\/(atelier|pochettes|promo)\/.+/.test(loc.pathname)
  const hydrated = useStudio((s) => s.hydrated)
  return (
    <div className="flex h-full">
      <aside className="no-print hidden w-60 shrink-0 flex-col border-r border-ink-800 bg-ink-900 lg:flex">
        <div className="px-5 pb-6 pt-6">
          <Logo />
        </div>
        <nav className="flex-1 space-y-6 overflow-y-auto px-3">
          <div className="space-y-0.5">
            <div className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.28em] text-ink-500">Studio vêtements</div>
            {STUDIO.map((i) => <NavItem key={i.to} {...i} />)}
          </div>
          <div className="space-y-0.5">
            <div className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.28em] text-ink-500">Musique</div>
            {MUSIC.map((i) => <NavItem key={i.to} {...i} />)}
          </div>
        </nav>
        <div className="p-3"><SyncBadge /></div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print flex h-14 shrink-0 items-center justify-between gap-4 border-b border-ink-800 bg-ink-900/80 px-4 backdrop-blur lg:px-6">
          <div className="lg:hidden"><Logo compact /></div>
          <ArtistSwitcher />
          <MobileNav />
        </header>
        <main className={cx('min-h-0 flex-1', fullBleed ? 'overflow-hidden' : 'overflow-y-auto')}>
          {!hydrated ? (
            <div className="flex h-full items-center justify-center text-sm text-ink-400"><Loader2 className="mr-2 animate-spin" size={16} /> Chargement de l’espace de travail…</div>
          ) : fullBleed ? (
            <Outlet />
          ) : (
            <div className="mx-auto max-w-[1400px] px-4 py-8 lg:px-10"><Outlet /></div>
          )}
        </main>
      </div>
      <Toaster />
    </div>
  )
}

function MobileNav() {
  const nav = useNavigate()
  const loc = useLocation()
  return (
    <select className="rounded-md border border-ink-600 bg-ink-900 px-2 py-1 text-xs lg:hidden" value={loc.pathname} onChange={(e) => nav(e.target.value)}>
      {[...STUDIO, ...MUSIC, { to: '/compte', label: 'Compte' }].map((i) => <option key={i.to} value={i.to}>{i.label}</option>)}
    </select>
  )
}
