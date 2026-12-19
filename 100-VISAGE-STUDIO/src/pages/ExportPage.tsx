import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Box, Download, FileJson, Upload, Image as ImageIcon, FileText } from 'lucide-react'
import { useStudio } from '../store/studio'
import { Button, FileButton, PageHeader, Panel, Segmented, toast } from '../components/ui'
import { ArtistMark, GarmentIcon } from '../components/brand'
import { useScoped } from '../components/shared'
import { getGarment } from '../three/garments'
import { getFormat } from '../editor2d/templates'
import { docToDataURL } from '../editor2d/render'
import { downloadBlob, downloadDataURL, slugify } from '../lib/util'
import type { Workspace } from '../lib/types'

export default function ExportPage() {
  const nav = useNavigate()
  const [tab, setTab] = useState<'garments' | 'visuals' | 'backup'>('garments')
  const { artists, exportWorkspace, importWorkspace } = useStudio()
  const projects = useScoped(useStudio((s) => s.projects))
  const visuals = useScoped(useStudio((s) => s.visuals))
  const [busy, setBusy] = useState<string | null>(null)

  const exportVisual = async (id: string) => {
    const v = visuals.find((x) => x.id === id)!
    setBusy(id)
    downloadDataURL(await docToDataURL(v.doc, 1), `${slugify(v.name)}-${v.doc.width}x${v.doc.height}.png`)
    setBusy(null)
  }
  return (
    <div>
      <PageHeader eyebrow="Studio" title="Exportation" subtitle="Images HD, mockups, vues techniques, fiches textiles, modèles 3D GLB, visuels réseaux et sauvegardes." />
      <Segmented className="mb-6 w-fit" value={tab} onChange={setTab} options={[{ value: 'garments', label: 'Vêtements 3D' }, { value: 'visuals', label: 'Pochettes & promo' }, { value: 'backup', label: 'Sauvegarde' }]} />
      {tab === 'garments' && (
        <div className="space-y-2">
          {projects.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center gap-4 rounded-xl border border-ink-700 bg-ink-850 p-3">
              <div className="flex h-16 w-14 items-center justify-center overflow-hidden rounded-lg bg-ink-800">{p.thumbnail ? <img src={p.thumbnail} className="h-full w-full object-cover" /> : <GarmentIcon id={p.design.garment} className="h-8 w-8" />}</div>
              <div className="min-w-0 flex-1">
                <div className="font-semibold">{p.name}</div>
                <div className="text-xs text-ink-400">{getGarment(p.design.garment).name} · {artists.find((a) => a.id === p.artistId)?.name ?? 'Sans artiste'}</div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <Button size="sm" variant="subtle" onClick={() => nav(`/atelier/${p.id}?export=1`)}><ImageIcon size={14} /> Images HD & vues</Button>
                <Button size="sm" variant="subtle" onClick={() => nav(`/atelier/${p.id}?export=1`)}><FileText size={14} /> Fiche technique</Button>
                <Button size="sm" variant="subtle" onClick={() => nav(`/atelier/${p.id}?export=1`)}><Box size={14} /> GLB</Button>
              </div>
            </div>
          ))}
          <p className="pt-2 text-xs text-ink-400">Les exports 3D sont rendus par le moteur de l’Atelier : le panneau d’exportation s’ouvre directement sur le projet.</p>
        </div>
      )}
      {tab === 'visuals' && (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4 xl:grid-cols-6">
          {visuals.map((v) => (
            <div key={v.id} className="overflow-hidden rounded-xl border border-ink-700 bg-ink-850">
              <div className="checker flex aspect-square items-center justify-center p-3">{v.thumbnail && <img src={v.thumbnail} className="max-h-full max-w-full" />}</div>
              <div className="space-y-2 p-3">
                <div className="flex items-center gap-2"><ArtistMark artist={artists.find((a) => a.id === v.artistId)} size={22} /><span className="truncate text-xs font-semibold">{v.name}</span></div>
                <div className="text-[10px] text-ink-400">{getFormat(v.format).label}</div>
                <Button size="sm" variant="subtle" className="w-full" disabled={busy === v.id} onClick={() => exportVisual(v.id)}><Download size={13} /> {busy === v.id ? 'Rendu…' : 'PNG HD'}</Button>
              </div>
            </div>
          ))}
          {!visuals.length && <p className="text-sm text-ink-400">Aucun visuel. Créez une pochette ou un visuel promo.</p>}
        </div>
      )}
      {tab === 'backup' && (
        <Panel title="Sauvegarde de l’espace de travail">
          <p className="mb-4 text-sm text-ink-300">Exporte artistes, vêtements, collections, visuels et calendrier dans un fichier JSON (images incluses). Connectez-vous dans « Compte » pour une sauvegarde automatique sur le serveur.</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" onClick={() => downloadBlob(new Blob([JSON.stringify(exportWorkspace())], { type: 'application/json' }), `100-visage-studio-${new Date().toISOString().slice(0, 10)}.json`)}><FileJson size={15} /> Exporter la sauvegarde</Button>
            <FileButton accept="application/json,.json" onFile={async (f) => {
              try {
                const w = JSON.parse(await f.text()) as Workspace
                if (!Array.isArray(w.artists) || !Array.isArray(w.projects)) throw new Error()
                if (confirm('Remplacer l’espace de travail actuel par cette sauvegarde ?')) { importWorkspace(w); toast('Sauvegarde restaurée') }
              } catch { toast('Fichier de sauvegarde invalide') }
            }}><Upload size={15} /> Restaurer</FileButton>
          </div>
        </Panel>
      )}
    </div>
  )
}
