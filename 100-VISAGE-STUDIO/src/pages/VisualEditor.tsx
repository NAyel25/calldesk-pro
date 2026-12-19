import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Undo2, Redo2, Download, Type, ImagePlus, Square, Circle, Eye, EyeOff, Lock, Unlock, Trash2, Copy, ChevronUp, ChevronDown, Shirt, Sparkles, CalendarCheck, Blend } from 'lucide-react'
import { useStudio } from '../store/studio'
import type { Doc2D, Layer2D, VisualKind } from '../lib/types'
import { docToDataURL, hitLayer, measureText, renderDoc } from '../editor2d/render'
import { FORMATS, getFormat, newLayer, templatesFor } from '../editor2d/templates'
import { FONTS, ensureFont } from '../lib/fonts'
import { Button, ColorField, Field, FileButton, IconButton, Section, Segmented, Select, Slider, TextArea, Toggle, cx, toast } from '../components/ui'
import { downloadDataURL, importImage, slugify } from '../lib/util'

const BLENDS: { value: GlobalCompositeOperation; label: string }[] = [
  { value: 'source-over', label: 'Normal' }, { value: 'multiply', label: 'Produit' }, { value: 'screen', label: 'Écran' }, { value: 'overlay', label: 'Incrustation' },
  { value: 'soft-light', label: 'Lumière douce' }, { value: 'difference', label: 'Différence' }, { value: 'lighten', label: 'Éclaircir' }, { value: 'darken', label: 'Assombrir' }, { value: 'luminosity', label: 'Luminosité' },
]

type Drag = { mode: 'move' | 'resize' | 'rotate'; id: string; sx: number; sy: number; orig: Layer2D }

export default function VisualEditor({ kind }: { kind: VisualKind }) {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const visual = useStudio((s) => s.visuals.find((v) => v.id === id))
  const { artists, releases, projects, updateVisual, updateRelease, duplicateVisual } = useStudio()
  const [sel, setSel] = useState<string | null>(null)
  const past = useRef<Doc2D[]>([])
  const future = useRef<Doc2D[]>([])
  const lastMerge = useRef<{ key: string; at: number } | null>(null)
  const [, force] = useState(0)
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [view, setView] = useState({ w: 600, scale: 0.2 })
  const drag = useRef<Drag | null>(null)

  const doc = visual?.doc
  const base = kind === 'cover' ? '/pochettes' : '/promo'

  const commit = useCallback((next: Doc2D, merge?: string) => {
    if (!visual) return
    const now = Date.now()
    const m = merge && lastMerge.current?.key === merge && now - lastMerge.current.at < 900
    if (!m) { past.current = [...past.current.slice(-80), visual.doc]; future.current = [] }
    lastMerge.current = merge ? { key: merge, at: now } : null
    updateVisual(visual.id, { doc: next })
    force((x) => x + 1)
  }, [visual, updateVisual])

  const undo = () => { if (!visual || !past.current.length) return; future.current = [visual.doc, ...future.current]; updateVisual(visual.id, { doc: past.current.pop()! }); force((x) => x + 1) }
  const redo = () => { if (!visual || !future.current.length) return; past.current.push(visual.doc); updateVisual(visual.id, { doc: future.current.shift()! }); force((x) => x + 1) }

  const updateLayer = (lid: string, patch: Partial<Layer2D>, merge?: string) => {
    if (!doc) return
    commit({ ...doc, layers: doc.layers.map((l) => {
      if (l.id !== lid) return l
      const n = { ...l, ...patch }
      if (n.type === 'text') n.h = Math.max(10, measureText(n))
      return n
    }) }, merge ? lid + merge : undefined)
  }
  const addLayer = (l: Layer2D) => { if (!doc) return; commit({ ...doc, layers: [...doc.layers, l] }); setSel(l.id) }

  // ajuste l'échelle d'affichage
  useLayoutEffect(() => {
    const el = wrapRef.current
    if (!el || !doc) return
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect()
      const scale = Math.min((r.width - 64) / doc.width, (r.height - 64) / doc.height)
      setView({ w: doc.width * scale, scale })
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [doc?.width, doc?.height]) // eslint-disable-line react-hooks/exhaustive-deps

  // rendu de l'aperçu
  useEffect(() => {
    if (!doc || !canvasRef.current) return
    let alive = true
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const c = document.createElement('canvas')
    renderDoc(c, doc, view.scale * dpr).then(() => {
      if (!alive || !canvasRef.current) return
      const t = canvasRef.current
      t.width = c.width
      t.height = c.height
      t.getContext('2d')!.drawImage(c, 0, 0)
    })
    return () => { alive = false }
  }, [doc, view.scale])

  // polices chargées → recalcul des hauteurs de texte
  useEffect(() => {
    if (!doc) return
    Promise.all(FONTS.map((f) => ensureFont(f.id, 700))).then(() => force((x) => x + 1))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // miniature
  useEffect(() => {
    if (!doc || !visual) return
    const t = setTimeout(async () => {
      const url = await docToDataURL(doc, 360 / Math.max(doc.width, doc.height), 'image/jpeg')
      updateVisual(visual.id, { thumbnail: url })
    }, 1500)
    return () => clearTimeout(t)
  }, [doc]) // eslint-disable-line react-hooks/exhaustive-deps

  // clavier
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo() }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo() }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && sel && doc) { commit({ ...doc, layers: doc.layers.filter((l) => l.id !== sel) }); setSel(null) }
      else if (sel && doc && e.key.startsWith('Arrow')) {
        e.preventDefault()
        const l = doc.layers.find((x) => x.id === sel)!
        const step = e.shiftKey ? 50 : 5
        updateLayer(sel, { x: l.x + (e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0), y: l.y + (e.key === 'ArrowDown' ? step : e.key === 'ArrowUp' ? -step : 0) }, 'nudge')
      }
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  })

  const artist = artists.find((a) => a.id === visual?.artistId)
  const merchRenders = useMemo(() => projects.filter((p) => p.thumbnail && (!visual?.artistId || p.artistId === visual.artistId)), [projects, visual?.artistId])

  if (!visual || !doc) return <div className="flex h-full items-center justify-center text-ink-300">Visuel introuvable. <Button className="ml-3" onClick={() => nav(base)}>Retour</Button></div>

  const selected = doc.layers.find((l) => l.id === sel) ?? null
  const toDoc = (e: React.PointerEvent) => {
    const r = canvasRef.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * doc.width, y: ((e.clientY - r.top) / r.height) * doc.height }
  }
  const onDown = (e: React.PointerEvent, mode: Drag['mode'] = 'move', forced?: Layer2D) => {
    e.stopPropagation()
    const p = toDoc(e)
    const hit = forced ?? [...doc.layers].reverse().find((l) => l.visible && !l.locked && hitLayer(l, p.x, p.y))
    if (!hit) { setSel(null); return }
    setSel(hit.id)
    drag.current = { mode, id: hit.id, sx: p.x, sy: p.y, orig: hit }
    ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
  }
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d) return
    const p = toDoc(e)
    const o = d.orig
    if (d.mode === 'move') {
      let nx = o.x + p.x - d.sx, ny = o.y + p.y - d.sy
      // aimantation au centre
      const snap = doc.width * 0.012
      if (Math.abs(nx + o.w / 2 - doc.width / 2) < snap) nx = doc.width / 2 - o.w / 2
      if (Math.abs(ny + o.h / 2 - doc.height / 2) < snap) ny = doc.height / 2 - o.h / 2
      updateLayer(d.id, { x: nx, y: ny }, 'drag')
    } else if (d.mode === 'resize') {
      const sx = Math.max(0.05, (o.w + (p.x - d.sx)) / o.w)
      const sy = e.shiftKey ? Math.max(0.05, (o.h + (p.y - d.sy)) / o.h) : sx
      if (o.type === 'text') updateLayer(d.id, { w: o.w * sx, size: (o.size ?? 80) * (e.shiftKey ? 1 : sx) }, 'resize')
      else updateLayer(d.id, { w: o.w * sx, h: o.h * sy }, 'resize')
    } else {
      const cx = o.x + o.w / 2, cy = o.y + o.h / 2
      let ang = (Math.atan2(p.y - cy, p.x - cx) * 180) / Math.PI + 90
      if (e.shiftKey) ang = Math.round(ang / 15) * 15
      updateLayer(d.id, { rotation: Math.round(ang) }, 'rotate')
    }
  }
  const onUp = () => { drag.current = null }

  const exportImg = async (type: 'image/png' | 'image/jpeg') => {
    toast('Export HD en cours…')
    const url = await docToDataURL(doc, 1, type)
    downloadDataURL(url, `${slugify(visual.name)}-${doc.width}x${doc.height}.${type === 'image/png' ? 'png' : 'jpg'}`)
  }
  const fmt = getFormat(visual.format)
  const s = view.scale

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-ink-800 bg-ink-900 px-3">
        <IconButton title="Retour" onClick={() => nav(base)}><ArrowLeft size={16} /></IconButton>
        <input value={visual.name} onChange={(e) => updateVisual(visual.id, { name: e.target.value })} className="w-56 rounded-md bg-transparent px-2 py-1 font-display text-sm font-bold outline-none hover:bg-ink-800 focus:bg-ink-800" />
        <span className="text-xs text-ink-400">{fmt.label} · {doc.width}×{doc.height}</span>
        <div className="mx-1 h-5 w-px bg-ink-700" />
        <select value={visual.artistId ?? ''} onChange={(e) => updateVisual(visual.id, { artistId: e.target.value || undefined })} className="h-8 rounded-md border border-ink-700 bg-ink-850 px-2 text-xs">
          <option value="">Sans artiste</option>
          {artists.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
        <select value={visual.releaseId ?? ''} onChange={(e) => updateVisual(visual.id, { releaseId: e.target.value || undefined })} className="h-8 max-w-48 rounded-md border border-ink-700 bg-ink-850 px-2 text-xs">
          <option value="">Sans sortie liée</option>
          {releases.filter((r) => !visual.artistId || r.artistId === visual.artistId).map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}
        </select>
        {kind === 'cover' && visual.releaseId && (
          <Button size="sm" variant="ghost" onClick={() => { updateRelease(visual.releaseId!, { coverId: visual.id }); toast('Pochette associée à la sortie') }}><CalendarCheck size={14} /> Définir comme pochette</Button>
        )}
        <div className="flex-1" />
        <IconButton title="Annuler" onClick={undo} disabled={!past.current.length}><Undo2 size={16} /></IconButton>
        <IconButton title="Rétablir" onClick={redo} disabled={!future.current.length}><Redo2 size={16} /></IconButton>
        <Button size="sm" variant="ghost" onClick={() => { const n = duplicateVisual(visual.id); if (n) nav(`${base}/${n}`) }}><Copy size={14} /> Dupliquer</Button>
        <Button size="sm" variant="outline" onClick={() => exportImg('image/jpeg')}>JPG HD</Button>
        <Button size="sm" variant="primary" onClick={() => exportImg('image/png')}><Download size={14} /> PNG HD</Button>
      </div>
      <div className="flex min-h-0 flex-1">
        {/* gauche : insertion, modèles, fond, effets */}
        <aside className="w-[290px] shrink-0 overflow-y-auto border-r border-ink-800 bg-ink-900">
          <Section title="Insérer">
            <div className="grid grid-cols-3 gap-1.5">
              <Button size="sm" variant="subtle" onClick={() => addLayer(newLayer('text', doc))}><Type size={14} /> Texte</Button>
              <Button size="sm" variant="subtle" onClick={() => addLayer(newLayer('shape', doc))}><Square size={14} /> Forme</Button>
              <Button size="sm" variant="subtle" onClick={() => addLayer(newLayer('shape', doc, { shape: 'ellipse', name: 'Ellipse' }))}><Circle size={14} /> Rond</Button>
            </div>
            <Button size="sm" variant="subtle" className="w-full" onClick={() => addLayer(newLayer('shape', doc, { shape: 'gradient', name: 'Dégradé', x: 0, y: 0, w: doc.width, h: doc.height, fill: 'rgba(0,0,0,0)', fill2: '#000000' }))}><Blend size={14} /> Dégradé plein cadre</Button>
            <FileButton size="sm" variant="subtle" className="w-full" accept="image/png,image/jpeg,image/svg+xml,image/webp" onFile={async (f) => addLayer(newLayer('image', doc, { name: f.name.replace(/\.[^.]+$/, ''), src: await importImage(f, 3000) }))}><ImagePlus size={14} /> Importer une image</FileButton>
          </Section>
          {artist && (
            <Section title={`Identité ${artist.name}`}>
              <div className="flex gap-1.5">{artist.colors.map((c) => <span key={c} className="h-6 w-6 rounded border border-ink-600" style={{ background: c }} />)}</div>
              <div className="grid grid-cols-2 gap-1.5">
                <Button size="sm" variant="subtle" onClick={() => addLayer(artist.logo ? newLayer('image', doc, { name: 'Logo ' + artist.name, src: artist.logo }) : newLayer('text', doc, { name: artist.name, text: artist.name, font: artist.font, color: artist.colors[1] }))}><Sparkles size={13} /> Logo / nom</Button>
                <Button size="sm" variant="subtle" onClick={() => commit({ ...doc, background: { ...doc.background, color: artist.colors[0], color2: artist.colors[2] ?? artist.colors[0] } })}>Palette fond</Button>
              </div>
              {artist.photos.length > 0 && (
                <div className="grid grid-cols-4 gap-1">
                  {artist.photos.map((p, i) => <button key={i} onClick={() => addLayer(newLayer('image', doc, { name: 'Photo', src: p, x: 0, y: 0, w: doc.width, h: doc.height, fit: 'cover' }))} className="aspect-square overflow-hidden rounded border border-ink-700 hover:border-ink-300"><img src={p} className="h-full w-full object-cover" /></button>)}
                </div>
              )}
            </Section>
          )}
          {merchRenders.length > 0 && (
            <Section title="Rendus merch 3D" defaultOpen={kind === 'promo'}>
              <div className="grid grid-cols-3 gap-1.5">
                {merchRenders.slice(0, 12).map((p) => (
                  <button key={p.id} title={p.name} onClick={() => addLayer(newLayer('image', doc, { name: p.name, src: p.thumbnail, fit: 'contain' }))} className="aspect-[4/5] overflow-hidden rounded border border-ink-700 bg-ink-800 hover:border-ink-300"><img src={p.thumbnail} className="h-full w-full object-cover" /></button>
                ))}
              </div>
              <p className="flex items-center gap-1 text-[10px] text-ink-400"><Shirt size={11} /> Miniatures générées depuis l’Atelier 3D</p>
            </Section>
          )}
          <Section title="Modèles" defaultOpen={false}>
            <div className="grid grid-cols-2 gap-1.5">
              {templatesFor(kind).map((t) => (
                <Button key={t.id} size="sm" variant="subtle" onClick={() => {
                  if (!confirm('Remplacer le contenu par ce modèle ?')) return
                  commit(t.build({ artist, release: releases.find((r) => r.id === visual.releaseId), format: { ...fmt, width: doc.width, height: doc.height }, image: artist?.photos[0] ?? merchRenders[0]?.thumbnail }))
                }}>{t.label}</Button>
              ))}
            </div>
          </Section>
          <Section title="Format" defaultOpen={false}>
            <Select value={visual.format} onChange={(v) => { const f = getFormat(v); const kx = f.width / doc.width, ky = f.height / doc.height, k = Math.min(kx, ky); updateVisual(visual.id, { format: v }); commit({ ...doc, width: f.width, height: f.height, layers: doc.layers.map((l) => ({ ...l, x: l.x * kx, y: l.y * ky, w: l.w * k, h: l.h * k, size: l.size ? l.size * k : l.size })) }) }} options={FORMATS.filter((f) => f.kind === kind || kind === 'promo').map((f) => ({ value: f.id, label: `${f.group} — ${f.label}` }))} />
          </Section>
          <Section title="Fond">
            <Segmented value={doc.background.type} onChange={(v) => commit({ ...doc, background: { ...doc.background, type: v } })} options={[{ value: 'solid', label: 'Uni' }, { value: 'gradient', label: 'Linéaire' }, { value: 'radial', label: 'Radial' }]} />
            <ColorField value={doc.background.color} onChange={(c) => commit({ ...doc, background: { ...doc.background, color: c } }, 'bg1')} />
            {doc.background.type !== 'solid' && <ColorField label="Couleur 2" value={doc.background.color2} onChange={(c) => commit({ ...doc, background: { ...doc.background, color2: c } }, 'bg2')} swatches={[]} />}
            {doc.background.type === 'gradient' && <Slider label="Angle" value={doc.background.angle} min={0} max={360} step={1} onChange={(v) => commit({ ...doc, background: { ...doc.background, angle: v } }, 'bga')} format={(v) => v + '°'} />}
          </Section>
          <Section title="Effets">
            <Slider label="Grain argentique" value={doc.effects.grain} min={0} max={1} onChange={(v) => commit({ ...doc, effects: { ...doc.effects, grain: v } }, 'fxg')} />
            <Slider label="Vignettage" value={doc.effects.vignette} min={0} max={1} onChange={(v) => commit({ ...doc, effects: { ...doc.effects, vignette: v } }, 'fxv')} />
            <Slider label="Lignes VHS" value={doc.effects.scanlines} min={0} max={1} onChange={(v) => commit({ ...doc, effects: { ...doc.effects, scanlines: v } }, 'fxs')} />
            <Slider label="Aberration chromatique" value={doc.effects.chroma} min={0} max={1} onChange={(v) => commit({ ...doc, effects: { ...doc.effects, chroma: v } }, 'fxc')} />
            <Toggle label="Bichromie (duotone)" checked={doc.effects.duotone} onChange={(v) => commit({ ...doc, effects: { ...doc.effects, duotone: v } })} />
            {doc.effects.duotone && (
              <div className="grid grid-cols-2 gap-2">
                <ColorField label="Ombres" value={doc.effects.duoDark} onChange={(c) => commit({ ...doc, effects: { ...doc.effects, duoDark: c } }, 'dd')} swatches={[]} />
                <ColorField label="Lumières" value={doc.effects.duoLight} onChange={(c) => commit({ ...doc, effects: { ...doc.effects, duoLight: c } }, 'dl')} swatches={[]} />
              </div>
            )}
          </Section>
        </aside>

        {/* plan de travail */}
        <div ref={wrapRef} className="checker relative flex min-w-0 flex-1 items-center justify-center overflow-hidden" onPointerDown={() => setSel(null)}>
          <div className="relative shadow-[0_30px_80px_-20px_rgba(0,0,0,.8)]" style={{ width: view.w, height: doc.height * s }} onPointerDown={(e) => onDown(e)} onPointerMove={onMove} onPointerUp={onUp}>
            <canvas ref={canvasRef} className="h-full w-full" />
            {selected && (
              <div className="pointer-events-none absolute border border-white mix-blend-difference" style={{ left: selected.x * s, top: selected.y * s, width: selected.w * s, height: selected.h * s, transform: `rotate(${selected.rotation}deg)` }}>
                <div className="pointer-events-auto absolute -bottom-1.5 -right-1.5 h-3 w-3 cursor-nwse-resize rounded-sm border border-black bg-white" onPointerDown={(e) => onDown(e, 'resize', selected)} />
                <div className="pointer-events-auto absolute -top-6 left-1/2 h-3 w-3 -translate-x-1/2 cursor-grab rounded-full border border-black bg-white" onPointerDown={(e) => onDown(e, 'rotate', selected)} />
              </div>
            )}
          </div>
          <div className="pointer-events-none absolute bottom-3 left-4 text-[11px] text-ink-400">Glisser : déplacer · Coin : redimensionner (Maj = libre) · Rond : rotation (Maj = 15°) · Flèches : ajuster</div>
        </div>

        {/* droite : calques + propriétés */}
        <aside className="flex w-[310px] shrink-0 flex-col border-l border-ink-800 bg-ink-900">
          <div className="border-b border-ink-800 px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-200">Calques</div>
          <div className="max-h-[38%] overflow-y-auto border-b border-ink-800 p-2">
            {[...doc.layers].reverse().map((l) => {
              const i = doc.layers.indexOf(l)
              const move = (d: number) => { const a = [...doc.layers]; [a[i], a[i + d]] = [a[i + d], a[i]]; commit({ ...doc, layers: a }) }
              return (
                <div key={l.id} onClick={() => setSel(l.id)} className={cx('group flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5', sel === l.id ? 'bg-ink-700' : 'hover:bg-ink-800')}>
                  <div className="checker flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded border border-ink-600">
                    {l.type === 'image' ? <img src={l.src} className="h-full w-full object-cover" /> : l.type === 'text' ? <Type size={12} /> : <span className="h-4 w-4 rounded-sm" style={{ background: l.fill }} />}
                  </div>
                  <span className="min-w-0 flex-1 truncate text-xs">{l.name}</span>
                  <div className="flex opacity-60 group-hover:opacity-100">
                    <IconButton title="Monter" className="h-6 w-6" disabled={i === doc.layers.length - 1} onClick={(e) => { e.stopPropagation(); move(1) }}><ChevronUp size={12} /></IconButton>
                    <IconButton title="Descendre" className="h-6 w-6" disabled={i === 0} onClick={(e) => { e.stopPropagation(); move(-1) }}><ChevronDown size={12} /></IconButton>
                    <IconButton title="Verrouiller" className="h-6 w-6" onClick={(e) => { e.stopPropagation(); updateLayer(l.id, { locked: !l.locked }) }}>{l.locked ? <Lock size={12} /> : <Unlock size={12} />}</IconButton>
                    <IconButton title="Visibilité" className="h-6 w-6" onClick={(e) => { e.stopPropagation(); updateLayer(l.id, { visible: !l.visible }) }}>{l.visible ? <Eye size={12} /> : <EyeOff size={12} />}</IconButton>
                  </div>
                </div>
              )
            })}
            {!doc.layers.length && <div className="p-4 text-center text-xs text-ink-400">Ajoutez du texte, une image ou une forme.</div>}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {selected ? (
              <LayerProps l={selected} up={(p, m) => updateLayer(selected.id, p, m)} doc={doc}
                remove={() => { commit({ ...doc, layers: doc.layers.filter((l) => l.id !== selected.id) }); setSel(null) }}
                duplicate={() => addLayer({ ...structuredClone(selected), id: Math.random().toString(36).slice(2), name: selected.name + ' copie', x: selected.x + 40, y: selected.y + 40 })} />
            ) : <div className="p-6 text-center text-xs text-ink-400">Sélectionnez un calque sur le plan de travail.</div>}
          </div>
        </aside>
      </div>
    </div>
  )
}

function LayerProps({ l, up, doc, remove, duplicate }: { l: Layer2D; up: (p: Partial<Layer2D>, merge?: string) => void; doc: Doc2D; remove: () => void; duplicate: () => void }) {
  const f = l.filters ?? { brightness: 100, contrast: 100, saturate: 100, grayscale: 0, blur: 0, hue: 0 }
  const m = Math.min(doc.width, doc.height)
  return (
    <div>
      <Section title="Calque">
        <input value={l.name} onChange={(e) => up({ name: e.target.value }, 'name')} className="w-full rounded-md border border-ink-600 bg-ink-900 px-2 py-1.5 text-sm outline-none" />
        <div className="grid grid-cols-3 gap-1.5">
          <Button size="sm" variant="subtle" onClick={() => up({ x: (doc.width - l.w) / 2 })}>Centrer H</Button>
          <Button size="sm" variant="subtle" onClick={() => up({ y: (doc.height - l.h) / 2 })}>Centrer V</Button>
          <Button size="sm" variant="subtle" onClick={() => up({ x: 0, y: 0, w: doc.width, h: doc.height })} disabled={l.type === 'text'}>Plein cadre</Button>
        </div>
        <Slider label="Opacité" value={l.opacity} min={0} max={1} onChange={(v) => up({ opacity: v }, 'op')} format={(v) => Math.round(v * 100) + ' %'} />
        <Slider label="Rotation" value={l.rotation} min={-180} max={180} step={1} onChange={(v) => up({ rotation: v }, 'rot')} format={(v) => v + '°'} />
        <Field label="Mode de fusion"><Select value={l.blend} onChange={(v) => up({ blend: v })} options={BLENDS} /></Field>
      </Section>
      {l.type === 'text' && (
        <Section title="Typographie">
          <TextArea value={l.text} onChange={(e) => up({ text: e.target.value }, 'text')} className="min-h-[60px]" />
          <Field label="Police">
            <div className="grid max-h-44 grid-cols-2 gap-1 overflow-y-auto">
              {FONTS.map((ft) => (
                <button key={ft.id} onClick={() => up({ font: ft.id })} className={cx('truncate rounded-md border px-2 py-1.5 text-left text-base', l.font === ft.id ? 'border-ink-50 bg-ink-800' : 'border-ink-700 hover:border-ink-500')} style={{ fontFamily: ft.family }}>{ft.label}</button>
              ))}
            </div>
          </Field>
          <Slider label="Taille" value={l.size ?? 80} min={m * 0.01} max={m * 0.5} step={1} onChange={(v) => up({ size: v }, 'size')} format={(v) => Math.round(v) + ' px'} />
          <Slider label="Largeur du bloc" value={l.w} min={m * 0.05} max={doc.width * 1.4} step={1} onChange={(v) => up({ w: v }, 'w')} format={(v) => Math.round(v) + ' px'} />
          <div className="grid grid-cols-2 gap-2">
            <Segmented value={l.align ?? 'left'} onChange={(v) => up({ align: v as CanvasTextAlign })} options={[{ value: 'left', label: 'G' }, { value: 'center', label: 'C' }, { value: 'right', label: 'D' }]} />
            <Segmented value={String(l.weight ?? 400)} onChange={(v) => up({ weight: Number(v) })} options={[{ value: '400', label: 'Reg' }, { value: '800', label: 'Gras' }]} />
          </div>
          <Toggle label="Majuscules" checked={!!l.uppercase} onChange={(v) => up({ uppercase: v })} />
          <ColorField label="Couleur" value={l.color ?? '#ffffff'} onChange={(c) => up({ color: c }, 'color')} />
          <Slider label="Espacement des lettres" value={l.letterSpacing ?? 0} min={-m * 0.01} max={m * 0.05} step={0.5} onChange={(v) => up({ letterSpacing: v }, 'ls')} format={(v) => v.toFixed(0)} />
          <Slider label="Interligne" value={l.lineHeight ?? 1.05} min={0.7} max={2} onChange={(v) => up({ lineHeight: v }, 'lh')} />
          <Slider label="Contour" value={l.stroke ?? 0} min={0} max={m * 0.02} step={0.5} onChange={(v) => up({ stroke: v }, 'st')} format={(v) => v.toFixed(0)} />
          {(l.stroke ?? 0) > 0 && <ColorField label="Couleur du contour" value={l.strokeColor ?? '#000000'} onChange={(c) => up({ strokeColor: c }, 'sc')} swatches={[]} />}
          <Slider label="Ombre portée" value={l.shadow ?? 0} min={0} max={m * 0.05} step={1} onChange={(v) => up({ shadow: v }, 'sh')} format={(v) => v.toFixed(0)} />
        </Section>
      )}
      {l.type === 'image' && (
        <Section title="Image & filtres">
          <Segmented value={l.fit ?? 'contain'} onChange={(v) => up({ fit: v })} options={[{ value: 'cover', label: 'Remplir' }, { value: 'contain', label: 'Contenir' }, { value: 'stretch', label: 'Étirer' }]} />
          <Slider label="Luminosité" value={f.brightness} min={0} max={200} step={1} onChange={(v) => up({ filters: { ...f, brightness: v } }, 'fb')} format={(v) => v + '%'} />
          <Slider label="Contraste" value={f.contrast} min={0} max={200} step={1} onChange={(v) => up({ filters: { ...f, contrast: v } }, 'fc')} format={(v) => v + '%'} />
          <Slider label="Saturation" value={f.saturate} min={0} max={200} step={1} onChange={(v) => up({ filters: { ...f, saturate: v } }, 'fs')} format={(v) => v + '%'} />
          <Slider label="Noir & blanc" value={f.grayscale} min={0} max={100} step={1} onChange={(v) => up({ filters: { ...f, grayscale: v } }, 'fg')} format={(v) => v + '%'} />
          <Slider label="Flou" value={f.blur} min={0} max={40} step={0.5} onChange={(v) => up({ filters: { ...f, blur: v } }, 'fbl')} format={(v) => v + ' px'} />
          <Slider label="Teinte" value={f.hue} min={-180} max={180} step={1} onChange={(v) => up({ filters: { ...f, hue: v } }, 'fh')} format={(v) => v + '°'} />
          <FileButton size="sm" className="w-full" accept="image/*" onFile={async (file) => up({ src: await importImage(file, 3000) })}><ImagePlus size={14} /> Remplacer</FileButton>
        </Section>
      )}
      {l.type === 'shape' && (
        <Section title="Forme">
          <Segmented value={l.shape ?? 'rect'} onChange={(v) => up({ shape: v })} options={[{ value: 'rect', label: 'Rect.' }, { value: 'ellipse', label: 'Ellipse' }, { value: 'gradient', label: 'Dégradé' }]} />
          <ColorField label={l.shape === 'gradient' ? 'Couleur début' : 'Remplissage'} value={(l.fill ?? '#ffffff').startsWith('#') ? l.fill! : '#000000'} onChange={(c) => up({ fill: c }, 'fill')} />
          {l.shape === 'gradient' && (
            <>
              <ColorField label="Couleur fin" value={(l.fill2 ?? '#000000').startsWith('#') ? l.fill2! : '#000000'} onChange={(c) => up({ fill2: c }, 'fill2')} swatches={[]} />
              <Slider label="Angle" value={l.angle ?? 90} min={0} max={360} step={1} onChange={(v) => up({ angle: v }, 'ang')} format={(v) => v + '°'} />
            </>
          )}
          {l.shape === 'rect' && <Slider label="Arrondi" value={l.radius ?? 0} min={0} max={m * 0.2} step={1} onChange={(v) => up({ radius: v }, 'rad')} format={(v) => v.toFixed(0)} />}
        </Section>
      )}
      <div className="flex gap-2 p-4">
        <Button size="sm" variant="subtle" className="flex-1" onClick={duplicate}><Copy size={14} /> Dupliquer</Button>
        <Button size="sm" variant="danger" className="flex-1" onClick={remove}><Trash2 size={14} /> Supprimer</Button>
      </div>
    </div>
  )
}
