import { lazy, Suspense } from 'react'
import { HashRouter, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import Dashboard from './pages/Dashboard'
import NewProject from './pages/NewProject'
import Catalog from './pages/Catalog'
import Creations from './pages/Creations'
import Collections from './pages/Collections'
import ExportPage from './pages/ExportPage'
import Management from './pages/Management'
import Artists from './pages/Artists'
import ArtistDashboard from './pages/ArtistDashboard'
import VisualsList from './pages/VisualsList'
import Merch from './pages/Merch'
import Releases from './pages/Releases'
import Account from './pages/Account'
import AtelierIndex from './pages/AtelierIndex'

const Atelier = lazy(() => import('./pages/Atelier'))
const VisualEditor = lazy(() => import('./pages/VisualEditor'))

const Loading = () => <div className="flex h-full items-center justify-center text-sm text-ink-400">Chargement du moteur…</div>

export default function App() {
  return (
    <HashRouter>
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Dashboard />} />
            <Route path="nouveau" element={<NewProject />} />
            <Route path="catalogue" element={<Catalog />} />
            <Route path="atelier" element={<AtelierIndex />} />
            <Route path="atelier/:id" element={<Atelier />} />
            <Route path="creations" element={<Creations />} />
            <Route path="collections" element={<Collections />} />
            <Route path="export" element={<ExportPage />} />
            <Route path="management" element={<Management />} />
            <Route path="artistes" element={<Artists />} />
            <Route path="artistes/:id" element={<ArtistDashboard />} />
            <Route path="pochettes" element={<VisualsList kind="cover" />} />
            <Route path="pochettes/:id" element={<VisualEditor kind="cover" />} />
            <Route path="promo" element={<VisualsList kind="promo" />} />
            <Route path="promo/:id" element={<VisualEditor kind="promo" />} />
            <Route path="merch" element={<Merch />} />
            <Route path="sorties" element={<Releases />} />
            <Route path="compte" element={<Account />} />
          </Route>
        </Routes>
      </Suspense>
    </HashRouter>
  )
}
