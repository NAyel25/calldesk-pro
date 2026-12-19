import { create } from 'zustand'
import { persist, createJSONStorage, type StateStorage } from 'zustand/middleware'
import { get as idbGet, set as idbSet, del as idbDel } from 'idb-keyval'
import type { Artist, Collection, GarmentDesign, ID, Project, Release, Visual, Workspace } from '../lib/types'
import { uid } from '../lib/util'
import { defaultDesign } from '../three/garments'
import { getBody } from '../three/body'
import { seedWorkspace } from './seed'

// Stockage IndexedDB avec écriture différée (les images pèsent lourd)
const pending = new Map<string, ReturnType<typeof setTimeout>>()
const idbStorage: StateStorage = {
  getItem: async (name) => (await idbGet(name)) ?? null,
  setItem: (name, value) => {
    clearTimeout(pending.get(name))
    pending.set(name, setTimeout(() => void idbSet(name, value), 400))
  },
  removeItem: (name) => idbDel(name),
}

export interface StudioState extends Workspace {
  activeArtistId: ID | null
  hydrated: boolean
  lastChange: number
  // artistes
  addArtist: (a: Partial<Artist>) => ID
  updateArtist: (id: ID, patch: Partial<Artist>) => void
  removeArtist: (id: ID) => void
  setActiveArtist: (id: ID | null) => void
  // projets 3D
  createProject: (o: { name?: string; garment: string; mannequin?: GarmentDesign['mannequin']; artistId?: ID; collectionId?: ID; design?: Partial<GarmentDesign> }) => ID
  updateProject: (id: ID, patch: Partial<Project>) => void
  setDesign: (id: ID, design: GarmentDesign) => void
  duplicateProject: (id: ID) => ID | null
  removeProject: (id: ID) => void
  // collections
  addCollection: (c: Partial<Collection>) => ID
  updateCollection: (id: ID, patch: Partial<Collection>) => void
  removeCollection: (id: ID) => void
  // visuels
  addVisual: (v: Omit<Visual, 'id' | 'createdAt' | 'updatedAt'>) => ID
  updateVisual: (id: ID, patch: Partial<Visual>) => void
  duplicateVisual: (id: ID) => ID | null
  removeVisual: (id: ID) => void
  // sorties
  addRelease: (r: Partial<Release>) => ID
  updateRelease: (id: ID, patch: Partial<Release>) => void
  removeRelease: (id: ID) => void
  // espace de travail
  exportWorkspace: () => Workspace
  importWorkspace: (w: Workspace) => void
  resetWorkspace: () => void
}

const now = () => Date.now()

export const useStudio = create<StudioState>()(
  persist(
    (set, get) => ({
      ...seedWorkspace(),
      activeArtistId: null,
      hydrated: false,
      lastChange: 0,

      addArtist: (a) => {
        const id = uid()
        const artist: Artist = { id, name: 'Nouvel artiste', genre: '', bio: '', colors: ['#0b0b0b', '#f2f2f0', '#7a7a7a'], font: 'Anton', photos: [], socials: {}, createdAt: now(), ...a }
        set((s) => ({ artists: [...s.artists, artist], lastChange: now() }))
        return id
      },
      updateArtist: (id, patch) => set((s) => ({ artists: s.artists.map((a) => (a.id === id ? { ...a, ...patch } : a)), lastChange: now() })),
      removeArtist: (id) =>
        set((s) => ({
          artists: s.artists.filter((a) => a.id !== id),
          projects: s.projects.map((p) => (p.artistId === id ? { ...p, artistId: undefined } : p)),
          collections: s.collections.map((c) => (c.artistId === id ? { ...c, artistId: undefined } : c)),
          visuals: s.visuals.map((v) => (v.artistId === id ? { ...v, artistId: undefined } : v)),
          releases: s.releases.map((r) => (r.artistId === id ? { ...r, artistId: undefined } : r)),
          activeArtistId: s.activeArtistId === id ? null : s.activeArtistId,
          lastChange: now(),
        })),
      setActiveArtist: (id) => set({ activeArtistId: id }),

      createProject: ({ name, garment, mannequin = 'male', artistId, collectionId, design }) => {
        const id = uid()
        const base = defaultDesign(garment, mannequin, getBody(mannequin))
        const p: Project = { id, name: name || 'Nouveau projet', artistId, collectionId, design: { ...base, ...design }, createdAt: now(), updatedAt: now() }
        set((s) => ({ projects: [p, ...s.projects], lastChange: now() }))
        return id
      },
      updateProject: (id, patch) => set((s) => ({ projects: s.projects.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: now() } : p)), lastChange: now() })),
      setDesign: (id, design) => set((s) => ({ projects: s.projects.map((p) => (p.id === id ? { ...p, design, updatedAt: now() } : p)), lastChange: now() })),
      duplicateProject: (id) => {
        const src = get().projects.find((p) => p.id === id)
        if (!src) return null
        const nid = uid()
        const copy: Project = { ...structuredClone(src), id: nid, name: src.name + ' (copie)', createdAt: now(), updatedAt: now() }
        set((s) => ({ projects: [copy, ...s.projects], lastChange: now() }))
        return nid
      },
      removeProject: (id) => set((s) => ({ projects: s.projects.filter((p) => p.id !== id), lastChange: now() })),

      addCollection: (c) => {
        const id = uid()
        set((s) => ({ collections: [...s.collections, { id, name: 'Nouvelle collection', season: '', description: '', createdAt: now(), ...c }], lastChange: now() }))
        return id
      },
      updateCollection: (id, patch) => set((s) => ({ collections: s.collections.map((c) => (c.id === id ? { ...c, ...patch } : c)), lastChange: now() })),
      removeCollection: (id) =>
        set((s) => ({
          collections: s.collections.filter((c) => c.id !== id),
          projects: s.projects.map((p) => (p.collectionId === id ? { ...p, collectionId: undefined } : p)),
          releases: s.releases.map((r) => (r.collectionId === id ? { ...r, collectionId: undefined } : r)),
          lastChange: now(),
        })),

      addVisual: (v) => {
        const id = uid()
        set((s) => ({ visuals: [{ ...v, id, createdAt: now(), updatedAt: now() }, ...s.visuals], lastChange: now() }))
        return id
      },
      updateVisual: (id, patch) => set((s) => ({ visuals: s.visuals.map((v) => (v.id === id ? { ...v, ...patch, updatedAt: now() } : v)), lastChange: now() })),
      duplicateVisual: (id) => {
        const src = get().visuals.find((v) => v.id === id)
        if (!src) return null
        const nid = uid()
        set((s) => ({ visuals: [{ ...structuredClone(src), id: nid, name: src.name + ' (copie)', createdAt: now(), updatedAt: now() }, ...s.visuals], lastChange: now() }))
        return nid
      },
      removeVisual: (id) =>
        set((s) => ({ visuals: s.visuals.filter((v) => v.id !== id), releases: s.releases.map((r) => (r.coverId === id ? { ...r, coverId: undefined } : r)), lastChange: now() })),

      addRelease: (r) => {
        const id = uid()
        set((s) => ({ releases: [...s.releases, { id, title: 'Nouvelle sortie', type: 'single', date: new Date().toISOString().slice(0, 10), status: 'planned', notes: '', createdAt: now(), ...r }], lastChange: now() }))
        return id
      },
      updateRelease: (id, patch) => set((s) => ({ releases: s.releases.map((r) => (r.id === id ? { ...r, ...patch } : r)), lastChange: now() })),
      removeRelease: (id) => set((s) => ({ releases: s.releases.filter((r) => r.id !== id), lastChange: now() })),

      exportWorkspace: () => {
        const { version, artists, projects, collections, visuals, releases } = get()
        return { version, artists, projects, collections, visuals, releases }
      },
      importWorkspace: (w) => set({ ...w, lastChange: 0 }),
      resetWorkspace: () => set({ ...seedWorkspace(), activeArtistId: null, lastChange: now() }),
    }),
    {
      name: '100-visage-studio',
      storage: createJSONStorage(() => idbStorage),
      partialize: (s) => ({ version: s.version, artists: s.artists, projects: s.projects, collections: s.collections, visuals: s.visuals, releases: s.releases, activeArtistId: s.activeArtistId, lastChange: s.lastChange }),
      onRehydrateStorage: () => () => useStudio.setState({ hydrated: true }),
    },
  ),
)

// ---------- sélecteurs pratiques ----------
export const useArtist = (id?: ID | null) => useStudio((s) => (id ? s.artists.find((a) => a.id === id) : undefined))
export const artistName = (artists: Artist[], id?: ID) => artists.find((a) => a.id === id)?.name ?? 'Sans artiste'
