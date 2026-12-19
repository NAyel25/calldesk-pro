export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)

export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

export const deepClone = <T,>(v: T): T => structuredClone(v)

export const todayISO = () => new Date().toISOString().slice(0, 10)

export const formatDate = (iso: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) =>
  new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', opts)

export const daysUntil = (iso: string) => {
  const d = new Date(iso + 'T00:00:00').getTime()
  const t = new Date(todayISO() + 'T00:00:00').getTime()
  return Math.round((d - t) / 86400000)
}

export const timeAgo = (ts: number) => {
  const s = Math.round((Date.now() - ts) / 1000)
  if (s < 60) return "à l'instant"
  if (s < 3600) return `il y a ${Math.round(s / 60)} min`
  if (s < 86400) return `il y a ${Math.round(s / 3600)} h`
  return `il y a ${Math.round(s / 86400)} j`
}

export function readFileAsDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result))
    r.onerror = () => reject(r.error)
    r.readAsDataURL(file)
  })
}

/** Réduit une image trop lourde (garde la transparence PNG). SVG rasterisé en PNG. */
export async function importImage(file: File, maxSize = 2048): Promise<string> {
  const url = await readFileAsDataURL(file)
  const img = await loadImage(url)
  const w0 = img.naturalWidth || 1024
  const h0 = img.naturalHeight || 1024
  const k = Math.min(1, maxSize / Math.max(w0, h0))
  const isSvg = file.type.includes('svg')
  if (k === 1 && !isSvg && file.size < 1.5e6) return url
  const c = document.createElement('canvas')
  c.width = Math.round(w0 * (isSvg ? Math.max(1, 1024 / Math.max(w0, h0)) : k))
  c.height = Math.round(h0 * (isSvg ? Math.max(1, 1024 / Math.max(w0, h0)) : k))
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  return file.type.includes('jpeg') || file.type.includes('jpg') ? c.toDataURL('image/jpeg', 0.92) : c.toDataURL('image/png')
}

const imgCache = new Map<string, Promise<HTMLImageElement>>()
export function loadImage(src: string): Promise<HTMLImageElement> {
  let p = imgCache.get(src)
  if (!p) {
    p = new Promise((resolve, reject) => {
      const img = new Image()
      img.crossOrigin = 'anonymous'
      img.onload = () => resolve(img)
      img.onerror = reject
      img.src = src
    })
    imgCache.set(src, p)
    if (imgCache.size > 200) imgCache.delete(imgCache.keys().next().value!)
  }
  return p
}

export function downloadDataURL(dataURL: string, filename: string) {
  const a = document.createElement('a')
  a.href = dataURL
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  downloadDataURL(url, filename)
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

export const slugify = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'export'

/** Texte lisible (noir ou blanc) sur une couleur donnée */
export function contrastOn(hex: string) {
  const h = hex.replace('#', '')
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16)
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255
  return (r * 299 + g * 587 + b * 114) / 1000 > 140 ? '#0a0a0a' : '#f5f5f5'
}
