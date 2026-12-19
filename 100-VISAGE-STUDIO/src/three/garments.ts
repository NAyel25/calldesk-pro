import type { BodyModel } from './body'
import { ease, hang, ringAt, slice, type Ring, type RingOptions } from './rings'
import type { DesignLayer, GarmentDesign, ZoneStyle } from '../lib/types'
import { textile } from '../lib/textiles'

export type Frame = 'torso' | 'armL' | 'armR' | 'legL' | 'legR'

export interface PartSpec {
  key: string
  zone: string
  label: string
  frame: Frame
  rings: Ring[]
  opts: RingOptions
  seamsU?: number[] // coutures verticales (coordonnée u)
  hems?: ('bottom' | 'top')[]
  stripeU?: number[] // position des bandes latérales
}

export interface ExtraSpec {
  kind: 'cord' | 'pull'
  zone: string
  frame: Frame
  from: [number, number, number]
  to: [number, number, number]
  radius: number
}

export interface ZoneDef {
  id: string
  label: string
  default: ZoneStyle
}

export interface Placement {
  id: string
  label: string
  part: string
  theta: number
  y: number
  size: number
}

export type GarmentCategory = 'Hauts' | 'Bas' | 'Tête' | 'Vestes' | 'Ensembles' | 'Accessoires'

export interface GarmentDef {
  id: string
  name: string
  category: GarmentCategory
  description: string
  techName: string
  zones: ZoneDef[]
  variants?: { id: string; label: string }[]
  build: (b: BodyModel, d: GarmentDesign) => { parts: PartSpec[]; extras: ExtraSpec[] }
  placements: (b: BodyModel) => Placement[]
  defaultLayers?: (b: BodyModel) => Omit<DesignLayer, 'id'>[]
  sizes: string[]
  measurements: { label: string; values: number[] }[] // cm par taille (pour la fiche technique)
}

// ---------------------------------------------------------------------------
const Z = (color: string, material: ZoneStyle['material'], extra: Partial<ZoneStyle> = {}): ZoneStyle => ({
  color, material, pattern: 'none', patternColor: '#ffffff', patternScale: 1, ...extra,
})
const wr = (d: GarmentDesign, zone: string, k = 1) => 0.0024 * textile(d.zones[zone]?.material ?? 'cotton').wrinkle * k
const PI = Math.PI
const SIDE_SEAMS = [0.25, 0.75]

/** Corps de haut : bassin → encolure, avec aisance, tombé et encolure */
function topBody(b: BodyModel, o: { from: number; bottom: number; e: number; shoulderExtra?: number; neckE?: number; neckTop?: number; neckDrop?: number; neckPow?: number; flare?: number }) {
  const neckTop = o.neckTop ?? b.y.neckBase + 0.01
  let r = slice(b.torso, o.from, neckTop)
  r = ease(r, (ring) => {
    if (ring.y >= b.y.neckBase - 0.012) return o.neckE ?? 0.014
    const sh = ring.y > b.y.shoulder - 0.1 ? (o.shoulderExtra ?? 0) * Math.min(1, (ring.y - (b.y.shoulder - 0.1)) / 0.06) : 0
    return o.e + sh
  })
  r = hang(r, o.bottom, o.flare ?? 0.008)
  const drop = o.neckDrop ?? 0
  if (drop) {
    const n = r.length
    r[n - 1] = { ...r[n - 1], drop, dropPow: o.neckPow ?? 2 }
    r[n - 2] = { ...r[n - 2], drop: drop * 0.55, dropPow: o.neckPow ?? 2 }
    if (n > 3) r[n - 3] = { ...r[n - 3], drop: drop * 0.2, dropPow: o.neckPow ?? 2 }
  }
  return r
}

/** Bande (col, ceinture, bord-côte) d'après l'anneau d'une pièce */
function band(base: Ring, height: number, e: number, extra: Partial<Ring> = {}): Ring[] {
  return [
    { ...base, ...extra, y: base.y, w: base.w + e, d: base.d + e },
    { ...base, ...extra, y: base.y + height * 0.5, w: base.w + e + 0.002, d: base.d + e + 0.002 },
    { ...base, ...extra, y: base.y + height, w: base.w + e, d: base.d + e },
  ]
}

function sleeves(b: BodyModel, d: GarmentDesign, zone: string, o: { from: number; e: number; flare?: number; folds?: [number, number][] }): PartSpec[] {
  let r = slice(b.arm, o.from, 0.072)
  r = ease(r, (ring) => o.e + (o.flare ?? 0) * Math.max(0, 1 - (ring.y - o.from) / 0.1))
  const mk = (side: 'L' | 'R'): PartSpec => ({
    key: 'sleeve' + side, zone, label: side === 'L' ? 'Manche gauche' : 'Manche droite', frame: side === 'L' ? 'armL' : 'armR',
    rings: r, opts: { radial: 56, levels: 60, wrinkle: wr(d, zone, 1.3), seed: side === 'L' ? 3 : 7, folds: o.folds },
    seamsU: [side === 'L' ? 0.25 : 0.75], hems: ['bottom'],
  })
  return [mk('L'), mk('R')]
}

function cuffs(b: BodyModel, zone: string, from: number, to: number, e: number): PartSpec[] {
  const r = ease(slice(b.arm, from, to), e)
  return (['L', 'R'] as const).map((s) => ({ key: 'cuff' + s, zone, label: s === 'L' ? 'Poignet gauche' : 'Poignet droit', frame: s === 'L' ? 'armL' : 'armR', rings: r, opts: { radial: 48, levels: 12 } }))
}

function hood(b: BodyModel, d: GarmentDesign, zone: string, e = 0.03): PartSpec {
  const head = slice(b.torso, b.y.neck, b.y.top - 0.012)
  const r: Ring[] = [
    { y: b.y.neckBase - 0.005, w: 0.1 + e * 0.6, d: 0.09 + e * 0.5, dz: -0.02 },
    ...ease(head, e, {}).map((x) => ({ ...x, dz: (x.dz ?? 0) - 0.022, d: x.d + 0.006 })),
    { y: b.y.top + 0.012, w: 0.06, d: 0.075, dz: -0.05 },
    { y: b.y.top + 0.026, w: 0.004, d: 0.006, dz: -0.07 },
  ]
  return { key: 'hood', zone, label: 'Capuche', frame: 'torso', rings: r, opts: { radial: 72, levels: 70, thetaStart: 0.78, thetaLength: PI * 2 - 1.56, wrinkle: wr(d, zone, 0.8), seed: 11 }, seamsU: [0.5] }
}

/** Capuche baissée : repliée sur le haut du dos */
function hoodDown(b: BodyModel, d: GarmentDesign, zone: string): PartSpec {
  const base = slice(b.torso, b.y.shoulder - 0.13, b.y.neckBase)
  const r: Ring[] = [
    ...base.map((x, i) => ({ ...x, w: x.w + 0.042 + i * 0.002, d: x.d + 0.05 + i * 0.004, dz: (x.dz ?? 0) - 0.01 })),
    { y: b.y.neckBase + 0.035, w: 0.105, d: 0.1, dz: -0.03 },
    { y: b.y.neckBase + 0.05, w: 0.095, d: 0.088, dz: -0.035 },
  ]
  return { key: 'hood', zone, label: 'Capuche', frame: 'torso', rings: r, opts: { radial: 72, levels: 40, thetaStart: 1.15, thetaLength: PI * 2 - 2.3, wrinkle: wr(d, zone, 1.2), seed: 12 }, seamsU: [0.5] }
}

function pelvis(b: BodyModel, d: GarmentDesign, zone: string, e: number, top = 1.075): PartSpec {
  const r = ease(slice(b.torso, 0.8, top), (ring) => (ring.y < 0.83 ? e * 0.6 : e))
  return { key: 'pelvis', zone, label: 'Bassin', frame: 'torso', rings: r, opts: { radial: 72, levels: 40, wrinkle: wr(d, zone, 0.6), seed: 5 }, seamsU: [0, 0.5] }
}

function legs(b: BodyModel, d: GarmentDesign, zone: string, from: number, e: (r: Ring) => number, folds?: [number, number][]): PartSpec[] {
  const r = ease(slice(b.leg, from, 0.085), e)
  return (['L', 'R'] as const).map((s) => ({
    key: 'leg' + s, zone, label: s === 'L' ? 'Jambe gauche' : 'Jambe droite', frame: s === 'L' ? 'legL' : 'legR', rings: r,
    opts: { radial: 60, levels: 90, wrinkle: wr(d, zone, 1.1), seed: s === 'L' ? 13 : 17, folds },
    seamsU: [0.25, 0.75], hems: ['bottom'], stripeU: [s === 'L' ? 0.75 : 0.25],
  }))
}

function waistCords(b: BodyModel, zone: string): ExtraSpec[] {
  const z = ringAt(b.torso, 1.06).d + 0.03
  return [
    { kind: 'cord', zone, frame: 'torso', from: [0.025, 1.065, z], to: [0.035, 0.93, z + 0.01], radius: 0.0035 },
    { kind: 'cord', zone, frame: 'torso', from: [-0.025, 1.065, z], to: [-0.032, 0.94, z + 0.01], radius: 0.0035 },
  ]
}

const topPlacements = (b: BodyModel): Placement[] => [
  { id: 'chest', label: 'Poitrine (cœur)', part: 'body', theta: 0.42, y: b.y.chest + 0.05, size: 0.085 },
  { id: 'center', label: 'Centre devant', part: 'body', theta: 0, y: b.y.chest - 0.02, size: 0.24 },
  { id: 'belly', label: 'Bas devant', part: 'body', theta: 0, y: b.y.waist - 0.04, size: 0.2 },
  { id: 'back', label: 'Dos grand format', part: 'body', theta: PI, y: b.y.chest - 0.04, size: 0.28 },
  { id: 'backNeck', label: 'Nuque', part: 'body', theta: PI, y: b.y.shoulder + 0.02, size: 0.07 },
  { id: 'sleeveL', label: 'Manche gauche', part: 'sleeveL', theta: PI / 2, y: -0.13, size: 0.07 },
  { id: 'sleeveR', label: 'Manche droite', part: 'sleeveR', theta: -PI / 2, y: -0.13, size: 0.07 },
]

const KNIT_SIZES = ['TU']
const TOP_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL']

// ---------------------------------------------------------------------------
export const GARMENTS: GarmentDef[] = [
  {
    id: 'hoodie', name: 'Sweat à capuche', category: 'Hauts', techName: 'Hoodie kangourou molletonné',
    description: 'Hoodie épais, capuche doublée, poche kangourou, bord-côtes.',
    variants: [{ id: 'down', label: 'Capuche baissée' }, { id: 'up', label: 'Capuche relevée' }],
    zones: [
      { id: 'body', label: 'Corps', default: Z('#111111', 'fleece') },
      { id: 'sleeves', label: 'Manches', default: Z('#111111', 'fleece') },
      { id: 'hood', label: 'Capuche', default: Z('#111111', 'fleece') },
      { id: 'pocket', label: 'Poche kangourou', default: Z('#111111', 'fleece') },
      { id: 'rib', label: 'Bord-côtes', default: Z('#111111', 'rib') },
      { id: 'cords', label: 'Cordons', default: Z('#e9e9e9', 'polyester') },
    ],
    build: (b, d) => {
      const e = 0.03 + d.fit * 0.035
      const body = topBody(b, { from: 0.93, bottom: 0.8, e, shoulderExtra: d.fit * 0.025, neckE: 0.026, neckTop: b.y.neckBase + 0.012 })
      const bottomRing = body[0]
      const rib: Ring[] = [{ ...bottomRing, y: 0.74, w: bottomRing.w - 0.012, d: bottomRing.d - 0.01 }, { ...bottomRing, y: 0.77, w: bottomRing.w - 0.009, d: bottomRing.d - 0.008 }, { ...bottomRing, y: 0.805, w: bottomRing.w - 0.002, d: bottomRing.d - 0.002 }]
      const pocketR = ease(slice(body, 0.84, 1.02), 0.006)
      const cordZ = ringAt(b.torso, b.y.neckBase - 0.03).d + 0.05
      return {
        parts: [
          { key: 'body', zone: 'body', label: 'Corps', frame: 'torso', rings: body, opts: { radial: 96, levels: 110, wrinkle: wr(d, 'body'), seed: 1 }, seamsU: SIDE_SEAMS },
          ...sleeves(b, d, 'sleeves', { from: -0.565, e: 0.024 + d.fit * 0.02, folds: [[-0.5, 0.8], [-0.31, 0.5]] }),
          ...cuffs(b, 'rib', -0.63, -0.56, 0.008),
          d.variant === 'up' ? hood(b, d, 'hood') : hoodDown(b, d, 'hood'),
          { key: 'pocket', zone: 'pocket', label: 'Poche', frame: 'torso', rings: pocketR, opts: { radial: 30, levels: 20, thetaStart: -0.62, thetaLength: 1.24 }, seamsU: [0.02, 0.98], hems: ['top'] },
          { key: 'waistband', zone: 'rib', label: 'Bas côte', frame: 'torso', rings: rib, opts: { radial: 96, levels: 12 } },
        ],
        extras: [
          { kind: 'cord', zone: 'cords', frame: 'torso', from: [0.045, b.y.neckBase - 0.01, cordZ - 0.01], to: [0.05, b.y.chest - 0.06, cordZ + 0.012], radius: 0.004 },
          { kind: 'cord', zone: 'cords', frame: 'torso', from: [-0.045, b.y.neckBase - 0.01, cordZ - 0.01], to: [-0.042, b.y.chest - 0.08, cordZ + 0.012], radius: 0.004 },
        ],
      }
    },
    placements: (b) => [...topPlacements(b), { id: 'hood', label: 'Capuche (côté)', part: 'hood', theta: PI / 2 + 0.25, y: b.y.eyes, size: 0.07 }],
    defaultLayers: (b) => [{ kind: 'text', name: 'Logo poitrine', part: 'body', theta: 0, y: b.y.chest - 0.01, size: 0.22, rotation: 0, aspect: 0.3, visible: true, opacity: 1, text: '100 VISAGE', font: 'Anton', color: '#f2f2f2', outline: '#000000', outlineWidth: 0, letterSpacing: 4, weight: 400, arc: 0 }],
    sizes: TOP_SIZES,
    measurements: [
      { label: 'Tour de poitrine', values: [104, 110, 116, 122, 128, 134] },
      { label: 'Longueur dos', values: [66, 69, 72, 74, 76, 78] },
      { label: 'Longueur manche', values: [60, 62, 64, 65, 66, 67] },
    ],
  },
  {
    id: 'tshirt', name: 'T-shirt oversize', category: 'Hauts', techName: 'T-shirt épaules tombantes heavyweight',
    description: 'Coupe boxy, épaules tombantes, col côtelé épais.',
    zones: [
      { id: 'body', label: 'Corps', default: Z('#f2f2f0', 'heavyCotton') },
      { id: 'sleeves', label: 'Manches', default: Z('#f2f2f0', 'heavyCotton') },
      { id: 'collar', label: 'Col', default: Z('#f2f2f0', 'rib') },
    ],
    build: (b, d) => {
      const e = 0.024 + d.fit * 0.04
      const body = topBody(b, { from: 0.95, bottom: 0.76 - d.fit * 0.04, e, shoulderExtra: 0.012 + d.fit * 0.028, neckE: 0.012, neckDrop: 0.032 })
      const top = body[body.length - 1]
      return {
        parts: [
          { key: 'body', zone: 'body', label: 'Corps', frame: 'torso', rings: body, opts: { radial: 96, levels: 110, wrinkle: wr(d, 'body'), seed: 2 }, seamsU: SIDE_SEAMS, hems: ['bottom'] },
          ...sleeves(b, d, 'sleeves', { from: -0.25 - d.fit * 0.06, e: 0.02 + d.fit * 0.035, flare: 0.01 }),
          { key: 'collar', zone: 'collar', label: 'Col', frame: 'torso', rings: band({ ...top, y: top.y - 0.004 }, 0.02, 0.002, { drop: top.drop, dropPow: 2 }), opts: { radial: 96, levels: 10 } },
        ],
        extras: [],
      }
    },
    placements: topPlacements,
    defaultLayers: (b) => [{ kind: 'text', name: 'Texte dos', part: 'body', theta: PI, y: b.y.chest + 0.02, size: 0.26, rotation: 0, aspect: 0.3, visible: true, opacity: 1, text: '100 VISAGE', font: 'UnifrakturMaguntia', color: '#0b0b0b', outline: '#000000', outlineWidth: 0, letterSpacing: 0, weight: 400, arc: 0.25 }],
    sizes: TOP_SIZES,
    measurements: [
      { label: 'Tour de poitrine', values: [110, 116, 122, 128, 134, 140] },
      { label: 'Longueur dos', values: [68, 70, 72, 74, 76, 78] },
      { label: 'Largeur épaules', values: [52, 54, 56, 58, 60, 62] },
    ],
  },
  {
    id: 'jersey', name: 'Maillot streetwear', category: 'Hauts', techName: 'Maillot col V sublimé',
    description: 'Maillot col V, mesh respirant, numéro et nom au dos.',
    zones: [
      { id: 'body', label: 'Corps', default: Z('#0b0b0b', 'mesh') },
      { id: 'sleeves', label: 'Manches', default: Z('#f2f2f0', 'polyester') },
      { id: 'trim', label: 'Liserés', default: Z('#f2f2f0', 'rib') },
    ],
    build: (b, d) => {
      const e = 0.026 + d.fit * 0.03
      const body = topBody(b, { from: 0.95, bottom: 0.75, e, shoulderExtra: 0.008 + d.fit * 0.02, neckE: 0.014, neckDrop: 0.085, neckPow: 9 })
      const top = body[body.length - 1]
      const sl = sleeves(b, d, 'sleeves', { from: -0.235, e: 0.022 + d.fit * 0.02, flare: 0.004 })
      const sr = sl[0].rings[0]
      return {
        parts: [
          { key: 'body', zone: 'body', label: 'Corps', frame: 'torso', rings: body, opts: { radial: 112, levels: 110, wrinkle: wr(d, 'body'), seed: 4 }, seamsU: SIDE_SEAMS, hems: ['bottom'] },
          ...sl,
          { key: 'collar', zone: 'trim', label: 'Col V', frame: 'torso', rings: band({ ...top, y: top.y - 0.004 }, 0.022, 0.002, { drop: top.drop, dropPow: top.dropPow }), opts: { radial: 160, levels: 10 } },
          ...(['L', 'R'] as const).map((s): PartSpec => ({ key: 'sleeveTrim' + s, zone: 'trim', label: 'Liseré manche', frame: s === 'L' ? 'armL' : 'armR', rings: band({ ...sr, y: sr.y - 0.012 }, 0.022, 0.002), opts: { radial: 48, levels: 8 } })),
        ],
        extras: [],
      }
    },
    placements: (b) => [...topPlacements(b), { id: 'number', label: 'Numéro dos', part: 'body', theta: PI, y: b.y.chest - 0.08, size: 0.2 }],
    defaultLayers: (b) => [
      { kind: 'text', name: 'Nom dos', part: 'body', theta: PI, y: b.y.shoulder - 0.06, size: 0.22, rotation: 0, aspect: 0.25, visible: true, opacity: 1, text: 'VISAGE', font: 'Oswald', color: '#f2f2f0', outline: '#000000', outlineWidth: 0, letterSpacing: 6, weight: 700, arc: 0.2 },
      { kind: 'text', name: 'Numéro dos', part: 'body', theta: PI, y: b.y.chest - 0.09, size: 0.22, rotation: 0, aspect: 1, visible: true, opacity: 1, text: '100', font: 'Oswald', color: '#f2f2f0', outline: '#7a7a7a', outlineWidth: 6, letterSpacing: 0, weight: 700, arc: 0 },
      { kind: 'text', name: 'Numéro devant', part: 'body', theta: -0.38, y: b.y.chest + 0.02, size: 0.075, rotation: 0, aspect: 1, visible: true, opacity: 1, text: '100', font: 'Oswald', color: '#f2f2f0', outline: '#000000', outlineWidth: 0, letterSpacing: 0, weight: 700, arc: 0 },
    ],
    sizes: TOP_SIZES,
    measurements: [
      { label: 'Tour de poitrine', values: [104, 110, 116, 122, 128, 134] },
      { label: 'Longueur dos', values: [70, 72, 74, 76, 78, 80] },
    ],
  },
  {
    id: 'jacket', name: 'Veste coupe-vent', category: 'Vestes', techName: 'Windbreaker zippé ripstop',
    description: 'Coupe-vent zippé, empiècement poitrine, col montant ou capuche.',
    variants: [{ id: 'collar', label: 'Col montant' }, { id: 'hood', label: 'Capuche' }],
    zones: [
      { id: 'body', label: 'Corps', default: Z('#151515', 'nylon') },
      { id: 'panel', label: 'Empiècement', default: Z('#d4d4d4', 'nylon') },
      { id: 'sleeves', label: 'Manches', default: Z('#151515', 'nylon') },
      { id: 'collar', label: 'Col / capuche', default: Z('#151515', 'nylon') },
      { id: 'rib', label: 'Élastiques', default: Z('#0b0b0b', 'rib') },
      { id: 'zip', label: 'Zip', default: Z('#bdbdbd', 'waterproof') },
    ],
    build: (b, d) => {
      const e = 0.038 + d.fit * 0.03
      const body = topBody(b, { from: 0.95, bottom: 0.79, e, shoulderExtra: 0.01 + d.fit * 0.02, neckE: 0.02, neckTop: b.y.neckBase + 0.008 })
      const top = body[body.length - 1]
      const panel = ease(slice(body, b.y.chest - 0.06, b.y.chest + 0.06), 0.0018)
      const zipR = ease(body, 0.0035)
      const bottom = body[0]
      const parts: PartSpec[] = [
        { key: 'body', zone: 'body', label: 'Corps', frame: 'torso', rings: body, opts: { radial: 96, levels: 110, wrinkle: wr(d, 'body'), seed: 6 }, seamsU: SIDE_SEAMS },
        { key: 'panel', zone: 'panel', label: 'Empiècement', frame: 'torso', rings: panel, opts: { radial: 96, levels: 16, wrinkle: wr(d, 'body') * 0.5, seed: 6 }, hems: ['bottom', 'top'] },
        ...sleeves(b, d, 'sleeves', { from: -0.575, e: 0.03 + d.fit * 0.02, folds: [[-0.5, 1], [-0.3, 0.6]] }),
        ...cuffs(b, 'rib', -0.615, -0.57, 0.006),
        { key: 'hem', zone: 'rib', label: 'Bas élastiqué', frame: 'torso', rings: [{ ...bottom, y: 0.765, w: bottom.w - 0.008, d: bottom.d - 0.007 }, { ...bottom, y: 0.795, w: bottom.w - 0.001, d: bottom.d - 0.001 }], opts: { radial: 96, levels: 6 } },
        { key: 'zip', zone: 'zip', label: 'Zip', frame: 'torso', rings: [{ ...zipR[0], y: 0.765 }, ...zipR, { ...top, y: top.y + 0.07, w: top.w + 0.012, d: top.d + 0.012 }], opts: { radial: 4, levels: 90, thetaStart: -0.03, thetaLength: 0.06 } },
      ]
      if (d.variant === 'hood') parts.push(hood(b, d, 'collar', 0.034))
      else parts.push({ key: 'collar', zone: 'collar', label: 'Col montant', frame: 'torso', rings: [{ ...top, y: top.y - 0.006, w: top.w + 0.002, d: top.d + 0.002 }, { ...top, y: top.y + 0.03, w: top.w + 0.004, d: top.d + 0.004 }, { ...top, y: top.y + 0.065, w: top.w + 0.008, d: top.d + 0.008 }], opts: { radial: 96, levels: 14, wrinkle: 0.0008, seed: 9 }, hems: ['top'] })
      const zz = top.d + (top.dz ?? 0) + 0.014
      return { parts, extras: [{ kind: 'pull', zone: 'zip', frame: 'torso', from: [0.006, top.y + 0.055, zz], to: [0.01, top.y + 0.015, zz + 0.004], radius: 0.005 }] }
    },
    placements: (b) => [...topPlacements(b), { id: 'panel', label: 'Empiècement', part: 'panel', theta: 0.42, y: b.y.chest, size: 0.09 }],
    sizes: TOP_SIZES,
    measurements: [
      { label: 'Tour de poitrine', values: [112, 118, 124, 130, 136, 142] },
      { label: 'Longueur dos', values: [68, 70, 72, 74, 76, 78] },
      { label: 'Longueur manche', values: [62, 64, 66, 67, 68, 69] },
    ],
  },
  {
    id: 'jogging', name: 'Jogging', category: 'Bas', techName: 'Pantalon jogging fuselé',
    description: 'Jogging molletonné, ceinture côtelée, cordon, chevilles resserrées.',
    zones: [
      { id: 'pants', label: 'Pantalon', default: Z('#2e2e2e', 'fleece') },
      { id: 'rib', label: 'Ceinture & chevilles', default: Z('#2e2e2e', 'rib') },
      { id: 'cords', label: 'Cordon', default: Z('#f2f2f0', 'polyester') },
    ],
    build: (b, d) => {
      const e = 0.018 + d.fit * 0.02
      return {
        parts: [
          pelvis(b, d, 'pants', e),
          ...legs(b, d, 'pants', -0.79, (r) => 0.012 + (d.fit * 0.03 + 0.012) * Math.min(1, Math.max(0, (r.y + 0.79) / 0.5)), [[-0.74, 1.2], [-0.44, 0.6]]),
          ...(['L', 'R'] as const).map((s): PartSpec => ({ key: 'ankle' + s, zone: 'rib', label: 'Cheville', frame: s === 'L' ? 'legL' : 'legR', rings: ease(slice(b.leg, -0.865, -0.785), 0.007), opts: { radial: 48, levels: 10 } })),
          { key: 'waistband', zone: 'rib', label: 'Ceinture', frame: 'torso', rings: ease(slice(b.torso, 1.035, 1.1), e + 0.002), opts: { radial: 96, levels: 10 } },
        ],
        extras: waistCords(b, 'cords'),
      }
    },
    placements: (b) => [
      { id: 'thighL', label: 'Cuisse gauche', part: 'legL', theta: 0.35, y: -0.14, size: 0.08 },
      { id: 'thighR', label: 'Cuisse droite', part: 'legR', theta: -0.35, y: -0.14, size: 0.08 },
      { id: 'sideL', label: 'Jambe gauche (côté)', part: 'legL', theta: PI / 2, y: -0.3, size: 0.12 },
      { id: 'sideR', label: 'Jambe droite (côté)', part: 'legR', theta: -PI / 2, y: -0.3, size: 0.12 },
      { id: 'back', label: 'Fessier', part: 'pelvis', theta: PI + 0.45, y: b.y.hip, size: 0.07 },
    ],
    sizes: TOP_SIZES,
    measurements: [
      { label: 'Tour de taille', values: [68, 74, 80, 86, 92, 98] },
      { label: 'Longueur extérieure', values: [100, 102, 104, 106, 108, 110] },
      { label: 'Entrejambe', values: [76, 77, 78, 79, 80, 81] },
    ],
  },
  {
    id: 'shorts', name: 'Short', category: 'Bas', techName: 'Short mesh / basket',
    description: 'Short ample au-dessus du genou, ceinture élastique.',
    zones: [
      { id: 'pants', label: 'Short', default: Z('#0b0b0b', 'mesh') },
      { id: 'rib', label: 'Ceinture', default: Z('#0b0b0b', 'rib') },
      { id: 'trim', label: 'Ourlets', default: Z('#f2f2f0', 'polyester') },
      { id: 'cords', label: 'Cordon', default: Z('#f2f2f0', 'polyester') },
    ],
    build: (b, d) => {
      const e = 0.022 + d.fit * 0.02
      const lg = legs(b, d, 'pants', -0.38, (r) => 0.03 + d.fit * 0.02 + 0.012 * Math.max(0, 1 - (r.y + 0.38) / 0.2))
      const lr = lg[0].rings[0]
      return {
        parts: [
          pelvis(b, d, 'pants', e),
          ...lg,
          ...(['L', 'R'] as const).map((s): PartSpec => ({ key: 'hem' + s, zone: 'trim', label: 'Ourlet', frame: s === 'L' ? 'legL' : 'legR', rings: band({ ...lr, y: lr.y - 0.001 }, 0.03, 0.0015), opts: { radial: 60, levels: 8 } })),
          { key: 'waistband', zone: 'rib', label: 'Ceinture', frame: 'torso', rings: ease(slice(b.torso, 1.035, 1.1), e + 0.002), opts: { radial: 96, levels: 10 } },
        ],
        extras: waistCords(b, 'cords'),
      }
    },
    placements: () => [
      { id: 'thighL', label: 'Cuisse gauche', part: 'legL', theta: 0.4, y: -0.2, size: 0.08 },
      { id: 'thighR', label: 'Cuisse droite', part: 'legR', theta: -0.4, y: -0.2, size: 0.08 },
      { id: 'sideL', label: 'Côté gauche', part: 'legL', theta: PI / 2, y: -0.2, size: 0.1 },
    ],
    sizes: TOP_SIZES,
    measurements: [
      { label: 'Tour de taille', values: [68, 74, 80, 86, 92, 98] },
      { label: 'Longueur extérieure', values: [48, 50, 52, 54, 56, 58] },
    ],
  },
  {
    id: 'balaclava', name: 'Cagoule / Balaclava', category: 'Tête', techName: 'Cagoule tricotée intégrale',
    description: 'Cagoule tricot côte, bavette d’épaules, ouverture au choix.',
    variants: [{ id: 'eyes', label: 'Deux yeux' }, { id: 'slit', label: 'Fente' }, { id: 'face', label: 'Visage ouvert' }],
    zones: [{ id: 'main', label: 'Cagoule', default: Z('#0b0b0b', 'rib') }, { id: 'trim', label: 'Bord d’ouverture', default: Z('#0b0b0b', 'rib') }],
    build: (b, d) => {
      const v = d.variant ?? 'eyes'
      const head = ease(slice(b.torso, b.y.neckBase - 0.015, b.y.top - 0.014), (r) => (r.y < b.y.neck - 0.01 ? 0.012 : 0.008))
      const r: Ring[] = [
        { y: b.y.neckBase - 0.07, w: 0.135, d: 0.112, dz: -0.008 },
        { y: b.y.neckBase - 0.045, w: 0.1, d: 0.085, dz: -0.008 },
        ...head,
        { y: b.y.top + 0.004, w: 0.024, d: 0.03, dz: -0.01 },
        { y: b.y.top + 0.009, w: 0.002, d: 0.002, dz: -0.01 },
      ]
      const ey = b.y.eyes
      const holes = v === 'eyes'
        ? [{ theta: 0.34, y: ey, rt: 0.2, ry: 0.017 }, { theta: -0.34, y: ey, rt: 0.2, ry: 0.017 }]
        : v === 'slit'
          ? [{ theta: 0, y: ey, rt: 0.66, ry: 0.019 }]
          : [{ theta: 0, y: (b.y.chin + b.y.brow) / 2 + 0.01, rt: 0.78, ry: (b.y.brow - b.y.chin) / 2 + 0.005 }]
      return { parts: [{ key: 'main', zone: 'main', label: 'Cagoule', frame: 'torso', rings: r, opts: { radial: 160, levels: 140, holes, wrinkle: wr(d, 'main', 0.6), seed: 21 }, seamsU: [0] }], extras: [] }
    },
    placements: (b) => [
      { id: 'forehead', label: 'Front', part: 'main', theta: 0, y: b.y.brow + 0.035, size: 0.075 },
      { id: 'mouth', label: 'Bouche / menton', part: 'main', theta: 0, y: b.y.chin + 0.02, size: 0.07 },
      { id: 'side', label: 'Côté (tempe)', part: 'main', theta: PI / 2, y: b.y.eyes, size: 0.06 },
      { id: 'back', label: 'Arrière', part: 'main', theta: PI, y: b.y.eyes, size: 0.08 },
      { id: 'bib', label: 'Bavette', part: 'main', theta: 0, y: b.y.neckBase - 0.045, size: 0.06 },
    ],
    defaultLayers: (b) => [{ kind: 'text', name: 'Front', part: 'main', theta: 0, y: b.y.brow + 0.033, size: 0.09, rotation: 0, aspect: 0.3, visible: true, opacity: 1, text: '100', font: 'UnifrakturMaguntia', color: '#f2f2f2', outline: '#000000', outlineWidth: 0, letterSpacing: 0, weight: 400, arc: 0 }],
    sizes: KNIT_SIZES,
    measurements: [{ label: 'Tour de tête', values: [58] }, { label: 'Hauteur totale', values: [42] }],
  },
  {
    id: 'beanie', name: 'Bonnet', category: 'Tête', techName: 'Bonnet côte à revers',
    description: 'Bonnet en maille côtelée avec revers, ou fisherman court.',
    variants: [{ id: 'cuff', label: 'À revers' }, { id: 'fisherman', label: 'Fisherman' }],
    zones: [{ id: 'main', label: 'Bonnet', default: Z('#1c1c1c', 'rib') }, { id: 'cuff', label: 'Revers', default: Z('#1c1c1c', 'rib') }],
    build: (b, d) => {
      const v = d.variant ?? 'cuff'
      const bottom = v === 'fisherman' ? b.y.brow + 0.028 : b.y.brow - 0.002
      const crown = ease(slice(b.torso, bottom, b.y.top - 0.014), 0.012, { tilt: 0.012 })
      const r = [...crown, { y: b.y.top + 0.006, w: 0.032, d: 0.038, dz: -0.01 }, { y: b.y.top + 0.011, w: 0.002, d: 0.002, dz: -0.01 }]
      const c0 = crown[0]
      const cuffR: Ring[] = [{ ...c0, y: c0.y - 0.002, w: c0.w + 0.006, d: c0.d + 0.006 }, { ...c0, y: c0.y + 0.028, w: c0.w + 0.012, d: c0.d + 0.012 }, { ...c0, y: c0.y + 0.052, w: c0.w + 0.009, d: c0.d + 0.009 }, { ...c0, y: c0.y + 0.058, w: c0.w + 0.002, d: c0.d + 0.002 }]
      return {
        parts: [
          { key: 'main', zone: 'main', label: 'Calotte', frame: 'torso', rings: r, opts: { radial: 96, levels: 50, seed: 23 } },
          { key: 'cuff', zone: 'cuff', label: 'Revers', frame: 'torso', rings: cuffR, opts: { radial: 96, levels: 14 } },
        ],
        extras: [],
      }
    },
    placements: (b) => [
      { id: 'front', label: 'Revers devant', part: 'cuff', theta: 0, y: b.y.brow + 0.026, size: 0.06 },
      { id: 'side', label: 'Revers côté', part: 'cuff', theta: PI / 2, y: b.y.brow + 0.02, size: 0.05 },
      { id: 'top', label: 'Calotte devant', part: 'main', theta: 0, y: b.y.crown + 0.01, size: 0.06 },
    ],
    defaultLayers: (b) => [{ kind: 'text', name: 'Patch', part: 'cuff', theta: 0, y: b.y.brow + 0.026, size: 0.07, rotation: 0, aspect: 0.3, visible: true, opacity: 1, text: '100 VISAGE', font: 'Anton', color: '#f2f2f2', outline: '#000000', outlineWidth: 0, letterSpacing: 2, weight: 400, arc: 0 }],
    sizes: KNIT_SIZES,
    measurements: [{ label: 'Tour de tête', values: [56] }, { label: 'Hauteur', values: [24] }],
  },
  {
    id: 'bucket', name: 'Bob', category: 'Accessoires', techName: 'Bob (bucket hat) surpiqué',
    description: 'Bob à bord surpiqué, calotte plate.',
    zones: [{ id: 'main', label: 'Calotte', default: Z('#0b0b0b', 'nylon') }, { id: 'brim', label: 'Bord', default: Z('#0b0b0b', 'nylon') }],
    build: (b, d) => {
      const base = ringAt(b.torso, b.y.brow + 0.008)
      const top = ringAt(b.torso, b.y.crown)
      const e = 0.018
      const crown: Ring[] = [
        { ...base, w: base.w + e, d: base.d + e, tilt: 0.008 },
        { ...top, y: b.y.crown, w: top.w + e + 0.006, d: top.d + e + 0.006 },
        { ...top, y: b.y.top + 0.006, w: top.w + e - 0.012, d: top.d + e - 0.012 },
        { ...top, y: b.y.top + 0.011, w: top.w * 0.6, d: top.d * 0.6 },
        { ...top, y: b.y.top + 0.013, w: 0.002, d: 0.002 },
      ]
      const by = crown[0].y
      const brim: Ring[] = [
        { ...base, y: by + 0.001, w: base.w + e - 0.001, d: base.d + e - 0.001, tilt: 0.008 },
        { ...base, y: by - 0.016, w: base.w + e + 0.03, d: base.d + e + 0.03, tilt: 0.008 },
        { ...base, y: by - 0.036, w: base.w + e + 0.058, d: base.d + e + 0.058, tilt: 0.008 },
        { ...base, y: by - 0.05, w: base.w + e + 0.07, d: base.d + e + 0.07, tilt: 0.008 },
      ]
      return {
        parts: [
          { key: 'main', zone: 'main', label: 'Calotte', frame: 'torso', rings: crown, opts: { radial: 96, levels: 40, wrinkle: wr(d, 'main', 0.3), seed: 27 }, hems: ['bottom'] },
          { key: 'brim', zone: 'brim', label: 'Bord', frame: 'torso', rings: brim, opts: { radial: 96, levels: 14 }, hems: ['top', 'bottom'] },
        ],
        extras: [],
      }
    },
    placements: (b) => [
      { id: 'front', label: 'Devant', part: 'main', theta: 0, y: b.y.crown - 0.01, size: 0.07 },
      { id: 'side', label: 'Côté', part: 'main', theta: PI / 2, y: b.y.crown - 0.01, size: 0.06 },
      { id: 'back', label: 'Arrière', part: 'main', theta: PI, y: b.y.crown - 0.01, size: 0.07 },
    ],
    sizes: ['S/M', 'L/XL'],
    measurements: [{ label: 'Tour de tête', values: [57, 59] }, { label: 'Largeur bord', values: [6, 6] }],
  },
  {
    id: 'gaiter', name: 'Tour de cou', category: 'Accessoires', techName: 'Cache-cou tubulaire',
    description: 'Tour de cou / cache-cou tubulaire remontable sur le visage.',
    zones: [{ id: 'main', label: 'Tour de cou', default: Z('#2e2e2e', 'polyester', { pattern: 'paisley', patternColor: '#d4d4d4' }) }],
    build: (b, d) => {
      const r = ease(slice(b.torso, b.y.neckBase - 0.02, b.y.chin + 0.05), (x) => (x.y < b.y.neck ? 0.02 : 0.01))
      return { parts: [{ key: 'main', zone: 'main', label: 'Tube', frame: 'torso', rings: [{ ...r[0], y: r[0].y - 0.03, w: r[0].w + 0.035, d: r[0].d + 0.03 }, ...r], opts: { radial: 96, levels: 50, wrinkle: wr(d, 'main', 1.4), seed: 31, folds: [[b.y.neck - 0.01, 1.5]] }, seamsU: [0], hems: ['bottom', 'top'] }], extras: [] }
    },
    placements: (b) => [
      { id: 'front', label: 'Devant', part: 'main', theta: 0, y: b.y.chin + 0.02, size: 0.08 },
      { id: 'back', label: 'Arrière', part: 'main', theta: PI, y: b.y.neck, size: 0.08 },
    ],
    sizes: KNIT_SIZES,
    measurements: [{ label: 'Hauteur', values: [25] }, { label: 'Circonférence', values: [50] }],
  },
  {
    id: 'set', name: 'Ensemble complet', category: 'Ensembles', techName: 'Ensemble hoodie + jogging',
    description: 'Ensemble coordonné : sweat à capuche et jogging assortis.',
    zones: [
      { id: 'top', label: 'Haut — corps', default: Z('#1c1c1c', 'fleece') },
      { id: 'sleeves', label: 'Haut — manches', default: Z('#1c1c1c', 'fleece') },
      { id: 'hood', label: 'Capuche', default: Z('#1c1c1c', 'fleece') },
      { id: 'pocket', label: 'Poche', default: Z('#1c1c1c', 'fleece') },
      { id: 'rib', label: 'Bord-côtes', default: Z('#0b0b0b', 'rib') },
      { id: 'pants', label: 'Jogging', default: Z('#1c1c1c', 'fleece') },
      { id: 'cords', label: 'Cordons', default: Z('#f2f2f0', 'polyester') },
    ],
    build: (b, d) => {
      const zoneMap: Record<string, string> = { body: 'top', sleeves: 'sleeves', hood: 'hood', pocket: 'pocket', rib: 'rib', cords: 'cords', pants: 'pants' }
      const dd: GarmentDesign = { ...d, zones: Object.fromEntries(Object.entries(zoneMap).map(([k, v]) => [k, d.zones[v]])) }
      const top = GARMENTS.find((g) => g.id === 'hoodie')!.build(b, dd)
      const bottom = GARMENTS.find((g) => g.id === 'jogging')!.build(b, dd)
      const ren = <T extends { zone: string; key?: string }>(p: T, prefix = ''): T => ({ ...p, zone: zoneMap[p.zone] ?? p.zone, ...(p.key ? { key: prefix + p.key } : {}) })
      return {
        parts: [...top.parts.map((p) => ren(p)), ...bottom.parts.map((p) => ren(p, p.key === 'waistband' ? 'pants_' : ''))],
        extras: [...top.extras.map((e) => ren(e)), ...bottom.extras.map((e) => ren(e))],
      }
    },
    placements: (b) => [
      ...topPlacements(b),
      { id: 'thighL', label: 'Cuisse gauche', part: 'legL', theta: 0.35, y: -0.14, size: 0.08 },
      { id: 'sideL', label: 'Jambe gauche (côté)', part: 'legL', theta: PI / 2, y: -0.3, size: 0.12 },
    ],
    defaultLayers: (b) => [
      { kind: 'text', name: 'Logo poitrine', part: 'body', theta: 0.42, y: b.y.chest + 0.05, size: 0.09, rotation: 0, aspect: 0.3, visible: true, opacity: 1, text: '100', font: 'UnifrakturMaguntia', color: '#f2f2f2', outline: '#000000', outlineWidth: 0, letterSpacing: 0, weight: 400, arc: 0 },
      { kind: 'text', name: 'Jambe', part: 'legL', theta: PI / 2, y: -0.3, size: 0.16, rotation: -PI / 2, aspect: 0.25, visible: true, opacity: 1, text: '100 VISAGE', font: 'Anton', color: '#f2f2f2', outline: '#000000', outlineWidth: 0, letterSpacing: 3, weight: 400, arc: 0 },
    ],
    sizes: TOP_SIZES,
    measurements: [
      { label: 'Haut — tour de poitrine', values: [104, 110, 116, 122, 128, 134] },
      { label: 'Bas — tour de taille', values: [68, 74, 80, 86, 92, 98] },
    ],
  },
]

export const getGarment = (id: string) => GARMENTS.find((g) => g.id === id) ?? GARMENTS[0]

export const CATEGORIES: GarmentCategory[] = ['Hauts', 'Vestes', 'Bas', 'Tête', 'Ensembles', 'Accessoires']

export function defaultDesign(garmentId: string, mannequin: GarmentDesign['mannequin'] = 'male', b?: BodyModel): GarmentDesign {
  const g = getGarment(garmentId)
  return {
    garment: g.id,
    mannequin,
    skin: 'grey',
    zones: Object.fromEntries(g.zones.map((z) => [z.id, { ...z.default }])),
    seams: { style: 'double', color: '#3a3a3a', hems: true },
    layers: b && g.defaultLayers ? g.defaultLayers(b).map((l, i) => ({ ...l, id: `L${Date.now().toString(36)}${i}` })) : [],
    fit: 0.5,
    showMannequin: true,
    variant: g.variants?.[0].id,
  }
}
