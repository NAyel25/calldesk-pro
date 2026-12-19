import type { Workspace } from '../lib/types'
import { defaultDesign } from '../three/garments'
import { getBody } from '../three/body'

const inDays = (n: number) => {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return d.toISOString().slice(0, 10)
}

/** Espace de travail de départ : les deux artistes gérés + exemples modifiables */
export function seedWorkspace(): Workspace {
  const t = Date.now()
  const male = getBody('male')

  const balaclava = defaultDesign('balaclava', 'male', male)
  balaclava.layers = balaclava.layers.map((l) => ({ ...l, text: 'LMDS', font: 'UnifrakturMaguntia' }))

  const jersey = defaultDesign('jersey', 'male', male)
  jersey.zones.body = { ...jersey.zones.body, color: '#f2f2f0', material: 'mesh' }
  jersey.zones.sleeves = { ...jersey.zones.sleeves, color: '#0b0b0b' }
  jersey.zones.trim = { ...jersey.zones.trim, color: '#0b0b0b' }
  jersey.layers = jersey.layers.map((l) => ({ ...l, color: '#0b0b0b', outline: '#7a7a7a', text: l.name === 'Nom dos' ? 'NOTRACE' : l.text }))

  return {
    version: 1,
    artists: [
      {
        id: 'lmds', name: 'LMDS', genre: 'Rap', label: '100 VISAGE',
        bio: 'Biographie à compléter : parcours, influences, projets marquants.',
        colors: ['#0b0b0b', '#f2f2f0', '#8b0000'], font: 'UnifrakturMaguntia', photos: [], socials: {}, createdAt: t,
      },
      {
        id: 'notrace', name: 'NOTRACE', genre: 'Rap', label: '100 VISAGE',
        bio: 'Biographie à compléter : parcours, influences, projets marquants.',
        colors: ['#0b0b0b', '#d4d4d4', '#4a4a4a'], font: 'Anton', photos: [], socials: {}, createdAt: t,
      },
    ],
    collections: [
      { id: 'col-lmds', name: 'LMDS — Drop 01', artistId: 'lmds', season: 'Hiver', description: 'Première collection merch de LMDS (exemple modifiable).', createdAt: t },
      { id: 'col-notrace', name: 'NOTRACE — Tour', artistId: 'notrace', season: 'Tournée', description: 'Merch de tournée NOTRACE (exemple modifiable).', createdAt: t },
    ],
    projects: [
      { id: 'p-lmds-cagoule', name: 'Cagoule signature LMDS', artistId: 'lmds', collectionId: 'col-lmds', design: balaclava, createdAt: t, updatedAt: t },
      { id: 'p-notrace-maillot', name: 'Maillot NOTRACE', artistId: 'notrace', collectionId: 'col-notrace', design: jersey, createdAt: t, updatedAt: t - 1000 },
    ],
    visuals: [],
    releases: [
      { id: 'r1', artistId: 'lmds', title: 'Single (exemple)', type: 'single', date: inDays(12), status: 'production', notes: 'Exemple : remplacez par la vraie sortie.', collectionId: 'col-lmds', createdAt: t },
      { id: 'r2', artistId: 'lmds', title: 'Clip (exemple)', type: 'clip', date: inDays(19), status: 'planned', notes: 'Exemple : tournage, montage, mise en ligne.', createdAt: t },
      { id: 'r3', artistId: 'notrace', title: 'EP (exemple)', type: 'ep', date: inDays(34), status: 'planned', notes: 'Exemple : remplacez par la vraie sortie.', collectionId: 'col-notrace', createdAt: t },
      { id: 'r4', artistId: 'notrace', title: 'Campagne teasing (exemple)', type: 'campaign', date: inDays(26), status: 'idea', notes: 'Exemple : stories, teasers TikTok, annonce.', createdAt: t },
    ],
  }
}
