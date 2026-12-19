import { create } from 'zustand'
import type { GarmentDesign, ID } from '../lib/types'
import { useStudio } from './studio'

/** Historique annuler / rétablir de l'atelier 3D */
interface EditorState {
  projectId: ID | null
  past: GarmentDesign[]
  future: GarmentDesign[]
  lastKey: string | null
  lastAt: number
  open: (id: ID) => void
  /** applique une modification ; `mergeKey` regroupe les réglages continus (curseurs) */
  apply: (fn: (d: GarmentDesign) => GarmentDesign, mergeKey?: string) => void
  undo: () => void
  redo: () => void
}

const current = (id: ID | null) => useStudio.getState().projects.find((p) => p.id === id)?.design

export const useEditor = create<EditorState>()((set, get) => ({
  projectId: null,
  past: [],
  future: [],
  lastKey: null,
  lastAt: 0,
  open: (id) => set({ projectId: id, past: [], future: [], lastKey: null }),
  apply: (fn, mergeKey) => {
    const { projectId, past, lastKey, lastAt } = get()
    const d = current(projectId)
    if (!projectId || !d) return
    const next = fn(structuredClone(d))
    const merge = mergeKey && mergeKey === lastKey && Date.now() - lastAt < 900
    set({ past: merge ? past : [...past.slice(-80), d], future: [], lastKey: mergeKey ?? null, lastAt: Date.now() })
    useStudio.getState().setDesign(projectId, next)
  },
  undo: () => {
    const { projectId, past, future } = get()
    const d = current(projectId)
    if (!projectId || !d || !past.length) return
    const prev = past[past.length - 1]
    set({ past: past.slice(0, -1), future: [d, ...future], lastKey: null })
    useStudio.getState().setDesign(projectId, prev)
  },
  redo: () => {
    const { projectId, past, future } = get()
    const d = current(projectId)
    if (!projectId || !d || !future.length) return
    const [next, ...rest] = future
    set({ past: [...past, d], future: rest, lastKey: null })
    useStudio.getState().setDesign(projectId, next)
  },
}))
