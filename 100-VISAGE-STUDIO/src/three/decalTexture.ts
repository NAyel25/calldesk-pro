import * as THREE from 'three'
import type { DesignLayer } from '../lib/types'
import { ensureFont, fontFamily } from '../lib/fonts'
import { loadImage } from '../lib/util'

export interface DecalTex {
  texture: THREE.Texture
  aspect: number
}

const cache = new Map<string, Promise<DecalTex>>()

const keyOf = (l: DesignLayer) =>
  l.kind === 'image' ? 'img:' + (l.src?.length ?? 0) + ':' + (l.src?.slice(-64) ?? '') : ['txt', l.text, l.font, l.color, l.outline, l.outlineWidth, l.letterSpacing, l.weight, l.arc].join('|')

/** Rend un calque texte dans un canvas (contour, espacement, texte en arc) */
export async function renderTextCanvas(l: DesignLayer): Promise<HTMLCanvasElement> {
  const size = 220
  const weight = l.weight ?? 400
  await ensureFont(l.font, weight, size)
  const font = `${weight} ${size}px ${fontFamily(l.font)}`
  const lines = (l.text || ' ').split('\n')
  const m = document.createElement('canvas').getContext('2d')!
  m.font = font
  const spacing = (l.letterSpacing ?? 0) * (size / 40)
  const lineW = (s: string) => [...s].reduce((a, ch) => a + m.measureText(ch).width + spacing, -spacing)
  const maxW = Math.max(...lines.map(lineW), 10)
  const lh = size * 1.12
  const arc = l.arc ?? 0
  const outline = l.outlineWidth ?? 0
  const pad = size * 0.25 + outline * 2
  const arcLift = arc ? maxW * Math.abs(arc) * 0.35 : 0
  const c = document.createElement('canvas')
  c.width = Math.ceil(maxW + pad * 2)
  c.height = Math.ceil(lh * lines.length + pad * 2 + arcLift)
  const ctx = c.getContext('2d')!
  ctx.font = font
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  const drawChar = (ch: string, x: number, y: number, rot: number) => {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(rot)
    if (outline > 0) {
      ctx.strokeStyle = l.outline ?? '#000'
      ctx.lineWidth = outline * (size / 40)
      ctx.strokeText(ch, 0, 0)
    }
    ctx.fillStyle = l.color ?? '#fff'
    ctx.fillText(ch, 0, 0)
    ctx.restore()
  }
  lines.forEach((line, li) => {
    const w = lineW(line)
    let x = (c.width - w) / 2
    const baseY = pad + lh * (li + 0.5) + (arc > 0 ? arcLift : 0)
    for (const ch of line) {
      const cw = m.measureText(ch).width
      const cx = x + cw / 2
      const t = (cx - c.width / 2) / (maxW / 2 || 1) // -1 → 1
      const y = baseY - (arc ? (1 - t * t) * arcLift * Math.sign(arc) : 0)
      const rot = arc ? t * arc * 0.9 : 0
      ctx.textAlign = 'center'
      drawChar(ch, cx, y, rot)
      x += cw + spacing
    }
  })
  return c
}

export function decalTexture(l: DesignLayer): Promise<DecalTex> {
  const key = keyOf(l)
  let p = cache.get(key)
  if (!p) {
    p = (async () => {
      let tex: THREE.Texture
      let aspect = 1
      if (l.kind === 'image' && l.src) {
        const img = await loadImage(l.src)
        tex = new THREE.Texture(img)
        aspect = img.naturalHeight / Math.max(1, img.naturalWidth)
      } else {
        const c = await renderTextCanvas(l)
        tex = new THREE.CanvasTexture(c)
        aspect = c.height / c.width
      }
      tex.colorSpace = THREE.SRGBColorSpace
      tex.anisotropy = 8
      tex.needsUpdate = true
      return { texture: tex, aspect }
    })()
    cache.set(key, p)
    if (cache.size > 120) cache.delete(cache.keys().next().value!)
  }
  return p
}
