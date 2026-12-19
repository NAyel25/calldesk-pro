import type { MaterialId, PatternId, StitchStyle } from './types'

export interface TextileDef {
  id: MaterialId
  label: string
  composition: string
  gsm: number // grammage g/m²
  care: string
  description: string
  // rendu physique
  roughness: number
  sheen: number
  sheenRoughness: number
  clearcoat: number
  clearcoatRoughness: number
  normalStrength: number
  weave: 'plain' | 'twill' | 'ripstop' | 'mesh' | 'knit' | 'rib' | 'smooth' | 'pile' | 'softshell'
  repeat: number // répétitions de la trame par mètre
  wrinkle: number // amplitude des plis
}

export const TEXTILES: TextileDef[] = [
  { id: 'cotton', label: 'Coton', composition: '100 % coton peigné', gsm: 180, care: 'Lavage 30 °C, repassage doux', description: 'Jersey de coton doux et respirant.', roughness: 0.92, sheen: 0.35, sheenRoughness: 0.7, clearcoat: 0, clearcoatRoughness: 0, normalStrength: 0.5, weave: 'plain', repeat: 90, wrinkle: 1 },
  { id: 'heavyCotton', label: 'Coton lourd', composition: '100 % coton biologique', gsm: 260, care: 'Lavage 30 °C à l’envers', description: 'Jersey épais premium pour coupes oversize.', roughness: 0.95, sheen: 0.4, sheenRoughness: 0.8, clearcoat: 0, clearcoatRoughness: 0, normalStrength: 0.7, weave: 'plain', repeat: 70, wrinkle: 0.8 },
  { id: 'polyester', label: 'Polyester', composition: '100 % polyester recyclé', gsm: 140, care: 'Lavage 40 °C, séchage rapide', description: 'Maille fine et légère, idéale sublimation.', roughness: 0.55, sheen: 0.25, sheenRoughness: 0.4, clearcoat: 0.05, clearcoatRoughness: 0.6, normalStrength: 0.35, weave: 'twill', repeat: 120, wrinkle: 0.7 },
  { id: 'nylon', label: 'Nylon', composition: '100 % polyamide ripstop', gsm: 90, care: 'Lavage 30 °C, ne pas repasser', description: 'Ripstop léger, toucher lisse et brillant.', roughness: 0.38, sheen: 0.1, sheenRoughness: 0.3, clearcoat: 0.25, clearcoatRoughness: 0.35, normalStrength: 0.22, weave: 'ripstop', repeat: 34, wrinkle: 1.4 },
  { id: 'mesh', label: 'Mesh respirant', composition: '100 % polyester maille aérée', gsm: 120, care: 'Lavage 30 °C', description: 'Maille ajourée pour maillots et doublures.', roughness: 0.6, sheen: 0.2, sheenRoughness: 0.5, clearcoat: 0, clearcoatRoughness: 0, normalStrength: 1.2, weave: 'mesh', repeat: 45, wrinkle: 0.6 },
  { id: 'technical', label: 'Tissu technique', composition: '88 % polyester, 12 % élasthanne (softshell)', gsm: 220, care: 'Lavage 30 °C, sans adoucissant', description: 'Softshell stretch, déperlant et coupe-vent.', roughness: 0.5, sheen: 0.15, sheenRoughness: 0.4, clearcoat: 0.1, clearcoatRoughness: 0.5, normalStrength: 0.4, weave: 'softshell', repeat: 60, wrinkle: 0.9 },
  { id: 'waterproof', label: 'Imperméable', composition: 'Polyester enduit PU 10 000 mm', gsm: 160, care: 'Lavage 30 °C, réimperméabiliser', description: 'Membrane imperméable, aspect laqué.', roughness: 0.22, sheen: 0, sheenRoughness: 0.2, clearcoat: 0.85, clearcoatRoughness: 0.18, normalStrength: 0.15, weave: 'smooth', repeat: 30, wrinkle: 1.6 },
  { id: 'fleece', label: 'Molletonné', composition: '80 % coton, 20 % polyester, gratté', gsm: 380, care: 'Lavage 30 °C à l’envers', description: 'Molleton brossé épais, chaud et doux.', roughness: 1, sheen: 1, sheenRoughness: 0.85, clearcoat: 0, clearcoatRoughness: 0, normalStrength: 0.8, weave: 'knit', repeat: 65, wrinkle: 0.75 },
  { id: 'rib', label: 'Côte 1×1', composition: '95 % coton, 5 % élasthanne', gsm: 280, care: 'Lavage 30 °C', description: 'Bord-côte pour poignets, cols et ceintures.', roughness: 0.95, sheen: 0.5, sheenRoughness: 0.8, clearcoat: 0, clearcoatRoughness: 0, normalStrength: 1.4, weave: 'rib', repeat: 120, wrinkle: 0.3 },
  { id: 'velvet', label: 'Velours', composition: '80 % coton, 20 % polyester velours', gsm: 300, care: 'Lavage 30 °C, ne pas essorer', description: 'Velours ras au reflet profond.', roughness: 0.9, sheen: 1, sheenRoughness: 0.35, clearcoat: 0, clearcoatRoughness: 0, normalStrength: 0.25, weave: 'pile', repeat: 80, wrinkle: 0.9 },
]

export const textile = (id: MaterialId) => TEXTILES.find((t) => t.id === id) ?? TEXTILES[0]

export const PATTERNS: { id: PatternId; label: string }[] = [
  { id: 'none', label: 'Uni' },
  { id: 'stripes', label: 'Rayures' },
  { id: 'pinstripe', label: 'Fines rayures' },
  { id: 'sideStripes', label: 'Bandes latérales' },
  { id: 'checker', label: 'Damier' },
  { id: 'camo', label: 'Camouflage' },
  { id: 'tigerStripes', label: 'Tigré' },
  { id: 'flames', label: 'Flammes' },
  { id: 'paisley', label: 'Bandana' },
  { id: 'gradient', label: 'Dégradé' },
  { id: 'grid', label: 'Grille' },
  { id: 'dots', label: 'Pois' },
  { id: 'noise', label: 'Chiné' },
  { id: 'image', label: 'Imprimé perso.' },
]

export const STITCHES: { id: StitchStyle; label: string }[] = [
  { id: 'none', label: 'Invisibles' },
  { id: 'single', label: 'Piqûre simple' },
  { id: 'double', label: 'Double piqûre' },
  { id: 'flatlock', label: 'Flatlock' },
  { id: 'contrast', label: 'Contrastées épaisses' },
]

export const PALETTE = ['#0b0b0b', '#1c1c1c', '#2e2e2e', '#4a4a4a', '#7a7a7a', '#a8a8a8', '#d4d4d4', '#f2f2f0', '#ffffff', '#1d2a44', '#3b2f2f', '#5b1a1a', '#8b0000', '#c1121f', '#2d3a2e', '#4b5d3a', '#6b5b3e', '#c2a878', '#e8dcc4', '#ff5a1f', '#f7c548', '#1f6feb', '#7c3aed', '#0f766e']
