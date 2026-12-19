import { create } from 'zustand'
import { useStudio } from './studio'
import type { Workspace } from '../lib/types'

export interface User { id: string; email: string; name: string; role: string }
type Status = 'local' | 'syncing' | 'synced' | 'error' | 'offline'

interface SyncState {
  token: string | null
  user: User | null
  status: Status
  lastSync: number
  error: string | null
  serverAvailable: boolean
  login: (email: string, password: string) => Promise<{ remote: Workspace | null }>
  register: (email: string, password: string, name: string) => Promise<void>
  logout: () => Promise<void>
  push: () => Promise<void>
  pull: () => Promise<Workspace | null>
}

const TOKEN_KEY = '100visage.token'
const USER_KEY = '100visage.user'

async function api<T>(path: string, init: RequestInit = {}, token?: string | null): Promise<T> {
  const res = await fetch('/api' + path, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(init.headers || {}) },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || `Erreur serveur (${res.status})`)
  return data as T
}

export const useSync = create<SyncState>()((set, get) => ({
  token: localStorage.getItem(TOKEN_KEY),
  user: JSON.parse(localStorage.getItem(USER_KEY) || 'null'),
  status: localStorage.getItem(TOKEN_KEY) ? 'synced' : 'local',
  lastSync: 0,
  error: null,
  serverAvailable: false,

  login: async (email, password) => {
    const r = await api<{ token: string; user: User }>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) })
    localStorage.setItem(TOKEN_KEY, r.token)
    localStorage.setItem(USER_KEY, JSON.stringify(r.user))
    set({ token: r.token, user: r.user, error: null })
    const remote = await get().pull()
    return { remote }
  },
  register: async (email, password, name) => {
    const r = await api<{ token: string; user: User }>('/auth/register', { method: 'POST', body: JSON.stringify({ email, password, name }) })
    localStorage.setItem(TOKEN_KEY, r.token)
    localStorage.setItem(USER_KEY, JSON.stringify(r.user))
    set({ token: r.token, user: r.user, error: null })
    await get().push()
  },
  logout: async () => {
    const { token } = get()
    try { await api('/auth/logout', { method: 'POST' }, token) } catch { /* déjà expirée */ }
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
    set({ token: null, user: null, status: 'local' })
  },
  push: async () => {
    const { token } = get()
    if (!token) return
    set({ status: 'syncing' })
    try {
      await api('/workspace', { method: 'PUT', body: JSON.stringify({ workspace: useStudio.getState().exportWorkspace() }) }, token)
      set({ status: 'synced', lastSync: Date.now(), error: null })
    } catch (e) {
      set({ status: 'error', error: (e as Error).message })
    }
  },
  pull: async () => {
    const { token } = get()
    if (!token) return null
    const r = await api<{ workspace: Workspace | null }>('/workspace', {}, token)
    return r.workspace
  },
}))

/** Démarre la synchronisation automatique (différée) avec le serveur */
export function startSync() {
  fetch('/api/health').then((r) => useSync.setState({ serverAvailable: r.ok })).catch(() => useSync.setState({ serverAvailable: false, status: useSync.getState().token ? 'offline' : 'local' }))
  let timer: ReturnType<typeof setTimeout> | undefined
  useStudio.subscribe((s, prev) => {
    if (s.lastChange === prev.lastChange || !useSync.getState().token) return
    clearTimeout(timer)
    timer = setTimeout(() => void useSync.getState().push(), 2500)
  })
}
