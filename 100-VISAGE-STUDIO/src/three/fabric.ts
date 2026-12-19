import * as THREE from 'three'
import type { SeamStyle, ZoneStyle } from '../lib/types'
import type { TextileDef } from '../lib/textiles'
import { loadImage } from '../lib/util'

// ---------------------------------------------------------------------------
// Cartes de normales procédurales (trame du tissu), répétables.
// ---------------------------------------------------------------------------
const TILE = 256
const normalCache = new Map<string, THREE.Texture>()
const alphaCache = new Map<string, THREE.Texture>()

function rand(seed: number) {
  let s = seed >>> 0
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
}

function heightField(weave: TextileDef['weave']): Float32Array {
  const h = new Float32Array(TILE * TILE)
  const r = rand(42)
  const TAU = Math.PI * 2
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      const u = x / TILE, v = y / TILE
      let val = 0
      switch (weave) {
        case 'plain': { // jersey : mailles en V
          const cx = (u * 16) % 1, cy = (v * 16) % 1
          val = Math.abs(Math.sin((cx + (cy > 0.5 ? 1 - cy : cy)) * Math.PI)) * 0.8 + Math.sin(v * 16 * TAU) * 0.2
          break
        }
        case 'twill': val = 0.5 + 0.5 * Math.sin((u + v) * 24 * TAU); break
        case 'ripstop': {
          const g = 8
          const lx = Math.max(0, 1 - Math.abs(((u * g) % 1) - 0.5) / 0.06)
          const ly = Math.max(0, 1 - Math.abs(((v * g) % 1) - 0.5) / 0.06)
          val = 0.35 + 0.15 * Math.sin(u * 64 * TAU) * Math.sin(v * 64 * TAU) + 0.3 * Math.max(lx, ly)
          break
        }
        case 'mesh': {
          const g = 10
          const cx = ((u * g + (Math.floor(v * g) % 2) * 0.5) % 1) - 0.5, cy = ((v * g) % 1) - 0.5
          const dd = Math.hypot(cx, cy)
          val = dd < 0.28 ? 0 : Math.min(1, (dd - 0.28) * 6)
          break
        }
        case 'knit': { // molleton : boucles + duvet
          const cx = (u * 12) % 1, cy = (v * 18) % 1
          val = 0.6 * Math.sin(cx * Math.PI) * Math.sin(cy * Math.PI) + 0.4 * r()
          break
        }
        case 'rib': val = Math.pow(0.5 + 0.5 * Math.sin(u * 24 * TAU), 0.6); break
        case 'pile': val = r() * 0.6 + 0.2; break
        case 'softshell': val = 0.5 + 0.25 * Math.sin((u * 2 - v) * 30 * TAU) + 0.25 * r(); break
        case 'smooth': val = 0.5 + 0.05 * r(); break
      }
      h[y * TILE + x] = val
    }
  }
  return h
}

export function normalMap(weave: TextileDef['weave']): THREE.Texture {
  const hit = normalCache.get(weave)
  if (hit) return hit
  const h = heightField(weave)
  const c = document.createElement('canvas')
  c.width = c.height = TILE
  const ctx = c.getContext('2d')!
  const img = ctx.createImageData(TILE, TILE)
  const at = (x: number, y: number) => h[((y + TILE) % TILE) * TILE + ((x + TILE) % TILE)]
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * 2
      const dy = (at(x, y + 1) - at(x, y - 1)) * 2
      const len = Math.hypot(dx, dy, 1)
      const i = (y * TILE + x) * 4
      img.data[i] = ((-dx / len) * 0.5 + 0.5) * 255
      img.data[i + 1] = ((dy / len) * 0.5 + 0.5) * 255
      img.data[i + 2] = (1 / len) * 255
      img.data[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 8
  normalCache.set(weave, t)
  return t
}

/** Carte alpha pour le mesh ajouré */
export function meshAlpha(): THREE.Texture {
  const hit = alphaCache.get('mesh')
  if (hit) return hit
  const c = document.createElement('canvas')
  c.width = c.height = TILE
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, TILE, TILE)
  ctx.fillStyle = '#000'
  const g = 10, s = TILE / g
  for (let j = 0; j < g; j++) for (let i = 0; i <= g; i++) {
    ctx.beginPath()
    ctx.arc((i + (j % 2) * 0.5) * s, (j + 0.5) * s, s * 0.2, 0, Math.PI * 2)
    ctx.fill()
  }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  alphaCache.set('mesh', t)
  return t
}

// ---------------------------------------------------------------------------
// Carte de couleur d'une pièce : couleur + imprimé + coutures + ourlets.
// Dessinée dans l'espace "mètres" de la pièce pour garder un motif isotrope.
// ---------------------------------------------------------------------------
export interface PartTextureInfo {
  perimeter: number
  length: number
  seamsU?: number[]
  hems?: ('bottom' | 'top')[]
  stripeU?: number[]
  full: boolean
}

const shade = (hex: string, k: number) => {
  const c = new THREE.Color(hex)
  const hsl = { h: 0, s: 0, l: 0 }
  c.getHSL(hsl)
  c.setHSL(hsl.h, hsl.s, THREE.MathUtils.clamp(hsl.l + k, 0, 1))
  return '#' + c.getHexString()
}

function drawPattern(ctx: CanvasRenderingContext2D, style: ZoneStyle, P: number, L: number, info: PartTextureInfo, img?: HTMLImageElement) {
  const s = style.patternScale
  const pc = style.patternColor
  const r = rand(7)
  ctx.fillStyle = pc
  ctx.strokeStyle = pc
  switch (style.pattern) {
    case 'stripes': {
      const p = 0.07 * s
      for (let y = 0; y < L; y += p) ctx.fillRect(0, y, P, p / 2)
      break
    }
    case 'pinstripe': {
      const p = 0.025 * s
      for (let x = 0; x < P; x += p) ctx.fillRect(x, 0, 0.0018 * s, L)
      break
    }
    case 'sideStripes': {
      const us = info.stripeU ?? [0.25, 0.75]
      for (const u of us) {
        const x = u * P
        const w = 0.012 * s
        ctx.fillRect(x - w * 2.2, 0, w, L)
        ctx.fillRect(x - w * 0.5, 0, w, L)
        ctx.fillRect(x + w * 1.2, 0, w, L)
      }
      break
    }
    case 'checker': {
      const p = 0.05 * s
      for (let y = 0, j = 0; y < L; y += p, j++) for (let x = (j % 2) * p; x < P; x += p * 2) ctx.fillRect(x, y, p, p)
      break
    }
    case 'grid': {
      const p = 0.05 * s
      ctx.lineWidth = 0.003 * s
      for (let x = 0; x < P; x += p) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, L); ctx.stroke() }
      for (let y = 0; y < L; y += p) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(P, y); ctx.stroke() }
      break
    }
    case 'dots': {
      const p = 0.04 * s
      for (let y = p / 2, j = 0; y < L; y += p, j++) for (let x = (j % 2) * (p / 2); x < P; x += p) { ctx.beginPath(); ctx.arc(x, y, p * 0.22, 0, Math.PI * 2); ctx.fill() }
      break
    }
    case 'camo': {
      const tones = [pc, shade(pc, -0.12), shade(style.color, 0.12)]
      for (let k = 0; k < 3; k++) {
        ctx.fillStyle = tones[k]
        const n = Math.round(((P * L) / (0.012 * s * s)) * (0.5 - k * 0.12))
        for (let i = 0; i < n; i++) {
          const x = r() * P, y = r() * L
          const rad = (0.03 + r() * 0.05) * s
          ctx.beginPath()
          for (let a = 0; a <= 12; a++) {
            const ang = (a / 12) * Math.PI * 2
            const rr = rad * (0.6 + 0.5 * Math.sin(ang * 3 + i))
            ctx.lineTo(x + Math.cos(ang) * rr * 1.6, y + Math.sin(ang) * rr)
          }
          ctx.fill()
        }
      }
      break
    }
    case 'tigerStripes': {
      ctx.lineCap = 'round'
      const n = Math.round((L / (0.05 * s)) * 2)
      for (let i = 0; i < n; i++) {
        const y0 = r() * L, x0 = r() * P
        ctx.lineWidth = (0.006 + r() * 0.01) * s
        ctx.beginPath()
        ctx.moveTo(x0, y0)
        ctx.bezierCurveTo(x0 + 0.05 * s, y0 + (r() - 0.5) * 0.04 * s, x0 + 0.1 * s, y0 + (r() - 0.5) * 0.06 * s, x0 + (0.12 + r() * 0.1) * s, y0 + (r() - 0.5) * 0.05 * s)
        ctx.stroke()
      }
      break
    }
    case 'flames': {
      // flammes qui montent depuis le bas (bas = y = L en canvas)
      const w = 0.06 * s
      for (let x = -w; x < P + w; x += w * 0.7) {
        const hgt = (0.12 + r() * 0.18) * s
        ctx.beginPath()
        ctx.moveTo(x - w * 0.6, L)
        ctx.bezierCurveTo(x - w * 0.6, L - hgt * 0.5, x + w * 0.4, L - hgt * 0.6, x + w * 0.1, L - hgt)
        ctx.bezierCurveTo(x + w * 0.9, L - hgt * 0.55, x + w * 0.6, L - hgt * 0.2, x + w * 0.7, L)
        ctx.closePath()
        ctx.fill()
      }
      break
    }
    case 'paisley': {
      const p = 0.07 * s
      ctx.lineWidth = 0.0025 * s
      for (let y = p / 2, j = 0; y < L + p; y += p, j++) for (let x = (j % 2) * (p / 2); x < P + p; x += p) {
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate((j % 2 ? 1 : -1) * 0.6)
        ctx.beginPath()
        ctx.moveTo(0, -p * 0.3)
        ctx.bezierCurveTo(p * 0.28, -p * 0.3, p * 0.28, p * 0.15, 0, p * 0.25)
        ctx.bezierCurveTo(-p * 0.1, p * 0.1, -p * 0.2, -p * 0.1, 0, -p * 0.3)
        ctx.stroke()
        ctx.beginPath(); ctx.arc(p * 0.06, 0, p * 0.06, 0, Math.PI * 2); ctx.fill()
        for (let k = 0; k < 6; k++) { ctx.beginPath(); ctx.arc(p * 0.5 * Math.cos(k), p * 0.5 * Math.sin(k) * 0.6, p * 0.02, 0, Math.PI * 2); ctx.fill() }
        ctx.restore()
      }
      break
    }
    case 'gradient': {
      const g = ctx.createLinearGradient(0, 0, 0, L)
      g.addColorStop(0, style.color)
      g.addColorStop(1, pc)
      ctx.fillStyle = g
      ctx.fillRect(0, 0, P, L)
      break
    }
    case 'noise': {
      const n = Math.round((P * L) / 0.000012)
      for (let i = 0; i < Math.min(n, 60000); i++) {
        ctx.fillStyle = r() > 0.5 ? shade(style.color, 0.08) : shade(style.color, -0.06)
        ctx.fillRect(r() * P, r() * L, 0.0025, 0.0012)
      }
      break
    }
    case 'image': {
      if (!img) break
      const tw = 0.25 * s
      const th = tw * (img.naturalHeight / img.naturalWidth)
      for (let y = 0; y < L; y += th) for (let x = 0; x < P; x += tw) ctx.drawImage(img, x, y, tw, th)
      break
    }
  }
}

function drawSeams(ctx: CanvasRenderingContext2D, seams: SeamStyle, P: number, L: number, info: PartTextureInfo, base: string) {
  const groove = shade(base, -0.1)
  const stitch = seams.style === 'contrast' ? seams.color : seams.color
  const lw = seams.style === 'contrast' ? 0.0028 : 0.0013
  const dash = seams.style === 'contrast' ? [0.006, 0.003] : [0.0045, 0.0025]
  const vLine = (x: number) => {
    ctx.fillStyle = groove
    ctx.globalAlpha = 0.6
    ctx.fillRect(x - 0.0012, 0, 0.0024, L)
    ctx.globalAlpha = 1
    if (seams.style === 'none') return
    ctx.strokeStyle = stitch
    ctx.lineWidth = lw
    ctx.setLineDash(dash)
    const offs = seams.style === 'double' || seams.style === 'contrast' ? [-0.0045, 0.0045] : [0.004]
    if (seams.style === 'flatlock') {
      ctx.setLineDash([])
      ctx.beginPath()
      for (let y = 0; y < L; y += 0.005) { ctx.moveTo(x - 0.004, y); ctx.lineTo(x + 0.004, y + 0.0025) }
      ctx.stroke()
      return
    }
    for (const o of offs) { ctx.beginPath(); ctx.moveTo(x + o, 0); ctx.lineTo(x + o, L); ctx.stroke() }
    ctx.setLineDash([])
  }
  const hLine = (y: number) => {
    if (seams.style === 'none') return
    ctx.strokeStyle = stitch
    ctx.lineWidth = lw
    ctx.setLineDash(dash)
    for (const o of seams.style === 'single' || seams.style === 'flatlock' ? [0] : [-0.004, 0.004]) { ctx.beginPath(); ctx.moveTo(0, y + o); ctx.lineTo(P, y + o); ctx.stroke() }
    ctx.setLineDash([])
  }
  for (const u of info.seamsU ?? []) {
    vLine(u * P)
    if (u === 0) vLine(P)
  }
  if (seams.hems) {
    for (const h of info.hems ?? []) hLine(h === 'bottom' ? L - 0.016 : 0.012)
  }
}

export function buildColorTexture(style: ZoneStyle, seams: SeamStyle, info: PartTextureInfo): THREE.CanvasTexture {
  const P = Math.max(info.perimeter, 0.02)
  const L = Math.max(info.length, 0.02)
  // résolution adaptée à la taille réelle de la pièce
  const px = THREE.MathUtils.clamp(Math.round(Math.max(P, L) * 1400), 256, 2048)
  const W = THREE.MathUtils.clamp(Math.round((px * P) / Math.max(P, L)), 64, 2048)
  const H = THREE.MathUtils.clamp(Math.round((px * L) / Math.max(P, L)), 64, 2048)
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const ctx = c.getContext('2d')!
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  const paint = (img?: HTMLImageElement) => {
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.fillStyle = style.color
    ctx.fillRect(0, 0, W, H)
    ctx.setTransform(W / P, 0, 0, H / L, 0, 0)
    drawPattern(ctx, style, P, L, info, img)
    drawSeams(ctx, seams, P, L, info, style.color)
    tex.needsUpdate = true
  }
  paint()
  if (style.pattern === 'image' && style.patternImage) loadImage(style.patternImage).then(paint).catch(() => {})
  return tex
}
