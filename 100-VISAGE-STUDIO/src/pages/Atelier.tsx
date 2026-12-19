import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft, Undo2, Redo2, Save, Copy, Download, Type, ImagePlus, Eye, EyeOff, Trash2, ChevronUp, ChevronDown, Crosshair, RotateCw, Box, Palette, Scissors, Layers, Sparkles, Upload, FileText, Camera, Image as ImageIcon,
} from 'lucide-react'
import { useStudio } from '../store/studio'
import { useEditor } from '../store/editor'
import type { DesignLayer, GarmentDesign, MaterialId, PatternId, StitchStyle, ZoneStyle } from '../lib/types'
import { GARMENTS, getGarment, CATEGORIES } from '../three/garments'
import { getBody } from '../three/body'
import { StudioCanvas, VIEW_LABELS, type StudioApi, type ViewName } from '../three/StudioCanvas'
import type { PickInfo } from '../three/GarmentModel'
import { buildColorTexture } from '../three/fabric'
import { decalTexture } from '../three/decalTexture'
import { PATTERNS, STITCHES, TEXTILES, textile } from '../lib/textiles'
import { FONTS } from '../lib/fonts'
import { Button, ColorField, Field, FileButton, IconButton, Modal, Section, Segmented, Select, Slider, TextArea, TextInput, Toggle, cx, toast } from '../components/ui'
import { GarmentIcon } from '../components/brand'
import { downloadBlob, downloadDataURL, importImage, readFileAsDataURL, slugify, uid } from '../lib/util'
import { buildMockupSheet, openHTML, techPackHTML } from '../lib/garmentExports'

type LeftTab = 'model' | 'zones' | 'seams'
const PI = Math.PI

// ---------------------------------------------------------------------------
// Aperçu des imprimés (bibliothèque de motifs)
// ---------------------------------------------------------------------------
const previewCache = new Map<string, string>()
function patternPreview(style: ZoneStyle) {
  const key = JSON.stringify([style.pattern, style.color, style.patternColor, style.patternScale])
  let url = previewCache.get(key)
  if (!url) {
    const t = buildColorTexture({ ...style, patternImage: undefined }, { style: 'none', color: '#000', hems: false }, { perimeter: 0.32, length: 0.32, full: false })
    url = (t.image as HTMLCanvasElement).toDataURL('image/jpeg', 0.8)
    t.dispose()
    previewCache.set(key, url)
  }
  return url
}

export default function Atelier() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const project = useStudio((s) => s.projects.find((p) => p.id === id))
  const { artists, collections, updateProject, duplicateProject } = useStudio()
  const { apply, undo, redo, past, future, open } = useEditor()
  const api = useRef<StudioApi | null>(null)

  const [tab, setTab] = useState<LeftTab>('zones')
  const [zone, setZoneRaw] = useState<string>('')
  const [flash, setFlash] = useState<string | undefined>()
  const flashTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const setZone = (z: string) => {
    setZoneRaw(z)
    setFlash(z)
    clearTimeout(flashTimer.current)
    flashTimer.current = setTimeout(() => setFlash(undefined), 700)
  }
  const [layerId, setLayerId] = useState<string | null>(null)
  const [placing, setPlacing] = useState(false)
  const [autoRotate, setAutoRotate] = useState(false)
  const [exportOpen, setExportOpen] = useState(params.get('export') === '1')

  useEffect(() => { open(id) }, [id, open])

  const design = project?.design
  const def = design ? getGarment(design.garment) : GARMENTS[0]
  const body = getBody(design?.mannequin ?? 'male')
  const placements = useMemo(() => def.placements(body), [def, body])
  const parts = useMemo(() => (design ? def.build(body, design).parts : []), // eslint-disable-next-line react-hooks/exhaustive-deps
    [def, body, design?.variant, design?.fit])
  const layer = design?.layers.find((l) => l.id === layerId) ?? null

  useEffect(() => {
    if (design && !design.zones[zone]) setZoneRaw(def.zones[0]?.id ?? '')
  }, [design, zone, def])

  // miniature automatique après modification
  const thumbTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const captureThumb = useCallback(() => {
    if (!api.current || !project) return
    try {
      const url = api.current.capture('threeQuarter', { width: 480, height: 600, background: '#141414' })
      updateProject(project.id, { thumbnail: url })
    } catch { /* contexte WebGL indisponible */ }
  }, [project, updateProject])
  useEffect(() => {
    clearTimeout(thumbTimer.current)
    thumbTimer.current = setTimeout(captureThumb, 2500)
    return () => clearTimeout(thumbTimer.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [design])

  // proportions réelles des marquages (utilisées par la fiche technique)
  useEffect(() => {
    if (!design) return
    let alive = true
    Promise.all(design.layers.map((l) => decalTexture(l).then((t) => [l.id, t.aspect] as const))).then((res) => {
      if (!alive) return
      const cur = useStudio.getState().projects.find((p) => p.id === id)?.design
      if (!cur) return
      const map = new Map(res)
      if (!cur.layers.some((l) => map.has(l.id) && Math.abs(l.aspect - map.get(l.id)!) > 0.005)) return
      useStudio.getState().setDesign(id, { ...cur, layers: cur.layers.map((l) => (map.has(l.id) ? { ...l, aspect: map.get(l.id)! } : l)) })
    })
    return () => { alive = false }
  }, [design?.layers, id]) // eslint-disable-line react-hooks/exhaustive-deps

  // raccourcis clavier
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo() }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo() }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && layerId) { apply((d) => ({ ...d, layers: d.layers.filter((l) => l.id !== layerId) })); setLayerId(null) }
      else if (e.key === '1') api.current?.setView('front')
      else if (e.key === '2') api.current?.setView('back')
      else if (e.key === '3') api.current?.setView('left')
      else if (e.key === '4') api.current?.setView('right')
      else if (e.key.toLowerCase() === 'p' && layerId) setPlacing((v) => !v)
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [undo, redo, apply, layerId])

  if (!project || !design) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 text-ink-300">
        Projet introuvable.
        <Button onClick={() => nav('/creations')}>Mes créations</Button>
      </div>
    )
  }

  const setZoneStyle = (z: string, patch: Partial<ZoneStyle>, merge?: string) => apply((d) => ({ ...d, zones: { ...d.zones, [z]: { ...d.zones[z], ...patch } } }), merge ? `zone:${z}:${merge}` : undefined)
  const setLayer = (lid: string, patch: Partial<DesignLayer>, merge?: string) => apply((d) => ({ ...d, layers: d.layers.map((l) => (l.id === lid ? { ...l, ...patch } : l)) }), merge ? `layer:${lid}:${merge}` : undefined)
  const setDesign = (patch: Partial<GarmentDesign>, merge?: string) => apply((d) => ({ ...d, ...patch }), merge)

  const firstPlacement = placements[0]
  const addLayer = (l: Partial<DesignLayer>) => {
    const nl: DesignLayer = {
      id: uid(), kind: 'text', name: 'Calque', part: firstPlacement.part, theta: firstPlacement.theta, y: firstPlacement.y, size: Math.max(firstPlacement.size, 0.12), rotation: 0, aspect: 1, visible: true, opacity: 1,
      text: 'TEXTE', font: 'Anton', color: '#f2f2f0', outline: '#000000', outlineWidth: 0, letterSpacing: 2, weight: 400, arc: 0, ...l,
    }
    apply((d) => ({ ...d, layers: [...d.layers, nl] }))
    setLayerId(nl.id)
  }
  const onImage = async (f: File) => {
    try {
      const src = await importImage(f, 2048)
      addLayer({ kind: 'image', name: f.name.replace(/\.[^.]+$/, ''), src, size: 0.16 })
      toast('Logo importé — cliquez « Placer » puis sur le vêtement')
    } catch { toast('Format non reconnu') }
  }

  const onPick = (p: PickInfo) => {
    if (placing && layer) {
      setLayer(layer.id, { part: p.part, theta: p.theta, y: p.y }, 'drag')
      return
    }
    if (p.type === 'down') {
      setZone(p.zone)
      setTab('zones')
    }
  }

  const artist = artists.find((a) => a.id === project.artistId)
  const applyArtistIdentity = () => {
    if (!artist) return
    const [c1, c2, c3] = artist.colors
    apply((d) => {
      const ids = Object.keys(d.zones)
      const zones = Object.fromEntries(ids.map((z, i) => [z, { ...d.zones[z], color: i === 0 ? c1 : /rib|trim|cuff|collar|panel|cords|zip/i.test(z) ? (c3 ?? c2) : c1 }]))
      const p = placements.find((x) => x.id === 'center' || x.id === 'forehead' || x.id === 'front') ?? firstPlacement
      const mark: DesignLayer = artist.logo
        ? { id: uid(), kind: 'image', name: `Logo ${artist.name}`, src: artist.logo, part: p.part, theta: p.theta, y: p.y, size: p.size, rotation: 0, aspect: 1, visible: true, opacity: 1 }
        : { id: uid(), kind: 'text', name: `Nom ${artist.name}`, text: artist.name, font: artist.font, color: c2 ?? '#fff', outline: '#000', outlineWidth: 0, letterSpacing: 2, weight: 400, arc: 0, part: p.part, theta: p.theta, y: p.y, size: p.size, rotation: 0, aspect: 1, visible: true, opacity: 1 }
      return { ...d, zones, layers: [...d.layers, mark] }
    })
    toast(`Identité ${artist.name} appliquée`)
  }

  const save = () => {
    captureThumb()
    toast('Projet enregistré')
  }

  return (
    <div className="flex h-full flex-col">
      {/* barre d'outils */}
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-ink-800 bg-ink-900 px-3">
        <IconButton title="Retour" onClick={() => nav('/creations')}><ArrowLeft size={16} /></IconButton>
        <input value={project.name} onChange={(e) => updateProject(project.id, { name: e.target.value })} className="w-56 rounded-md bg-transparent px-2 py-1 font-display text-sm font-bold outline-none hover:bg-ink-800 focus:bg-ink-800" />
        <div className="mx-1 h-5 w-px bg-ink-700" />
        <select value={project.artistId ?? ''} onChange={(e) => updateProject(project.id, { artistId: e.target.value || undefined })} className="h-8 rounded-md border border-ink-700 bg-ink-850 px-2 text-xs">
          <option value="">Sans artiste</option>
          {artists.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
        <select value={project.collectionId ?? ''} onChange={(e) => updateProject(project.id, { collectionId: e.target.value || undefined })} className="h-8 max-w-44 rounded-md border border-ink-700 bg-ink-850 px-2 text-xs">
          <option value="">Sans collection</option>
          {collections.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <div className="flex-1" />
        <IconButton title="Annuler (Ctrl+Z)" onClick={undo} disabled={!past.length}><Undo2 size={16} /></IconButton>
        <IconButton title="Rétablir (Ctrl+Maj+Z)" onClick={redo} disabled={!future.length}><Redo2 size={16} /></IconButton>
        <div className="mx-1 h-5 w-px bg-ink-700" />
        <Button size="sm" variant="ghost" onClick={() => { const nid = duplicateProject(project.id); if (nid) { toast('Vêtement dupliqué'); nav('/atelier/' + nid) } }}><Copy size={14} /> Dupliquer</Button>
        <Button size="sm" variant="outline" onClick={save}><Save size={14} /> Enregistrer</Button>
        <Button size="sm" variant="primary" onClick={() => setExportOpen(true)}><Download size={14} /> Exporter</Button>
      </div>

      <div className="flex min-h-0 flex-1">
        {/* panneau gauche */}
        <aside className="flex w-[300px] shrink-0 flex-col border-r border-ink-800 bg-ink-900">
          <div className="p-3">
            <Segmented value={tab} onChange={setTab} options={[{ value: 'model', label: <><Box size={13} />Modèle</> }, { value: 'zones', label: <><Palette size={13} />Matières</> }, { value: 'seams', label: <><Scissors size={13} />Finitions</> }]} />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {tab === 'model' && <ModelPanel design={design} setDesign={setDesign} hasArtist={!!artist} onArtist={applyArtistIdentity} artistName={artist?.name} />}
            {tab === 'zones' && <ZonesPanel design={design} zone={zone} setZone={setZone} setZoneStyle={setZoneStyle} />}
            {tab === 'seams' && (
              <div>
                <Section title="Coutures">
                  <div className="grid grid-cols-2 gap-1.5">
                    {STITCHES.map((s) => (
                      <button key={s.id} onClick={() => setDesign({ seams: { ...design.seams, style: s.id as StitchStyle } })} className={cx('rounded-lg border px-2 py-2 text-xs', design.seams.style === s.id ? 'border-ink-50 bg-ink-50 text-ink-900' : 'border-ink-700 text-ink-200 hover:border-ink-500')}>{s.label}</button>
                    ))}
                  </div>
                  <ColorField label="Couleur du fil" value={design.seams.color} onChange={(c) => setDesign({ seams: { ...design.seams, color: c } }, 'seamColor')} />
                  <Toggle label="Ourlets surpiqués visibles" checked={design.seams.hems} onChange={(v) => setDesign({ seams: { ...design.seams, hems: v } })} />
                </Section>
                <Section title="Notes de production">
                  <TextArea value={project.notes ?? ''} placeholder="Étiquette tissée, packaging, consignes atelier…" onChange={(e) => updateProject(project.id, { notes: e.target.value })} />
                </Section>
              </div>
            )}
          </div>
        </aside>

        {/* scène 3D */}
        <div className="relative min-w-0 flex-1 bg-ink-850">
          <StudioCanvas design={design} apiRef={api} onPick={onPick} selectedZone={flash} selectedLayer={layerId ?? undefined} autoRotate={autoRotate} orbit={!placing} />
          <div className="pointer-events-none absolute inset-x-0 top-3 flex justify-center">
            <div className="pointer-events-auto flex items-center gap-0.5 rounded-xl border border-ink-700 bg-ink-900/90 p-1 backdrop-blur">
              {(['front', 'back', 'left', 'right', 'threeQuarter'] as ViewName[]).map((v, i) => (
                <button key={v} onClick={() => api.current?.setView(v)} className="rounded-lg px-3 py-1.5 text-xs font-medium text-ink-200 hover:bg-ink-700 hover:text-white" title={i < 4 ? `Raccourci ${i + 1}` : undefined}>{VIEW_LABELS[v]}</button>
              ))}
              <div className="mx-1 h-4 w-px bg-ink-700" />
              <IconButton title="Rotation 360° automatique" active={autoRotate} onClick={() => setAutoRotate(!autoRotate)}><RotateCw size={15} /></IconButton>
            </div>
          </div>
          {placing && (
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full border border-ink-50 bg-ink-50 px-4 py-2 text-xs font-semibold text-ink-900 shadow-xl">
              Mode placement : cliquez / glissez sur le vêtement pour positionner « {layer?.name} » — <button className="underline" onClick={() => setPlacing(false)}>terminer</button>
            </div>
          )}
          <div className="pointer-events-none absolute bottom-4 left-4 text-[11px] text-ink-400">
            Glisser : tourner · Molette : zoom · Clic droit : déplacer · Clic sur le tissu : sélectionner la zone
          </div>
        </div>

        {/* panneau droit : calques */}
        <aside className="flex w-[320px] shrink-0 flex-col border-l border-ink-800 bg-ink-900">
          <div className="flex items-center justify-between border-b border-ink-800 px-4 py-3">
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-200"><Layers size={14} /> Calques</div>
            <div className="flex gap-1">
              <FileButton size="sm" variant="subtle" accept="image/png,image/svg+xml,image/jpeg" onFile={onImage}><ImagePlus size={14} /> Logo</FileButton>
              <Button size="sm" variant="subtle" onClick={() => addLayer({ name: 'Texte' })}><Type size={14} /> Texte</Button>
            </div>
          </div>
          <div className="max-h-[36%] overflow-y-auto border-b border-ink-800 p-2">
            {design.layers.length === 0 && <div className="px-3 py-6 text-center text-xs text-ink-400">Aucun calque. Importez un logo PNG / SVG / JPG ou ajoutez un texte.</div>}
            {[...design.layers].reverse().map((l) => {
              const idx = design.layers.indexOf(l)
              return (
                <div key={l.id} onClick={() => setLayerId(l.id)} className={cx('group flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5', layerId === l.id ? 'bg-ink-700' : 'hover:bg-ink-800')}>
                  <div className="checker flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-md border border-ink-600">
                    {l.kind === 'image' ? <img src={l.src} className="h-full w-full object-contain" /> : <Type size={14} className="text-ink-200" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-medium">{l.name}</div>
                    <div className="truncate text-[10px] text-ink-400">{parts.find((p) => p.key === l.part)?.label ?? l.part}</div>
                  </div>
                  <div className="flex opacity-60 group-hover:opacity-100">
                    <IconButton title="Monter" className="h-6 w-6" disabled={idx === design.layers.length - 1} onClick={(e) => { e.stopPropagation(); apply((d) => { const a = [...d.layers]; [a[idx], a[idx + 1]] = [a[idx + 1], a[idx]]; return { ...d, layers: a } }) }}><ChevronUp size={13} /></IconButton>
                    <IconButton title="Descendre" className="h-6 w-6" disabled={idx === 0} onClick={(e) => { e.stopPropagation(); apply((d) => { const a = [...d.layers]; [a[idx], a[idx - 1]] = [a[idx - 1], a[idx]]; return { ...d, layers: a } }) }}><ChevronDown size={13} /></IconButton>
                    <IconButton title={l.visible ? 'Masquer' : 'Afficher'} className="h-6 w-6" onClick={(e) => { e.stopPropagation(); setLayer(l.id, { visible: !l.visible }) }}>{l.visible ? <Eye size={13} /> : <EyeOff size={13} />}</IconButton>
                  </div>
                </div>
              )
            })}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {layer ? (
              <LayerProps
                layer={layer}
                parts={parts.map((p) => ({ key: p.key, label: p.label }))}
                placements={placements}
                placing={placing}
                setPlacing={setPlacing}
                setLayer={(patch, merge) => setLayer(layer.id, patch, merge)}
                remove={() => { apply((d) => ({ ...d, layers: d.layers.filter((x) => x.id !== layer.id) })); setLayerId(null); setPlacing(false) }}
                duplicate={() => { const c = { ...layer, id: uid(), name: layer.name + ' copie', theta: layer.theta + 0.15 }; apply((d) => ({ ...d, layers: [...d.layers, c] })); setLayerId(c.id) }}
              />
            ) : (
              <div className="p-6 text-center text-xs text-ink-400">Sélectionnez un calque pour modifier sa position, sa taille et son style.</div>
            )}
          </div>
        </aside>
      </div>

      <ExportModal open={exportOpen} onClose={() => { setExportOpen(false); if (params.get('export')) setParams({}) }} api={api} projectId={project.id} />
    </div>
  )
}

// ---------------------------------------------------------------------------
function ModelPanel({ design, setDesign, hasArtist, onArtist, artistName }: { design: GarmentDesign; setDesign: (p: Partial<GarmentDesign>, merge?: string) => void; hasArtist: boolean; onArtist: () => void; artistName?: string }) {
  const def = getGarment(design.garment)
  const onGLB = async (f: File) => {
    if (f.size > 40e6) return toast('Modèle trop lourd (40 Mo max.)')
    const url = await readFileAsDataURL(f)
    setDesign({ customModel: url })
    toast('Modèle 3D importé')
  }
  const changeGarment = (gid: string) => {
    const g = getGarment(gid)
    const zones = Object.fromEntries(g.zones.map((z) => [z.id, design.zones[z.id] ?? { ...z.default }]))
    const keys = new Set(g.build(getBody(design.mannequin), { ...design, garment: gid, zones }).parts.map((p) => p.key))
    const pl = g.placements(getBody(design.mannequin))[0]
    // les calques posés sur des pièces absentes sont replacés
    const layers = design.layers.map((l) => (keys.has(l.part) ? l : { ...l, part: pl.part, theta: pl.theta, y: pl.y }))
    setDesign({ garment: gid, zones, layers, variant: g.variants?.[0].id, customModel: undefined })
  }
  return (
    <div>
      <Section title="Vêtement">
        {CATEGORIES.map((cat) => {
          const items = GARMENTS.filter((g) => g.category === cat)
          if (!items.length) return null
          return (
            <div key={cat}>
              <div className="mb-1.5 text-[10px] uppercase tracking-[0.2em] text-ink-500">{cat}</div>
              <div className="grid grid-cols-3 gap-1.5">
                {items.map((g) => (
                  <button key={g.id} onClick={() => changeGarment(g.id)} className={cx('flex flex-col items-center gap-1 rounded-lg border p-2 text-[10px]', design.garment === g.id && !design.customModel ? 'border-ink-50 bg-ink-800 text-white' : 'border-ink-700 text-ink-300 hover:border-ink-500')}>
                    <GarmentIcon id={g.id} className="h-8 w-8" />
                    <span className="line-clamp-1 text-center">{g.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )
        })}
        {def.variants && (
          <Field label="Variante">
            <Segmented value={design.variant ?? def.variants[0].id} onChange={(v) => setDesign({ variant: v })} options={def.variants.map((v) => ({ value: v.id, label: v.label }))} />
          </Field>
        )}
        <Slider label="Coupe" value={design.fit} min={0} max={1} onChange={(v) => setDesign({ fit: v }, 'fit')} format={(v) => (v < 0.34 ? 'Ajustée' : v < 0.67 ? 'Regular' : 'Oversize')} />
      </Section>
      <Section title="Mannequin">
        <Segmented value={design.mannequin} onChange={(v) => setDesign({ mannequin: v })} options={[{ value: 'male', label: 'Homme' }, { value: 'female', label: 'Femme' }]} />
        <Segmented value={design.skin} onChange={(v) => setDesign({ skin: v })} options={[{ value: 'white', label: 'Blanc' }, { value: 'grey', label: 'Gris' }, { value: 'black', label: 'Noir' }]} />
        <Toggle label="Afficher le mannequin (sinon : mannequin invisible)" checked={design.showMannequin} onChange={(v) => setDesign({ showMannequin: v })} />
      </Section>
      {hasArtist && (
        <Section title="Identité artiste">
          <p className="text-xs text-ink-300">Applique la palette et le logo de {artistName} sur ce vêtement.</p>
          <Button variant="subtle" className="w-full" onClick={onArtist}><Sparkles size={14} /> Appliquer l’identité {artistName}</Button>
        </Section>
      )}
      <Section title="Modèle 3D personnalisé" defaultOpen={!!design.customModel}>
        <p className="text-xs text-ink-300">Importez un patronage 3D réel (GLB / glTF binaire, ex. exporté de CLO3D, Marvelous Designer ou Blender). Couleur et matière de la première zone appliquées.</p>
        <div className="flex gap-2">
          <FileButton size="sm" accept=".glb,model/gltf-binary" onFile={onGLB}><Upload size={14} /> Importer GLB</FileButton>
          {design.customModel && <Button size="sm" variant="ghost" onClick={() => setDesign({ customModel: undefined })}>Retirer</Button>}
        </div>
      </Section>
    </div>
  )
}

function ZonesPanel({ design, zone, setZone, setZoneStyle }: { design: GarmentDesign; zone: string; setZone: (z: string) => void; setZoneStyle: (z: string, p: Partial<ZoneStyle>, merge?: string) => void }) {
  const def = getGarment(design.garment)
  const st = design.zones[zone]
  const applyAll = () => def.zones.forEach((z) => z.id !== zone && setZoneStyle(z.id, { color: st.color, pattern: st.pattern, patternColor: st.patternColor, patternScale: st.patternScale }))
  return (
    <div>
      <Section title="Zones du vêtement">
        <div className="space-y-1">
          {def.zones.map((z) => {
            const s = design.zones[z.id]
            return (
              <button key={z.id} onClick={() => setZone(z.id)} className={cx('flex w-full items-center gap-3 rounded-lg border px-2.5 py-2 text-left', zone === z.id ? 'border-ink-50 bg-ink-800' : 'border-ink-700 hover:border-ink-500')}>
                <span className="h-6 w-6 shrink-0 rounded-md border border-ink-500" style={{ background: s?.color }} />
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-medium">{z.label}</span>
                  <span className="block truncate text-[10px] text-ink-400">{textile(s?.material ?? 'cotton').label}{s && s.pattern !== 'none' ? ' · ' + PATTERNS.find((p) => p.id === s.pattern)?.label : ''}</span>
                </span>
              </button>
            )
          })}
        </div>
      </Section>
      {st && (
        <>
          <Section title="Couleur" right={<button onClick={applyAll} className="text-[10px] normal-case tracking-normal text-ink-300 underline">Appliquer partout</button>}>
            <ColorField value={st.color} onChange={(c) => setZoneStyle(zone, { color: c }, 'color')} />
          </Section>
          <Section title="Matière">
            <div className="grid grid-cols-2 gap-1.5">
              {TEXTILES.map((t) => (
                <button key={t.id} onClick={() => setZoneStyle(zone, { material: t.id as MaterialId })} className={cx('rounded-lg border px-2.5 py-2 text-left', st.material === t.id ? 'border-ink-50 bg-ink-800' : 'border-ink-700 hover:border-ink-500')}>
                  <div className="text-xs font-medium">{t.label}</div>
                  <div className="text-[10px] text-ink-400">{t.gsm} g/m²</div>
                </button>
              ))}
            </div>
            <p className="text-[11px] leading-relaxed text-ink-400">{textile(st.material).composition} — {textile(st.material).description}</p>
          </Section>
          <Section title="Motifs & imprimés">
            <div className="grid grid-cols-4 gap-1.5">
              {PATTERNS.map((p) => (
                <button key={p.id} title={p.label} onClick={() => setZoneStyle(zone, { pattern: p.id as PatternId })} className={cx('overflow-hidden rounded-md border text-[9px]', st.pattern === p.id ? 'border-ink-50 ring-1 ring-ink-50' : 'border-ink-700 hover:border-ink-500')}>
                  {p.id === 'image' ? (
                    <div className="flex aspect-square items-center justify-center bg-ink-800">{st.patternImage ? <img src={st.patternImage} className="h-full w-full object-cover" /> : <ImageIcon size={16} className="text-ink-400" />}</div>
                  ) : (
                    <img src={patternPreview({ ...st, pattern: p.id as PatternId, patternScale: p.id === 'none' ? 1 : 0.7 })} className="aspect-square w-full object-cover" />
                  )}
                  <div className="truncate bg-ink-850 px-1 py-0.5 text-ink-300">{p.label}</div>
                </button>
              ))}
            </div>
            {st.pattern !== 'none' && (
              <>
                {st.pattern === 'image' ? (
                  <FileButton size="sm" className="w-full" accept="image/*" onFile={async (f) => setZoneStyle(zone, { patternImage: await importImage(f, 1024) })}><Upload size={14} /> Importer l’imprimé</FileButton>
                ) : (
                  <ColorField label="Couleur du motif" value={st.patternColor} onChange={(c) => setZoneStyle(zone, { patternColor: c }, 'pcolor')} />
                )}
                <Slider label="Échelle du motif" value={st.patternScale} min={0.2} max={4} onChange={(v) => setZoneStyle(zone, { patternScale: v }, 'pscale')} format={(v) => '×' + v.toFixed(1)} />
              </>
            )}
          </Section>
        </>
      )}
    </div>
  )
}

function LayerProps({ layer, parts, placements, placing, setPlacing, setLayer, remove, duplicate }: {
  layer: DesignLayer
  parts: { key: string; label: string }[]
  placements: { id: string; label: string; part: string; theta: number; y: number; size: number }[]
  placing: boolean
  setPlacing: (v: boolean) => void
  setLayer: (p: Partial<DesignLayer>, merge?: string) => void
  remove: () => void
  duplicate: () => void
}) {
  const deg = (r: number) => Math.round((r * 180) / PI) + '°'
  return (
    <div>
      <Section title="Placement">
        <TextInput value={layer.name} onChange={(e) => setLayer({ name: e.target.value }, 'name')} />
        <Button variant={placing ? 'primary' : 'subtle'} className="w-full" onClick={() => setPlacing(!placing)}><Crosshair size={14} /> {placing ? 'Placement actif — cliquez sur le vêtement' : 'Placer sur le vêtement (P)'}</Button>
        <Field label="Emplacement prédéfini">
          <Select value="" onChange={(v) => { const p = placements.find((x) => x.id === v); if (p) setLayer({ part: p.part, theta: p.theta, y: p.y, size: p.size }) }} options={[{ value: '', label: 'Choisir…' }, ...placements.map((p) => ({ value: p.id, label: p.label }))]} />
        </Field>
        <Field label="Pièce">
          <Select value={layer.part} onChange={(v) => setLayer({ part: v })} options={parts.map((p) => ({ value: p.key, label: p.label }))} />
        </Field>
        <Slider label="Position horizontale (autour)" value={layer.theta} min={-PI} max={PI} onChange={(v) => setLayer({ theta: v }, 'theta')} format={deg} />
        <Slider label="Position verticale" value={layer.y} min={layer.part.startsWith('sleeve') || layer.part.startsWith('cuff') ? -0.65 : layer.part.startsWith('leg') ? -0.85 : 0.7} max={layer.part.startsWith('sleeve') || layer.part.startsWith('leg') || layer.part.startsWith('cuff') ? 0.08 : 1.9} step={0.002} onChange={(v) => setLayer({ y: v }, 'y')} format={(v) => (v * 100).toFixed(0) + ' cm'} />
        <Slider label="Taille" value={layer.size} min={0.02} max={0.5} step={0.002} onChange={(v) => setLayer({ size: v }, 'size')} format={(v) => (v * 100).toFixed(1) + ' cm'} />
        <Slider label="Rotation" value={layer.rotation} min={-PI} max={PI} onChange={(v) => setLayer({ rotation: v }, 'rot')} format={deg} />
        <Slider label="Opacité" value={layer.opacity} min={0.05} max={1} onChange={(v) => setLayer({ opacity: v }, 'op')} format={(v) => Math.round(v * 100) + ' %'} />
      </Section>
      {layer.kind === 'text' && (
        <Section title="Texte">
          <TextArea value={layer.text} onChange={(e) => setLayer({ text: e.target.value }, 'text')} className="min-h-[56px] font-semibold" />
          <Field label="Police">
            <div className="grid max-h-48 grid-cols-2 gap-1 overflow-y-auto">
              {FONTS.map((f) => (
                <button key={f.id} onClick={() => setLayer({ font: f.id })} className={cx('rounded-md border px-2 py-1.5 text-left', layer.font === f.id ? 'border-ink-50 bg-ink-800' : 'border-ink-700 hover:border-ink-500')}>
                  <div className="truncate text-base leading-tight" style={{ fontFamily: f.family }}>{f.label}</div>
                  <div className="text-[9px] text-ink-400">{f.style}</div>
                </button>
              ))}
            </div>
          </Field>
          <Segmented value={String(layer.weight ?? 400)} onChange={(v) => setLayer({ weight: Number(v) })} options={[{ value: '400', label: 'Normal' }, { value: '700', label: 'Gras' }]} />
          <ColorField label="Couleur" value={layer.color ?? '#ffffff'} onChange={(c) => setLayer({ color: c }, 'tcolor')} />
          <Slider label="Contour" value={layer.outlineWidth ?? 0} min={0} max={12} step={0.5} onChange={(v) => setLayer({ outlineWidth: v }, 'ow')} format={(v) => v.toFixed(1)} />
          {(layer.outlineWidth ?? 0) > 0 && <ColorField label="Couleur du contour" value={layer.outline ?? '#000000'} onChange={(c) => setLayer({ outline: c }, 'oc')} swatches={[]} />}
          <Slider label="Espacement" value={layer.letterSpacing ?? 0} min={-4} max={30} step={0.5} onChange={(v) => setLayer({ letterSpacing: v }, 'ls')} format={(v) => v.toFixed(1)} />
          <Slider label="Courbure" value={layer.arc ?? 0} min={-1} max={1} onChange={(v) => setLayer({ arc: v }, 'arc')} />
        </Section>
      )}
      {layer.kind === 'image' && (
        <Section title="Image">
          <FileButton size="sm" className="w-full" accept="image/png,image/svg+xml,image/jpeg" onFile={async (f) => setLayer({ src: await importImage(f, 2048) })}><ImagePlus size={14} /> Remplacer l’image</FileButton>
        </Section>
      )}
      <div className="flex gap-2 p-4">
        <Button size="sm" variant="subtle" className="flex-1" onClick={duplicate}><Copy size={14} /> Dupliquer</Button>
        <Button size="sm" variant="danger" className="flex-1" onClick={remove}><Trash2 size={14} /> Supprimer</Button>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
function ExportModal({ open, onClose, api, projectId }: { open: boolean; onClose: () => void; api: React.MutableRefObject<StudioApi | null>; projectId: string }) {
  const project = useStudio((s) => s.projects.find((p) => p.id === projectId))!
  const { artists, collections } = useStudio()
  const [res, setRes] = useState(2048)
  const [bg, setBg] = useState<'dark' | 'light' | 'transparent'>('dark')
  const [busy, setBusy] = useState<string | null>(null)
  const artist = artists.find((a) => a.id === project.artistId)
  const name = slugify(project.name)
  const opts = (w = res, h = Math.round(res * 1.25)) => ({ width: w, height: h, transparent: bg === 'transparent', background: bg === 'light' ? '#ecebe8' : '#111111' })
  const shot = (v: ViewName, w?: number, h?: number) => api.current!.capture(v, opts(w, h))
  const run = async (label: string, fn: () => Promise<void> | void) => {
    setBusy(label)
    await new Promise((r) => setTimeout(r, 30))
    try { await fn() } catch (e) { console.error(e); toast('Échec de l’export') }
    setBusy(null)
  }
  const views: ViewName[] = ['front', 'back', 'left', 'right']
  return (
    <Modal open={open} onClose={onClose} title="Exportation" width="max-w-2xl">
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Résolution (largeur)">
          <Segmented value={String(res)} onChange={(v) => setRes(Number(v))} options={[{ value: '1080', label: '1080' }, { value: '2048', label: '2K' }, { value: '3072', label: '3K' }, { value: '4096', label: '4K' }]} />
        </Field>
        <Field label="Fond">
          <Segmented value={bg} onChange={setBg} options={[{ value: 'dark', label: 'Studio noir' }, { value: 'light', label: 'Studio clair' }, { value: 'transparent', label: 'Transparent' }]} />
        </Field>
      </div>
      <div className="mt-5 grid gap-2 md:grid-cols-2">
        <ExportCard icon={<Camera size={18} />} title="Image HD — vue actuelle" text="PNG de la vue affichée" busy={busy === 'current'} onClick={() => run('current', () => downloadDataURL(api.current!.capture(null, opts()), `${name}.png`))} />
        <ExportCard icon={<ImageIcon size={18} />} title="Vues avant / arrière / côtés" text="4 PNG HD : face, dos, profils" busy={busy === 'views'} onClick={() => run('views', async () => { for (const v of views) { downloadDataURL(shot(v), `${name}-${v}.png`); await new Promise((r) => setTimeout(r, 250)) } })} />
        <ExportCard icon={<Sparkles size={18} />} title="Mockup professionnel" text="Planche 4K : vue 3/4, face, dos, profil, coloris" busy={busy === 'mockup'} onClick={() => run('mockup', async () => {
          const shots = [{ label: '3/4', url: shot('threeQuarter', 1600, 2000) }, ...(['front', 'back', 'left'] as ViewName[]).map((v) => ({ label: VIEW_LABELS[v], url: shot(v, 1000, 1250) }))]
          downloadDataURL(await buildMockupSheet(project, shots, artist, bg === 'light'), `${name}-mockup.png`)
        })} />
        <ExportCard icon={<FileText size={18} />} title="Fiche technique textile" text="Nomenclature, matières, marquages, tailles — imprimable PDF" busy={busy === 'tech'} onClick={() => run('tech', () => {
          const shots = views.map((v) => ({ label: VIEW_LABELS[v], url: api.current!.capture(v, { width: 800, height: 1000, background: '#f4f4f2' }) }))
          if (!openHTML(techPackHTML(project, shots, artist, collections.find((c) => c.id === project.collectionId)))) toast('Autorisez les fenêtres pop-up pour ouvrir la fiche')
        })} />
        <ExportCard icon={<Box size={18} />} title="Modèle 3D (GLB)" text="Vêtement seul, textures et logos inclus" busy={busy === 'glb'} onClick={() => run('glb', async () => downloadBlob(await api.current!.exportGLB(false), `${name}.glb`))} />
        <ExportCard icon={<Box size={18} />} title="Modèle 3D + mannequin (GLB)" text="Scène complète pour Blender / AR" busy={busy === 'glbm'} onClick={() => run('glbm', async () => downloadBlob(await api.current!.exportGLB(true), `${name}-mannequin.glb`))} />
      </div>
      <div className="mt-4 text-xs text-ink-400">Astuce : utilisez ce mockup dans le <Link to="/promo" className="underline">Promotion Studio</Link> pour annoncer le drop.</div>
    </Modal>
  )
}

function ExportCard({ icon, title, text, onClick, busy }: { icon: React.ReactNode; title: string; text: string; onClick: () => void; busy: boolean }) {
  return (
    <button onClick={onClick} disabled={busy} className="flex items-start gap-3 rounded-xl border border-ink-700 bg-ink-900 p-4 text-left transition-colors hover:border-ink-400 disabled:opacity-50">
      <div className="mt-0.5 text-ink-200">{icon}</div>
      <div>
        <div className="text-sm font-semibold">{busy ? 'Génération…' : title}</div>
        <div className="text-xs text-ink-400">{text}</div>
      </div>
    </button>
  )
}
