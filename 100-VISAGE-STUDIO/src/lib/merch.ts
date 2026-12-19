import type { Artist, DesignLayer, GarmentDesign } from './types'
import { defaultDesign, getGarment } from '../three/garments'
import { getBody } from '../three/body'
import { uid } from './util'

/** Prépare un vêtement aux couleurs et au logo d'un artiste */
export function artistDesign(artist: Artist, garmentId: string, mannequin: GarmentDesign['mannequin'] = 'male'): GarmentDesign {
  const body = getBody(mannequin)
  const g = getGarment(garmentId)
  const d = defaultDesign(garmentId, mannequin, body)
  const [c1, c2, c3] = artist.colors
  d.zones = Object.fromEntries(Object.entries(d.zones).map(([z, s]) => [z, { ...s, color: /cords|zip/.test(z) ? (c2 ?? s.color) : /trim|panel/.test(z) ? (c3 ?? c2 ?? s.color) : (c1 ?? s.color) }]))
  d.seams = { ...d.seams, color: c3 ?? '#3a3a3a' }
  const pl = g.placements(body)
  const main = pl.find((p) => ['center', 'forehead', 'front'].includes(p.id)) ?? pl[0]
  const back = pl.find((p) => p.id === 'back')
  const mk = (p: typeof main, size = p.size): DesignLayer => artist.logo
    ? { id: uid(), kind: 'image', name: `Logo ${artist.name}`, src: artist.logo, part: p.part, theta: p.theta, y: p.y, size, rotation: 0, aspect: 1, visible: true, opacity: 1 }
    : { id: uid(), kind: 'text', name: `${artist.name}`, text: artist.name, font: artist.font, color: c2 ?? '#f2f2f0', outline: '#000000', outlineWidth: 0, letterSpacing: 2, weight: 400, arc: 0, part: p.part, theta: p.theta, y: p.y, size, rotation: 0, aspect: 1, visible: true, opacity: 1 }
  d.layers = [mk(main), ...(back ? [mk(back, back.size * 0.8)] : [])]
  return d
}
