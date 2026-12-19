import type { Doc2D, Layer2D } from '../lib/types'
import { ensureFont, fontFamily } from '../lib/fonts'
import { loadImage } from '../lib/util'

const DEFAULT_FILTERS = { brightness: 100, contrast: 100, saturate: 100, grayscale: 0, blur: 0, hue: 0 }

export function wrapLines(ctx: CanvasRenderingContext2D, l: Layer2D): string[] {
  const raw = (l.uppercase ? (l.text ?? '').toUpperCase() : l.text ?? '').split('\n')
  const out: string[] = []
  for (const para of raw) {
    const words = para.split(' ')
    let line = ''
    for (const w of words) {
      const test = line ? line + ' ' + w : w
      if (ctx.measureText(test).width > l.w && line) {
        out.push(line)
        line = w
      } else line = test
    }
    out.push(line)
  }
  return out
}

function setTextStyle(ctx: CanvasRenderingContext2D, l: Layer2D) {
  ctx.font = `${l.weight ?? 400} ${l.size ?? 80}px ${fontFamily(l.font)}`
  ;(ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = `${l.letterSpacing ?? 0}px`
}

/** Hauteur réelle d'un calque texte (pour la sélection) */
export function measureText(l: Layer2D): number {
  const ctx = document.createElement('canvas').getContext('2d')!
  setTextStyle(ctx, l)
  return wrapLines(ctx, l).length * (l.size ?? 80) * (l.lineHeight ?? 1.05)
}

export async function prepareDoc(doc: Doc2D) {
  await Promise.all(doc.layers.filter((l) => l.type === 'text').map((l) => ensureFont(l.font, l.weight ?? 400)))
  await Promise.all(doc.layers.filter((l) => l.type === 'image' && l.src).map((l) => loadImage(l.src!).catch(() => null)))
}

let noiseTile: HTMLCanvasElement | null = null
function getNoise() {
  if (noiseTile) return noiseTile
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const ctx = c.getContext('2d')!
  const img = ctx.createImageData(256, 256)
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.random() * 255
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v
    img.data[i + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  noiseTile = c
  return c
}

const hexRGB = (h: string) => {
  const n = parseInt(h.replace('#', ''), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

async function drawLayer(ctx: CanvasRenderingContext2D, l: Layer2D) {
  ctx.save()
  ctx.globalAlpha = l.opacity
  ctx.globalCompositeOperation = l.blend || 'source-over'
  ctx.translate(l.x + l.w / 2, l.y + l.h / 2)
  ctx.rotate((l.rotation * Math.PI) / 180)
  ctx.translate(-l.w / 2, -l.h / 2)
  if (l.type === 'image' && l.src) {
    const img = await loadImage(l.src).catch(() => null)
    if (img) {
      const f = { ...DEFAULT_FILTERS, ...l.filters }
      ctx.filter = `brightness(${f.brightness}%) contrast(${f.contrast}%) saturate(${f.saturate}%) grayscale(${f.grayscale}%) blur(${f.blur}px) hue-rotate(${f.hue}deg)`
      const iw = img.naturalWidth, ih = img.naturalHeight
      if (l.fit === 'stretch') ctx.drawImage(img, 0, 0, l.w, l.h)
      else {
        const k = l.fit === 'contain' ? Math.min(l.w / iw, l.h / ih) : Math.max(l.w / iw, l.h / ih)
        const dw = iw * k, dh = ih * k
        ctx.beginPath()
        ctx.rect(0, 0, l.w, l.h)
        ctx.clip()
        ctx.drawImage(img, (l.w - dw) / 2, (l.h - dh) / 2, dw, dh)
      }
      ctx.filter = 'none'
    }
  } else if (l.type === 'shape') {
    if (l.shape === 'gradient') {
      const a = ((l.angle ?? 90) * Math.PI) / 180
      const cx = l.w / 2, cy = l.h / 2, r = Math.hypot(l.w, l.h) / 2
      const g = ctx.createLinearGradient(cx - Math.cos(a) * r, cy - Math.sin(a) * r, cx + Math.cos(a) * r, cy + Math.sin(a) * r)
      g.addColorStop(0, l.fill ?? '#000')
      g.addColorStop(1, l.fill2 ?? 'rgba(0,0,0,0)')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, l.w, l.h)
    } else {
      ctx.fillStyle = l.fill ?? '#fff'
      ctx.beginPath()
      if (l.shape === 'ellipse') ctx.ellipse(l.w / 2, l.h / 2, l.w / 2, l.h / 2, 0, 0, Math.PI * 2)
      else ctx.roundRect(0, 0, l.w, l.h, Math.min(l.radius ?? 0, l.w / 2, l.h / 2))
      ctx.fill()
      if ((l.stroke ?? 0) > 0) {
        ctx.strokeStyle = l.strokeColor ?? '#000'
        ctx.lineWidth = l.stroke!
        ctx.stroke()
      }
    }
  } else if (l.type === 'text') {
    setTextStyle(ctx, l)
    ctx.textBaseline = 'top'
    ctx.textAlign = l.align ?? 'left'
    const lines = wrapLines(ctx, l)
    const lh = (l.size ?? 80) * (l.lineHeight ?? 1.05)
    const x = l.align === 'center' ? l.w / 2 : l.align === 'right' ? l.w : 0
    if ((l.shadow ?? 0) > 0) {
      ctx.shadowColor = l.shadowColor ?? 'rgba(0,0,0,.6)'
      ctx.shadowBlur = l.shadow!
      ctx.shadowOffsetY = l.shadow! * 0.3
    }
    lines.forEach((line, i) => {
      const y = i * lh + (lh - (l.size ?? 80)) / 2
      if ((l.stroke ?? 0) > 0) {
        ctx.lineJoin = 'round'
        ctx.strokeStyle = l.strokeColor ?? '#000'
        ctx.lineWidth = l.stroke!
        ctx.strokeText(line, x, y)
      }
      ctx.fillStyle = l.color ?? '#fff'
      ctx.fillText(line, x, y)
    })
  }
  ctx.restore()
}

/** Rendu complet d'un document à l'échelle donnée (1 = pleine résolution) */
export async function renderDoc(canvas: HTMLCanvasElement, doc: Doc2D, scale = 1) {
  await prepareDoc(doc)
  canvas.width = Math.round(doc.width * scale)
  canvas.height = Math.round(doc.height * scale)
  const ctx = canvas.getContext('2d', { willReadFrequently: doc.effects.duotone || doc.effects.chroma > 0 })!
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  const { width: W, height: H, background: bg, effects: fx } = doc
  // fond
  if (bg.type === 'solid') ctx.fillStyle = bg.color
  else if (bg.type === 'radial') {
    const g = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.hypot(W, H) / 2)
    g.addColorStop(0, bg.color)
    g.addColorStop(1, bg.color2)
    ctx.fillStyle = g
  } else {
    const a = (bg.angle * Math.PI) / 180
    const r = Math.hypot(W, H) / 2
    const g = ctx.createLinearGradient(W / 2 - Math.cos(a) * r, H / 2 - Math.sin(a) * r, W / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r)
    g.addColorStop(0, bg.color)
    g.addColorStop(1, bg.color2)
    ctx.fillStyle = g
  }
  ctx.fillRect(0, 0, W, H)
  for (const l of doc.layers) if (l.visible) await drawLayer(ctx, l)

  // effets globaux (en pixels réels)
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  const cw = canvas.width, ch = canvas.height
  if (fx.duotone || fx.chroma > 0) {
    const img = ctx.getImageData(0, 0, cw, ch)
    const d = img.data
    if (fx.duotone) {
      const a = hexRGB(fx.duoDark), b = hexRGB(fx.duoLight)
      for (let i = 0; i < d.length; i += 4) {
        const t = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) / 255
        d[i] = a[0] + (b[0] - a[0]) * t
        d[i + 1] = a[1] + (b[1] - a[1]) * t
        d[i + 2] = a[2] + (b[2] - a[2]) * t
      }
    }
    if (fx.chroma > 0) {
      const off = Math.max(1, Math.round(fx.chroma * scale * 6))
      const src = new Uint8ClampedArray(d)
      for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
        const i = (y * cw + x) * 4
        const xr = Math.min(cw - 1, x + off), xb = Math.max(0, x - off)
        d[i] = src[(y * cw + xr) * 4]
        d[i + 2] = src[(y * cw + xb) * 4 + 2]
      }
    }
    ctx.putImageData(img, 0, 0)
  }
  if (fx.scanlines > 0) {
    ctx.fillStyle = `rgba(0,0,0,${fx.scanlines * 0.5})`
    const step = Math.max(2, Math.round(4 * scale * (W / 1080)))
    for (let y = 0; y < ch; y += step) ctx.fillRect(0, y, cw, Math.max(1, step / 2))
  }
  if (fx.vignette > 0) {
    const g = ctx.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * 0.25, cw / 2, ch / 2, Math.hypot(cw, ch) / 2)
    g.addColorStop(0, 'rgba(0,0,0,0)')
    g.addColorStop(1, `rgba(0,0,0,${fx.vignette})`)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, cw, ch)
  }
  if (fx.grain > 0) {
    ctx.save()
    ctx.globalAlpha = fx.grain * 0.35
    ctx.globalCompositeOperation = 'overlay'
    const pat = ctx.createPattern(getNoise(), 'repeat')!
    const k = Math.max(0.5, scale * (W / 2000))
    pat.setTransform(new DOMMatrix().scale(k, k))
    ctx.fillStyle = pat
    ctx.fillRect(0, 0, cw, ch)
    ctx.restore()
  }
}

export async function docToDataURL(doc: Doc2D, scale = 1, type: 'image/png' | 'image/jpeg' = 'image/png') {
  const c = document.createElement('canvas')
  await renderDoc(c, doc, scale)
  return c.toDataURL(type, 0.95)
}

/** Test de clic sur un calque (avec rotation) */
export function hitLayer(l: Layer2D, px: number, py: number) {
  const cx = l.x + l.w / 2, cy = l.y + l.h / 2
  const a = (-l.rotation * Math.PI) / 180
  const dx = px - cx, dy = py - cy
  const x = dx * Math.cos(a) - dy * Math.sin(a), y = dx * Math.sin(a) + dy * Math.cos(a)
  return Math.abs(x) <= l.w / 2 && Math.abs(y) <= l.h / 2
}
