// Modèle de données partagé par tous les modules (Studio vêtements + Musique)

export type ID = string

export type MaterialId =
  | 'cotton' | 'heavyCotton' | 'polyester' | 'nylon' | 'mesh' | 'technical'
  | 'waterproof' | 'fleece' | 'rib' | 'velvet'

export type PatternId =
  | 'none' | 'stripes' | 'pinstripe' | 'sideStripes' | 'checker' | 'camo'
  | 'gradient' | 'grid' | 'dots' | 'tigerStripes' | 'paisley' | 'flames' | 'noise' | 'image'

export type StitchStyle = 'none' | 'single' | 'double' | 'flatlock' | 'contrast'

export interface ZoneStyle {
  color: string
  material: MaterialId
  pattern: PatternId
  patternColor: string
  patternScale: number // 0.2 → 4
  patternImage?: string // dataURL (imprimé personnalisé)
}

export interface SeamStyle {
  style: StitchStyle
  color: string
  hems: boolean // ourlets visibles
}

export type DecalKind = 'image' | 'text'

/** Calque appliqué sur le vêtement (logo, image ou texte projeté) */
export interface DesignLayer {
  id: ID
  kind: DecalKind
  name: string
  part: string // clé de la pièce (body, sleeveL, hood…)
  theta: number // angle autour de la pièce (radians, 0 = devant)
  y: number // hauteur locale (m)
  size: number // largeur (m)
  rotation: number // radians
  aspect: number // hauteur / largeur
  visible: boolean
  opacity: number
  // image
  src?: string
  // texte
  text?: string
  font?: string
  color?: string
  outline?: string
  outlineWidth?: number
  letterSpacing?: number
  weight?: number
  arc?: number // courbure du texte (0 = droit)
}

export type MannequinKind = 'male' | 'female'
export type SkinTone = 'white' | 'grey' | 'black'

export interface GarmentDesign {
  garment: string // id du modèle (catalogue)
  mannequin: MannequinKind
  skin: SkinTone
  zones: Record<string, ZoneStyle>
  seams: SeamStyle
  layers: DesignLayer[]
  fit: number // 0 = ajusté, 1 = oversize
  variant?: string // variante du patronage (capuche, ouverture…)
  showMannequin: boolean
  customModel?: string // GLB importé (dataURL)
}

export interface Project {
  id: ID
  name: string
  artistId?: ID
  collectionId?: ID
  design: GarmentDesign
  thumbnail?: string
  notes?: string
  createdAt: number
  updatedAt: number
}

export interface Collection {
  id: ID
  name: string
  artistId?: ID
  season: string
  description: string
  cover?: string
  createdAt: number
}

export interface SocialLinks {
  instagram?: string
  tiktok?: string
  youtube?: string
  spotify?: string
}

export interface Artist {
  id: ID
  name: string
  genre: string
  bio: string
  colors: string[] // palette de l'identité visuelle
  font: string // police de l'identité
  logo?: string // dataURL
  photos: string[]
  socials: SocialLinks
  label?: string
  createdAt: number
}

// ---------- Éditeur graphique 2D (pochettes & visuels promo) ----------
export type Layer2DType = 'image' | 'text' | 'shape'
export type ShapeKind = 'rect' | 'ellipse' | 'line' | 'gradient'

export interface Filters2D {
  brightness: number
  contrast: number
  saturate: number
  grayscale: number
  blur: number
  hue: number
}

export interface Layer2D {
  id: ID
  type: Layer2DType
  name: string
  x: number
  y: number
  w: number
  h: number
  rotation: number // degrés
  opacity: number
  blend: GlobalCompositeOperation
  visible: boolean
  locked: boolean
  // image
  src?: string
  fit?: 'cover' | 'contain' | 'stretch'
  filters?: Filters2D
  // texte
  text?: string
  font?: string
  size?: number
  weight?: number
  color?: string
  align?: CanvasTextAlign
  letterSpacing?: number
  lineHeight?: number
  uppercase?: boolean
  stroke?: number
  strokeColor?: string
  shadow?: number
  shadowColor?: string
  // forme
  shape?: ShapeKind
  fill?: string
  fill2?: string
  angle?: number
  radius?: number
}

export interface DocBackground {
  type: 'solid' | 'gradient' | 'radial'
  color: string
  color2: string
  angle: number
}

export interface DocEffects {
  grain: number
  vignette: number
  scanlines: number
  duotone: boolean
  duoDark: string
  duoLight: string
  chroma: number
}

export interface Doc2D {
  width: number
  height: number
  background: DocBackground
  effects: DocEffects
  layers: Layer2D[]
}

export type VisualKind = 'cover' | 'promo'

export interface Visual {
  id: ID
  kind: VisualKind
  name: string
  format: string // id du format
  artistId?: ID
  releaseId?: ID
  doc: Doc2D
  thumbnail?: string
  createdAt: number
  updatedAt: number
}

// ---------- Release Manager ----------
export type ReleaseType = 'single' | 'ep' | 'album' | 'clip' | 'campaign' | 'teaser' | 'live' | 'merch'
export type ReleaseStatus = 'idea' | 'planned' | 'production' | 'ready' | 'released'

export interface Release {
  id: ID
  artistId?: ID
  title: string
  type: ReleaseType
  date: string // YYYY-MM-DD
  status: ReleaseStatus
  notes: string
  coverId?: ID
  collectionId?: ID
  createdAt: number
}

export interface Workspace {
  version: number
  artists: Artist[]
  projects: Project[]
  collections: Collection[]
  visuals: Visual[]
  releases: Release[]
}
