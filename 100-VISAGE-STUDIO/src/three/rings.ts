import * as THREE from 'three'

/**
 * Surface paramétrique "à anneaux" : une suite de sections (super-ellipses)
 * interpolées par Catmull-Rom. Utilisée pour le mannequin et pour tous les
 * patronages 3D. Produit un UV mapping propre :
 *   u = position autour de la pièce (0.5 = milieu devant, 0/1 = milieu dos)
 *   v = abscisse curviligne le long de la pièce (0 = bas)
 */
export interface Ring {
  y: number
  w: number // demi-largeur (x)
  d: number // demi-profondeur (z)
  dz?: number // décalage avant/arrière
  dx?: number
  n?: number // exposant super-ellipse (2 = ellipse, >2 = plus carré)
  drop?: number // abaissement du devant (encolure)
  dropPow?: number // 2 = encolure ronde, 8+ = col V
  tilt?: number // y += tilt * cos(theta)  (devant plus haut si > 0)
}

export interface RingOptions {
  radial?: number
  levels?: number
  thetaStart?: number
  thetaLength?: number
  hole?: (theta: number, y: number) => boolean
  /** ouvertures elliptiques à bord lisse (yeux, visage) */
  holes?: { theta: number; y: number; rt: number; ry: number }[]
  wrinkle?: number // amplitude des plis en mètres
  seed?: number
  /** plis concentrés (ex. coude, poignets) : liste de [y, intensité] */
  folds?: [number, number][]
}

interface Level {
  y: number; w: number; d: number; dz: number; dx: number; n: number; drop: number; dropPow: number; tilt: number; v: number
}

export interface RingSurface {
  geometry: THREE.BufferGeometry
  perimeter: number
  length: number
  yMin: number
  yMax: number
  full: boolean
  pointAt: (theta: number, y: number, lift?: number) => THREE.Vector3
  normalAt: (theta: number, y: number) => THREE.Vector3
  paramOf: (p: THREE.Vector3) => { theta: number; y: number }
}

const sgnPow = (v: number, p: number) => Math.sign(v) * Math.pow(Math.abs(v), p)

function ringPoint(l: Level, theta: number, out = new THREE.Vector3()) {
  const s = Math.sin(theta)
  const c = Math.cos(theta)
  const e = 2 / l.n
  const front = Math.max(0, c)
  const y = l.y - l.drop * Math.pow(front, l.dropPow) + l.tilt * c
  return out.set(l.dx + l.w * sgnPow(s, e), y, l.dz + l.d * sgnPow(c, e))
}

function lerpLevel(a: Level, b: Level, t: number): Level {
  const m = (x: number, y: number) => x + (y - x) * t
  return { y: m(a.y, b.y), w: m(a.w, b.w), d: m(a.d, b.d), dz: m(a.dz, b.dz), dx: m(a.dx, b.dx), n: m(a.n, b.n), drop: m(a.drop, b.drop), dropPow: m(a.dropPow, b.dropPow), tilt: m(a.tilt, b.tilt), v: m(a.v, b.v) }
}

// bruit de plis : somme de sinus déphasés, suffisamment organique pour du tissu
function foldNoise(theta: number, y: number, seed: number) {
  return (
    0.55 * Math.sin(theta * 6 + y * 4 + seed) * Math.sin(y * 19 + seed * 1.7 + theta * 2) +
    0.3 * Math.sin(theta * 11 - y * 13 + seed * 2.3) +
    0.15 * Math.sin(theta * 23 + y * 31 + seed * 0.7)
  )
}

export function buildRings(rings: Ring[], opts: RingOptions = {}): RingSurface {
  const radial = opts.radial ?? 72
  const nLevels = opts.levels ?? 72
  const thetaStart = opts.thetaStart ?? -Math.PI
  const thetaLength = opts.thetaLength ?? Math.PI * 2
  const full = Math.abs(thetaLength - Math.PI * 2) < 1e-6
  const seed = opts.seed ?? 1
  const wrinkle = opts.wrinkle ?? 0

  // courbe d'interpolation des profils
  const curve = new THREE.CatmullRomCurve3(rings.map((r) => new THREE.Vector3(r.w, r.y, r.d)), false, 'centripetal')
  const ctrl = rings.map((r) => ({ dz: r.dz ?? 0, dx: r.dx ?? 0, n: r.n ?? 2, drop: r.drop ?? 0, dropPow: r.dropPow ?? 2, tilt: r.tilt ?? 0 }))
  const levels: Level[] = []
  let acc = 0
  let prev: THREE.Vector3 | null = null
  for (let j = 0; j <= nLevels; j++) {
    const u = j / nLevels
    const t = curve.getUtoTmapping(u, 0)
    const p = curve.getPoint(t)
    const fi = t * (rings.length - 1)
    const i0 = Math.min(rings.length - 2, Math.floor(fi))
    const k = fi - i0
    const a = ctrl[i0], b = ctrl[i0 + 1]
    const m = (x: number, y: number) => x + (y - x) * k
    if (prev) acc += prev.distanceTo(p)
    prev = p
    levels.push({ y: p.y, w: Math.max(p.x, 0.0005), d: Math.max(p.z, 0.0005), dz: m(a.dz, b.dz), dx: m(a.dx, b.dx), n: m(a.n, b.n), drop: m(a.drop, b.drop), dropPow: m(a.dropPow, b.dropPow), tilt: m(a.tilt, b.tilt), v: acc })
  }
  const length = Math.max(acc, 1e-4)
  levels.forEach((l) => (l.v /= length))

  // périmètre moyen (pour l'échelle des textures)
  let perim = 0
  for (const l of levels) perim += Math.PI * (3 * (l.w + l.d) - Math.sqrt((3 * l.w + l.d) * (l.w + 3 * l.d)))
  perim = (perim / levels.length) * (thetaLength / (Math.PI * 2))

  const yMin = Math.min(...levels.map((l) => l.y))
  const yMax = Math.max(...levels.map((l) => l.y))
  const levelAtY = (y: number): Level => {
    for (let j = 0; j < levels.length - 1; j++) {
      const a = levels[j], b = levels[j + 1]
      if ((y >= a.y && y <= b.y) || (y <= a.y && y >= b.y)) {
        const t = Math.abs(b.y - a.y) < 1e-6 ? 0 : (y - a.y) / (b.y - a.y)
        return lerpLevel(a, b, t)
      }
    }
    return y < yMin ? levels.reduce((p, c) => (c.y < p.y ? c : p)) : levels.reduce((p, c) => (c.y > p.y ? c : p))
  }

  const cols = radial + 1
  const inside = new Uint8Array((nLevels + 1) * cols)
  const positions = new Float32Array((nLevels + 1) * cols * 3)
  const uvs = new Float32Array((nLevels + 1) * cols * 2)
  const tmp = new THREE.Vector3()
  for (let j = 0; j <= nLevels; j++) {
    const l0 = levels[j]
    for (let i = 0; i <= radial; i++) {
      let theta = thetaStart + (thetaLength * i) / radial
      let l = l0
      let u = i / radial
      if (opts.holes) {
        for (const h of opts.holes) {
          const e = Math.hypot((theta - h.theta) / h.rt, (l0.y - h.y) / h.ry)
          if (e < 1) {
            // projette le sommet sur le bord de l'ouverture → contour lisse
            inside[j * cols + i] = 1
            const k = 1 / Math.max(e, 1e-3)
            theta = h.theta + (theta - h.theta) * k
            l = levelAtY(h.y + (l0.y - h.y) * k)
            u = (theta - thetaStart) / thetaLength
            break
          }
        }
      }
      ringPoint(l, theta, tmp)
      if (wrinkle > 0) {
        let amp = wrinkle * Math.min(1, (l.w + l.d) * 8)
        if (opts.folds) for (const [fy, fi] of opts.folds) amp += wrinkle * fi * Math.exp(-((l.y - fy) ** 2) / 0.0012)
        const nx = (tmp.x - l.dx) / Math.max(l.w, 1e-4)
        const nz = (tmp.z - l.dz) / Math.max(l.d, 1e-4)
        const len = Math.hypot(nx, nz) || 1
        const disp = amp * foldNoise(theta, l.y, seed)
        // pas de pli sur la jointure pour garder la surface fermée
        tmp.x += (nx / len) * disp
        tmp.z += (nz / len) * disp
      }
      const idx = j * cols + i
      positions.set([tmp.x, tmp.y, tmp.z], idx * 3)
      uvs.set([u, l.v], idx * 2)
    }
  }
  if (full) {
    // soude exactement la couture u=0 / u=1 (sin(±π) ≠ 0 en flottant)
    for (let j = 0; j <= nLevels; j++) {
      const a = j * cols * 3, b = (j * cols + radial) * 3
      positions[b] = positions[a]; positions[b + 1] = positions[a + 1]; positions[b + 2] = positions[a + 2]
    }
  }
  const index: number[] = []
  for (let j = 0; j < nLevels; j++) {
    for (let i = 0; i < radial; i++) {
      if (opts.hole) {
        const th = thetaStart + (thetaLength * (i + 0.5)) / radial
        const yy = (levels[j].y + levels[j + 1].y) / 2
        if (opts.hole(th, yy)) continue
      }
      const a = j * cols + i, b = a + 1, c = a + cols, d = c + 1
      if (inside[a] && inside[b] && inside[c] && inside[d]) continue
      index.push(a, b, d, a, d, c)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  if (full) {
    // soude les normales de la couture u=0/u=1
    const n = g.attributes.normal as THREE.BufferAttribute
    for (let j = 0; j <= nLevels; j++) {
      const a = j * cols, b = j * cols + radial
      const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b)
      const len = Math.hypot(x, y, z) || 1
      n.setXYZ(a, x / len, y / len, z / len)
      n.setXYZ(b, x / len, y / len, z / len)
    }
  }
  g.computeBoundingSphere()

  const pointAt = (theta: number, y: number, lift = 0.002) => {
    const l = levelAtY(y)
    const p = ringPoint({ ...l, drop: 0, tilt: 0 }, theta)
    p.y = y
    const nx = (p.x - l.dx) / Math.max(l.w, 1e-4), nz = (p.z - l.dz) / Math.max(l.d, 1e-4)
    const len = Math.hypot(nx, nz) || 1
    p.x += (nx / len) * (lift + wrinkle)
    p.z += (nz / len) * (lift + wrinkle)
    return p
  }
  const normalAt = (theta: number, y: number) => {
    const l = levelAtY(y)
    const dy = 0.004
    const a = levelAtY(y - dy), b = levelAtY(y + dy)
    // pente verticale (le tissu suit la poitrine, les épaules…)
    const slope = -((b.w + b.d) - (a.w + a.d)) / 2 / (2 * dy)
    return new THREE.Vector3(Math.sin(theta) / Math.max(l.w, 1e-4), 0, Math.cos(theta) / Math.max(l.d, 1e-4)).normalize().setY(THREE.MathUtils.clamp(slope, -1.2, 1.2)).normalize()
  }
  const paramOf = (p: THREE.Vector3) => {
    const l = levelAtY(p.y)
    return { theta: Math.atan2((p.x - l.dx) / Math.max(l.w, 1e-4), (p.z - l.dz) / Math.max(l.d, 1e-4)), y: p.y }
  }

  return { geometry: g, perimeter: perim, length, yMin, yMax, full, pointAt, normalAt, paramOf }
}

// ---------- Outils de patronage ----------

/** Interpole un anneau à une hauteur donnée (profils monotones en y) */
export function ringAt(rings: Ring[], y: number): Ring {
  for (let i = 0; i < rings.length - 1; i++) {
    const a = rings[i], b = rings[i + 1]
    if (y >= a.y && y <= b.y) {
      const t = (y - a.y) / (b.y - a.y || 1)
      const m = (x = 0, z = 0) => x + (z - x) * t
      return { y, w: m(a.w, b.w), d: m(a.d, b.d), dz: m(a.dz, b.dz), dx: m(a.dx, b.dx), n: m(a.n ?? 2, b.n ?? 2) }
    }
  }
  return { ...(y < rings[0].y ? rings[0] : rings[rings.length - 1]), y }
}

/** Extrait la portion [y0, y1] d'un profil */
export function slice(rings: Ring[], y0: number, y1: number): Ring[] {
  const inner = rings.filter((r) => r.y > y0 + 1e-4 && r.y < y1 - 1e-4).map((r) => ({ ...r }))
  return [ringAt(rings, y0), ...inner, ringAt(rings, y1)]
}

/** Ajoute de l'aisance (le vêtement se décolle du corps) */
export function ease(rings: Ring[], e: number | ((r: Ring, i: number) => number), extra: Partial<Ring> = {}): Ring[] {
  return rings.map((r, i) => {
    const v = typeof e === 'number' ? e : e(r, i)
    return { ...r, ...extra, w: r.w + v, d: r.d + v * 0.9 }
  })
}

/** Prolonge un vêtement vers le bas (tombé droit, légèrement évasé) */
export function hang(rings: Ring[], yBottom: number, flare = 0.006): Ring[] {
  const first = rings[0]
  const mid = (first.y + yBottom) / 2
  return [
    { ...first, y: yBottom, w: first.w + flare, d: first.d + flare * 0.8 },
    { ...first, y: mid, w: first.w + flare * 0.5, d: first.d + flare * 0.4 },
    ...rings,
  ]
}

/** Ourlet replié vers l'intérieur pour donner de l'épaisseur au bord bas */
export function hemBottom(rings: Ring[], t = 0.006): Ring[] {
  const f = rings[0]
  return [{ ...f, y: f.y + t * 1.2, w: f.w - t, d: f.d - t }, { ...f, y: f.y - 0.0015, w: f.w - t * 0.35, d: f.d - t * 0.35 }, ...rings.slice(0)]
}

export function mapRings(rings: Ring[], f: (r: Ring) => Partial<Ring>): Ring[] {
  return rings.map((r) => ({ ...r, ...f(r) }))
}
