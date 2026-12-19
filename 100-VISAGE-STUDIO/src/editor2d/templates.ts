import type { Artist, Doc2D, Layer2D, Release, VisualKind } from '../lib/types'
import { uid, formatDate } from '../lib/util'

export interface Format { id: string; label: string; width: number; height: number; kind: VisualKind; group: string }

export const FORMATS: Format[] = [
  { id: 'cover', label: 'Pochette (3000×3000)', width: 3000, height: 3000, kind: 'cover', group: 'Streaming' },
  { id: 'ig-post', label: 'Instagram post 4:5', width: 1080, height: 1350, kind: 'promo', group: 'Instagram' },
  { id: 'ig-square', label: 'Instagram carré', width: 1080, height: 1080, kind: 'promo', group: 'Instagram' },
  { id: 'story', label: 'Story / Reels', width: 1080, height: 1920, kind: 'promo', group: 'Instagram' },
  { id: 'tiktok', label: 'TikTok', width: 1080, height: 1920, kind: 'promo', group: 'TikTok' },
  { id: 'shorts', label: 'YouTube Shorts', width: 1080, height: 1920, kind: 'promo', group: 'YouTube' },
  { id: 'yt-thumb', label: 'Miniature YouTube', width: 1280, height: 720, kind: 'promo', group: 'YouTube' },
  { id: 'yt-banner', label: 'Bannière YouTube', width: 2560, height: 1440, kind: 'promo', group: 'YouTube' },
  { id: 'canvas', label: 'Spotify Canvas 9:16', width: 1080, height: 1920, kind: 'promo', group: 'Streaming' },
  { id: 'x-header', label: 'Bannière X / Twitter', width: 1500, height: 500, kind: 'promo', group: 'Réseaux' },
]
export const getFormat = (id: string) => FORMATS.find((f) => f.id === id) ?? FORMATS[0]

export interface TemplateCtx {
  artist?: Artist
  release?: Release
  format: Format
  image?: string // photo artiste ou rendu merch
}

export interface Template { id: string; label: string; kind: VisualKind | 'both'; build: (c: TemplateCtx) => Doc2D }

const L = (p: Partial<Layer2D> & Pick<Layer2D, 'type'>): Layer2D => ({
  id: uid(), name: p.type === 'text' ? 'Texte' : p.type === 'image' ? 'Image' : 'Forme', x: 0, y: 0, w: 100, h: 100, rotation: 0, opacity: 1, blend: 'source-over', visible: true, locked: false, ...p,
})

const baseDoc = (f: Format, extra: Partial<Doc2D> = {}): Doc2D => ({
  width: f.width, height: f.height,
  background: { type: 'solid', color: '#0b0b0b', color2: '#2a2a2a', angle: 90 },
  effects: { grain: 0.4, vignette: 0.35, scanlines: 0, duotone: false, duoDark: '#0b0b0b', duoLight: '#f2f2f0', chroma: 0 },
  layers: [], ...extra,
})

const typeLabel: Record<string, string> = { single: 'SINGLE', ep: 'EP', album: 'ALBUM', clip: 'CLIP', campaign: 'CAMPAGNE', teaser: 'TEASER', live: 'LIVE', merch: 'MERCH' }
const title = (c: TemplateCtx) => (c.release?.title ?? 'TITRE').toUpperCase()
const artistN = (c: TemplateCtx) => (c.artist?.name ?? 'ARTISTE').toUpperCase()
const accent = (c: TemplateCtx) => c.artist?.colors[2] ?? '#8b0000'
const light = (c: TemplateCtx) => c.artist?.colors[1] ?? '#f2f2f0'
const font = (c: TemplateCtx) => c.artist?.font ?? 'Anton'
const date = (c: TemplateCtx) => (c.release?.date ? formatDate(c.release.date, { day: '2-digit', month: 'long', year: 'numeric' }).toUpperCase() : 'BIENTÔT')

function photo(c: TemplateCtx, W: number, H: number, extra: Partial<Layer2D> = {}): Layer2D[] {
  return c.image ? [L({ type: 'image', name: 'Photo', src: c.image, x: 0, y: 0, w: W, h: H, fit: 'cover', filters: { brightness: 90, contrast: 115, saturate: 0, grayscale: 100, blur: 0, hue: 0 }, ...extra })] : []
}

function logoOrName(c: TemplateCtx, x: number, y: number, w: number, size: number, align: CanvasTextAlign = 'left'): Layer2D {
  if (c.artist?.logo) return L({ type: 'image', name: 'Logo artiste', src: c.artist.logo, x: align === 'center' ? x - w / 2 : x, y, w, h: w * 0.4, fit: 'contain' })
  return L({ type: 'text', name: 'Artiste', text: artistN(c), font: font(c), size, color: light(c), x: align === 'center' ? x - w / 2 : x, y, w, h: size * 1.1, align, letterSpacing: size * 0.04 })
}

export const TEMPLATES: Template[] = [
  {
    id: 'blank', label: 'Vierge', kind: 'both',
    build: (c) => baseDoc(c.format, { effects: { grain: 0, vignette: 0, scanlines: 0, duotone: false, duoDark: '#0b0b0b', duoLight: '#f2f2f0', chroma: 0 } }),
  },
  {
    id: 'minimal', label: 'Minimal noir', kind: 'both',
    build: (c) => {
      const { width: W, height: H } = c.format
      const m = Math.min(W, H)
      return baseDoc(c.format, {
        layers: [
          ...photo(c, W, H, { opacity: 0.55 }),
          L({ type: 'shape', name: 'Dégradé bas', shape: 'gradient', fill: 'rgba(11,11,11,0)', fill2: 'rgba(11,11,11,0.95)', angle: 90, x: 0, y: H * 0.45, w: W, h: H * 0.55 }),
          logoOrName(c, m * 0.07, m * 0.07, m * 0.4, m * 0.06),
          L({ type: 'text', name: 'Titre', text: title(c), font: 'Anton', size: m * 0.14, color: light(c), x: m * 0.07, y: H - m * 0.31, w: W - m * 0.14, h: m * 0.15, letterSpacing: 2 }),
          L({ type: 'text', name: 'Sous-titre', text: typeLabel[c.release?.type ?? 'single'], font: 'Inter', weight: 600, size: m * 0.028, color: '#9a9a9a', x: m * 0.07, y: H - m * 0.13, w: W, h: m * 0.04, letterSpacing: m * 0.012 }),
        ],
      })
    },
  },
  {
    id: 'gothic', label: 'Gothique centré', kind: 'both',
    build: (c) => {
      const { width: W, height: H } = c.format
      const m = Math.min(W, H)
      return baseDoc(c.format, {
        background: { type: 'radial', color: '#262626', color2: '#050505', angle: 0 },
        effects: { grain: 0.7, vignette: 0.6, scanlines: 0, duotone: false, duoDark: '#0b0b0b', duoLight: '#f2f2f0', chroma: 0 },
        layers: [
          ...photo(c, W, H, { opacity: 0.8 }),
          L({ type: 'text', name: 'Titre', text: c.release?.title ?? 'Titre', font: 'UnifrakturMaguntia', size: m * 0.16, color: light(c), x: W * 0.05, y: H / 2 - m * 0.1, w: W * 0.9, h: m * 0.18, align: 'center', shadow: m * 0.02 }),
          L({ type: 'text', name: 'Artiste', text: artistN(c), font: 'Inter', weight: 800, size: m * 0.03, color: light(c), x: 0, y: H - m * 0.1, w: W, h: m * 0.04, align: 'center', letterSpacing: m * 0.02 }),
        ],
      })
    },
  },
  {
    id: 'typo', label: 'Typo géante', kind: 'both',
    build: (c) => {
      const { width: W, height: H } = c.format
      const m = Math.min(W, H)
      const t = title(c)
      return baseDoc(c.format, {
        background: { type: 'solid', color: light(c), color2: '#fff', angle: 0 },
        effects: { grain: 0.5, vignette: 0, scanlines: 0, duotone: false, duoDark: '#0b0b0b', duoLight: '#f2f2f0', chroma: 0 },
        layers: [
          L({ type: 'text', name: 'Titre géant', text: `${t}\n${t}\n${t}`, font: 'Anton', size: m * 0.26, lineHeight: 0.92, color: '#0b0b0b', x: -m * 0.02, y: H * 0.06, w: W * 1.2, h: m * 0.75 }),
          L({ type: 'shape', name: 'Bandeau', shape: 'rect', fill: accent(c), x: 0, y: H * 0.8, w: W, h: m * 0.09 }),
          L({ type: 'text', name: 'Artiste', text: `${artistN(c)} — ${typeLabel[c.release?.type ?? 'single']}`, font: 'Inter', weight: 800, size: m * 0.036, color: '#f2f2f0', x: m * 0.05, y: H * 0.8 + m * 0.025, w: W, h: m * 0.04, letterSpacing: m * 0.01 }),
        ],
      })
    },
  },
  {
    id: 'frame', label: 'Cadre photo', kind: 'both',
    build: (c) => {
      const { width: W, height: H } = c.format
      const m = Math.min(W, H)
      const p = m * 0.07
      return baseDoc(c.format, {
        background: { type: 'solid', color: '#f2f2f0', color2: '#fff', angle: 0 },
        effects: { grain: 0.35, vignette: 0, scanlines: 0, duotone: false, duoDark: '#0b0b0b', duoLight: '#f2f2f0', chroma: 0 },
        layers: [
          L({ type: 'shape', name: 'Cadre', shape: 'rect', fill: '#0b0b0b', x: p, y: p, w: W - p * 2, h: H - p * 4 }),
          ...photo(c, W - p * 2, H - p * 4, { x: p, y: p }),
          L({ type: 'text', name: 'Artiste', text: artistN(c), font: 'Anton', size: m * 0.06, color: '#0b0b0b', x: p, y: H - p * 2.4, w: W / 2, h: m * 0.07 }),
          L({ type: 'text', name: 'Titre', text: title(c), font: 'Inter', weight: 600, size: m * 0.03, color: '#0b0b0b', x: W / 2, y: H - p * 2.1, w: W / 2 - p, h: m * 0.04, align: 'right', letterSpacing: m * 0.006 }),
        ],
      })
    },
  },
  {
    id: 'out-now', label: 'OUT NOW', kind: 'promo',
    build: (c) => {
      const { width: W, height: H } = c.format
      const m = Math.min(W, H)
      return baseDoc(c.format, {
        layers: [
          ...photo(c, W, H, { opacity: 0.7 }),
          L({ type: 'shape', name: 'Voile', shape: 'gradient', fill: 'rgba(0,0,0,0.1)', fill2: 'rgba(0,0,0,0.9)', angle: 90, x: 0, y: 0, w: W, h: H }),
          L({ type: 'text', name: 'OUT NOW', text: 'OUT NOW', font: 'Anton', size: m * 0.2, color: light(c), x: 0, y: H * 0.36, w: W, h: m * 0.21, align: 'center' }),
          L({ type: 'text', name: 'Titre', text: `${artistN(c)} — ${title(c)}`, font: 'Inter', weight: 800, size: m * 0.045, color: light(c), x: W * 0.05, y: H * 0.36 + m * 0.24, w: W * 0.9, h: m * 0.06, align: 'center', letterSpacing: m * 0.005 }),
          L({ type: 'shape', name: 'Bouton', shape: 'rect', radius: m * 0.04, fill: light(c), x: W / 2 - m * 0.22, y: H * 0.8, w: m * 0.44, h: m * 0.08 }),
          L({ type: 'text', name: 'CTA', text: 'DISPONIBLE PARTOUT', font: 'Inter', weight: 800, size: m * 0.028, color: '#0b0b0b', x: W / 2 - m * 0.22, y: H * 0.8 + m * 0.025, w: m * 0.44, h: m * 0.035, align: 'center', letterSpacing: m * 0.004 }),
        ],
      })
    },
  },
  {
    id: 'teaser', label: 'Teaser / date', kind: 'promo',
    build: (c) => {
      const { width: W, height: H } = c.format
      const m = Math.min(W, H)
      return baseDoc(c.format, {
        background: { type: 'radial', color: '#1f1f1f', color2: '#050505', angle: 0 },
        effects: { grain: 0.6, vignette: 0.5, scanlines: 0.25, duotone: false, duoDark: '#0b0b0b', duoLight: '#f2f2f0', chroma: 0.4 },
        layers: [
          ...photo(c, W, H, { opacity: 0.45 }),
          logoOrName(c, W / 2, H * 0.12, m * 0.5, m * 0.08, 'center'),
          L({ type: 'text', name: 'Titre', text: title(c), font: font(c), size: m * 0.13, color: light(c), x: W * 0.05, y: H * 0.42, w: W * 0.9, h: m * 0.14, align: 'center' }),
          L({ type: 'shape', name: 'Ligne', shape: 'rect', fill: accent(c), x: W / 2 - m * 0.12, y: H * 0.42 + m * 0.2, w: m * 0.24, h: m * 0.008 }),
          L({ type: 'text', name: 'Date', text: date(c), font: 'Inter', weight: 800, size: m * 0.045, color: light(c), x: 0, y: H * 0.42 + m * 0.25, w: W, h: m * 0.05, align: 'center', letterSpacing: m * 0.012 }),
        ],
      })
    },
  },
  {
    id: 'merch-drop', label: 'Merch drop', kind: 'promo',
    build: (c) => {
      const { width: W, height: H } = c.format
      const m = Math.min(W, H)
      return baseDoc(c.format, {
        background: { type: 'gradient', color: '#1a1a1a', color2: '#060606', angle: 90 },
        effects: { grain: 0.4, vignette: 0.4, scanlines: 0, duotone: false, duoDark: '#0b0b0b', duoLight: '#f2f2f0', chroma: 0 },
        layers: [
          L({ type: 'text', name: 'DROP', text: 'DROP', font: 'Anton', size: m * 0.42, color: '#202020', x: 0, y: H * 0.08, w: W, h: m * 0.43, align: 'center' }),
          ...(c.image ? [L({ type: 'image', name: 'Merch', src: c.image, x: W / 2 - m * 0.36, y: H / 2 - m * 0.42, w: m * 0.72, h: m * 0.9, fit: 'contain' })] : []),
          logoOrName(c, W / 2, H - m * 0.3, m * 0.4, m * 0.06, 'center'),
          L({ type: 'text', name: 'Date', text: c.release ? date(c) : 'BIENTÔT DISPONIBLE', font: 'Inter', weight: 800, size: m * 0.032, color: '#9a9a9a', x: 0, y: H - m * 0.13, w: W, h: m * 0.04, align: 'center', letterSpacing: m * 0.012 }),
        ],
      })
    },
  },
]

export function templatesFor(kind: VisualKind) {
  return TEMPLATES.filter((t) => t.kind === 'both' || t.kind === kind)
}

export function newLayer(type: Layer2D['type'], doc: Doc2D, extra: Partial<Layer2D> = {}): Layer2D {
  const m = Math.min(doc.width, doc.height)
  if (type === 'text') return L({ type, text: 'TEXTE', font: 'Anton', size: m * 0.1, color: '#f2f2f0', x: doc.width * 0.1, y: doc.height * 0.4, w: doc.width * 0.8, h: m * 0.11, align: 'center', ...extra })
  if (type === 'shape') return L({ type, shape: 'rect', fill: '#f2f2f0', x: doc.width * 0.35, y: doc.height * 0.35, w: m * 0.3, h: m * 0.3, ...extra })
  return L({ type, x: doc.width * 0.2, y: doc.height * 0.2, w: m * 0.6, h: m * 0.6, fit: 'contain', filters: { brightness: 100, contrast: 100, saturate: 100, grayscale: 0, blur: 0, hue: 0 }, ...extra })
}
