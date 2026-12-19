// 100 VISAGE STUDIO — API (Express + SQLite intégré à Node 22)
// Comptes utilisateurs, sessions et sauvegarde des espaces de travail
// (artistes, projets 3D, collections, visuels, sorties).
import express from 'express'
import { DatabaseSync } from 'node:sqlite'
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { mkdirSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const dataDir = process.env.VISAGE_DATA_DIR || join(here, 'data')
mkdirSync(dataDir, { recursive: true })

const db = new DatabaseSync(join(dataDir, 'studio.db'))
db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'manager',
    password_hash TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS workspaces (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    data TEXT NOT NULL,
    revision INTEGER NOT NULL DEFAULT 1,
    updated_at INTEGER NOT NULL
  );
`)

const hashPassword = (password) => {
  const salt = randomBytes(16).toString('hex')
  return `${salt}:${scryptSync(password, salt, 64).toString('hex')}`
}
const checkPassword = (password, stored) => {
  const [salt, hash] = stored.split(':')
  const a = Buffer.from(hash, 'hex')
  const b = scryptSync(password, salt, 64)
  return a.length === b.length && timingSafeEqual(a, b)
}
const publicUser = (u) => ({ id: u.id, email: u.email, name: u.name, role: u.role })
const newSession = (userId) => {
  const token = randomBytes(32).toString('hex')
  db.prepare('INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)').run(token, userId, Date.now())
  return token
}

const app = express()
app.use(express.json({ limit: '150mb' }))

const auth = (req, res, next) => {
  const token = (req.headers.authorization || '').replace(/^Bearer /, '')
  const row = token && db.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?').get(token)
  if (!row) return res.status(401).json({ error: 'Session invalide ou expirée.' })
  req.user = row
  req.token = token
  next()
}

app.get('/api/health', (_req, res) => res.json({ ok: true, name: '100 VISAGE STUDIO API' }))

app.post('/api/auth/register', (req, res) => {
  const { email, password, name } = req.body || {}
  if (!email || !password || password.length < 6) return res.status(400).json({ error: 'E-mail et mot de passe (6 caractères min.) requis.' })
  const normalized = String(email).trim().toLowerCase()
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(normalized)) return res.status(409).json({ error: 'Un compte existe déjà avec cet e-mail.' })
  const user = { id: randomBytes(8).toString('hex'), email: normalized, name: String(name || normalized.split('@')[0]), role: 'manager' }
  db.prepare('INSERT INTO users (id, email, name, role, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(user.id, user.email, user.name, user.role, hashPassword(password), Date.now())
  res.json({ token: newSession(user.id), user })
})

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body || {}
  const row = db.prepare('SELECT * FROM users WHERE email = ?').get(String(email || '').trim().toLowerCase())
  if (!row || !checkPassword(String(password || ''), row.password_hash)) return res.status(401).json({ error: 'Identifiants incorrects.' })
  res.json({ token: newSession(row.id), user: publicUser(row) })
})

app.post('/api/auth/logout', auth, (req, res) => {
  db.prepare('DELETE FROM sessions WHERE token = ?').run(req.token)
  res.json({ ok: true })
})

app.get('/api/me', auth, (req, res) => res.json({ user: publicUser(req.user) }))

app.get('/api/workspace', auth, (req, res) => {
  const row = db.prepare('SELECT data, revision, updated_at FROM workspaces WHERE user_id = ?').get(req.user.id)
  if (!row) return res.json({ workspace: null, revision: 0, updatedAt: 0 })
  res.json({ workspace: JSON.parse(row.data), revision: row.revision, updatedAt: row.updated_at })
})

app.put('/api/workspace', auth, (req, res) => {
  const { workspace } = req.body || {}
  if (!workspace || typeof workspace !== 'object') return res.status(400).json({ error: 'Espace de travail manquant.' })
  const now = Date.now()
  db.prepare(`INSERT INTO workspaces (user_id, data, revision, updated_at) VALUES (?, ?, 1, ?)
              ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, revision = revision + 1, updated_at = excluded.updated_at`)
    .run(req.user.id, JSON.stringify(workspace), now)
  const { revision } = db.prepare('SELECT revision FROM workspaces WHERE user_id = ?').get(req.user.id)
  res.json({ ok: true, revision, updatedAt: now })
})

// Statistiques rapides pour le tableau de bord de management
app.get('/api/stats', auth, (req, res) => {
  const row = db.prepare('SELECT data FROM workspaces WHERE user_id = ?').get(req.user.id)
  const ws = row ? JSON.parse(row.data) : {}
  const count = (k) => (Array.isArray(ws[k]) ? ws[k].length : 0)
  res.json({ artists: count('artists'), projects: count('projects'), collections: count('collections'), visuals: count('visuals'), releases: count('releases') })
})

// En production, sert l'application compilée
const dist = join(here, '..', 'dist')
if (existsSync(dist)) {
  app.use(express.static(dist))
  app.get(/^(?!\/api).*/, (_req, res) => res.sendFile(join(dist, 'index.html')))
}

const port = Number(process.env.PORT || 8787)
app.listen(port, () => console.log(`100 VISAGE STUDIO API → http://localhost:${port}`))
