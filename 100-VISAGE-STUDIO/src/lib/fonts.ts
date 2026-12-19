import '@fontsource/anton'
import '@fontsource/bebas-neue'
import '@fontsource/oswald/400.css'
import '@fontsource/oswald/700.css'
import '@fontsource/archivo-black'
import '@fontsource/permanent-marker'
import '@fontsource/unifrakturmaguntia'
import '@fontsource/rubik-mono-one'
import '@fontsource/space-grotesk/400.css'
import '@fontsource/space-grotesk/700.css'
import '@fontsource/inter/400.css'
import '@fontsource/inter/600.css'
import '@fontsource/inter/800.css'
import '@fontsource/syne/700.css'
import '@fontsource/syne/800.css'

/** Bibliothèque de polices (embarquées, fonctionnent hors ligne) */
export const FONTS: { id: string; label: string; family: string; style: string }[] = [
  { id: 'Anton', label: 'Anton', family: '"Anton"', style: 'Condensée impact' },
  { id: 'Bebas Neue', label: 'Bebas Neue', family: '"Bebas Neue"', style: 'Titrage' },
  { id: 'Oswald', label: 'Oswald', family: '"Oswald"', style: 'Sport / maillot' },
  { id: 'Archivo Black', label: 'Archivo Black', family: '"Archivo Black"', style: 'Grasse' },
  { id: 'UnifrakturMaguntia', label: 'Gothique', family: '"UnifrakturMaguntia"', style: 'Blackletter' },
  { id: 'Permanent Marker', label: 'Marker', family: '"Permanent Marker"', style: 'Tag / main levée' },
  { id: 'Rubik Mono One', label: 'Rubik Mono', family: '"Rubik Mono One"', style: 'Mono géométrique' },
  { id: 'Syne', label: 'Syne', family: '"Syne"', style: 'Luxe éditorial' },
  { id: 'Space Grotesk', label: 'Space Grotesk', family: '"Space Grotesk"', style: 'Tech' },
  { id: 'Inter', label: 'Inter', family: '"Inter"', style: 'Neutre' },
]

export const fontFamily = (id?: string) => (FONTS.find((f) => f.id === id)?.family ?? '"Inter"') + ', sans-serif'

/** Garantit qu'une police est chargée avant de dessiner dans un canvas */
export async function ensureFont(id: string | undefined, weight = 400, size = 64) {
  try {
    await document.fonts.load(`${weight} ${size}px ${fontFamily(id)}`)
  } catch {
    /* police système de repli */
  }
}

export async function preloadFonts() {
  await Promise.all(FONTS.flatMap((f) => [ensureFont(f.id, 400), ensureFont(f.id, 700)]))
}
