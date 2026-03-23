require('dotenv').config()
const express = require('express')
const cors = require('cors')
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')
const { initDb, getDb, save } = require('./db')

const app = express()
const PORT = process.env.PORT || 3001
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-in-production'

// ─── MIDDLEWARE ─────────────────────────────────────────────
app.use(cors({
  origin: ['http://localhost:5173', 'http://localhost:5174', 'http://localhost:4173'],
  credentials: true
}))
app.use(express.json({ limit: '50mb' }))

// ─── AUTH MIDDLEWARE ────────────────────────────────────────
function verifyToken(req, res, next) {
  const auth = req.headers.authorization
  if (!auth || !auth.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Token manquant' })
  }
  try {
    const decoded = jwt.verify(auth.slice(7), JWT_SECRET)
    req.userId = decoded.userId
    next()
  } catch {
    res.status(401).json({ error: 'Token invalide ou expiré' })
  }
}

// ─── SQL HELPERS (sql.js uses different API than better-sqlite3) ──
function dbGet(sql, params = []) {
  const db = getDb()
  const stmt = db.prepare(sql)
  stmt.bind(params)
  if (stmt.step()) {
    const row = stmt.getAsObject()
    stmt.free()
    return row
  }
  stmt.free()
  return null
}

function dbRun(sql, params = []) {
  const db = getDb()
  db.run(sql, params)
  save()
  return { lastInsertRowid: db.exec("SELECT last_insert_rowid()")[0]?.values[0]?.[0] }
}

// ─── VALID DATA KEYS ────────────────────────────────────────
const VALID_KEYS = [
  'settings', 'meals', 'workouts', 'programs',
  'photos', 'weights', 'notes', 'custom-foods', 'custom-exercises', 'completed-sessions'
]

// ─── AUTH ROUTES ────────────────────────────────────────────
app.post('/api/auth/register', (req, res) => {
  const { email, password } = req.body
  if (!email || !password) {
    return res.status(400).json({ error: 'Email et mot de passe requis' })
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Mot de passe trop court (min 6 caractères)' })
  }
  const existing = dbGet('SELECT id FROM users WHERE email=?', [email.toLowerCase()])
  if (existing) {
    return res.status(409).json({ error: 'Cet email est déjà utilisé' })
  }
  const hash = bcrypt.hashSync(password, 10)
  const result = dbRun('INSERT INTO users (email, password) VALUES (?, ?)', [email.toLowerCase(), hash])
  const userId = result.lastInsertRowid
  const token = jwt.sign({ userId, email: email.toLowerCase() }, JWT_SECRET, { expiresIn: '30d' })
  res.status(201).json({ token, user: { id: userId, email: email.toLowerCase() } })
})

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body
  if (!email || !password) {
    return res.status(400).json({ error: 'Email et mot de passe requis' })
  }
  const user = dbGet('SELECT * FROM users WHERE email=?', [email.toLowerCase()])
  if (!user || !bcrypt.compareSync(password, user.password)) {
    return res.status(401).json({ error: 'Email ou mot de passe incorrect' })
  }
  const token = jwt.sign({ userId: user.id, email: user.email }, JWT_SECRET, { expiresIn: '30d' })
  res.json({ token, user: { id: user.id, email: user.email } })
})

// ─── DATA ROUTES (generic key-value store per user) ─────────
app.get('/api/:key', verifyToken, (req, res) => {
  const { key } = req.params
  if (!VALID_KEYS.includes(key)) return res.status(404).json({ error: 'Clé inconnue' })
  const row = dbGet('SELECT data FROM user_data WHERE user_id=? AND key=?', [req.userId, key])
  res.json({ data: row ? JSON.parse(row.data) : null })
})

app.put('/api/:key', verifyToken, (req, res) => {
  const { key } = req.params
  if (!VALID_KEYS.includes(key)) return res.status(404).json({ error: 'Clé inconnue' })
  const { data } = req.body
  const existing = dbGet('SELECT id FROM user_data WHERE user_id=? AND key=?', [req.userId, key])
  if (existing) {
    dbRun('UPDATE user_data SET data=? WHERE user_id=? AND key=?', [JSON.stringify(data), req.userId, key])
  } else {
    dbRun('INSERT INTO user_data (user_id, key, data) VALUES (?, ?, ?)', [req.userId, key, JSON.stringify(data)])
  }
  res.json({ ok: true })
})

// ─── RESET ALL USER DATA ────────────────────────────────────
app.delete('/api/user/data', verifyToken, (req, res) => {
  dbRun('DELETE FROM user_data WHERE user_id=?', [req.userId])
  res.json({ ok: true })
})

// ─── START ───────────────────────────────────────────────────
async function start() {
  await initDb()
  app.listen(PORT, () => {
    console.log(`[Server] Running on http://localhost:${PORT}`)
  })
}

start()
