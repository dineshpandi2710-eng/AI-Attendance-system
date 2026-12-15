const express = require('express')
const cors = require('cors')
const Database = require('better-sqlite3')
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')
const multer = require('multer')
const fs = require('fs')
const path = require('path')

const app = express()
app.use(cors())
app.use(express.json())

// Static photo serving
fs.mkdirSync(path.join(__dirname, 'uploads/photos'), { recursive: true })
fs.mkdirSync(path.join(__dirname, 'uploads'), { recursive: true })
app.use('/photos', express.static(path.join(__dirname, 'uploads/photos')))

const db = new Database('videoattend.db')
const SECRET = 'demo-secret-change-later'

// ── Tables ────────────────────────────────────────────
db.exec(`
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY, email TEXT UNIQUE,
  password TEXT, name TEXT, role TEXT
);
CREATE TABLE IF NOT EXISTS students(
  id INTEGER PRIMARY KEY, roll INTEGER UNIQUE,
  student_id TEXT, reg_no TEXT, name TEXT,
  class TEXT, dept TEXT DEFAULT 'CSE',
  year TEXT DEFAULT 'Second Year',
  photo TEXT, active INTEGER DEFAULT 1
);
CREATE TABLE IF NOT EXISTS subjects(
  id INTEGER PRIMARY KEY, name TEXT,
  faculty TEXT, class TEXT
);
CREATE TABLE IF NOT EXISTS sessions(
  id INTEGER PRIMARY KEY, class TEXT,
  subject_id INTEGER, period INTEGER, date TEXT,
  status TEXT DEFAULT 'draft', created_by TEXT,
  approved_by TEXT, approved_at TEXT,
  UNIQUE(class, subject_id, period, date)
);
CREATE TABLE IF NOT EXISTS evidence(
  id INTEGER PRIMARY KEY, session_id INTEGER,
  source TEXT, stored_name TEXT,
  original_name TEXT, created_at TEXT
);
CREATE TABLE IF NOT EXISTS candidates(
  id INTEGER PRIMARY KEY, session_id INTEGER,
  source TEXT, roll INTEGER,
  result TEXT, confidence INTEGER, ts TEXT,
  UNIQUE(session_id, source, roll)
);
CREATE TABLE IF NOT EXISTS decisions(
  session_id INTEGER, roll INTEGER,
  decision TEXT, reason TEXT,
  by_user TEXT, at TEXT,
  PRIMARY KEY(session_id, roll)
);
CREATE TABLE IF NOT EXISTS records(
  session_id INTEGER, roll INTEGER,
  status TEXT, PRIMARY KEY(session_id, roll)
);
CREATE TABLE IF NOT EXISTS audit(
  id INTEGER PRIMARY KEY, at TEXT,
  who TEXT, action TEXT
);
`)

// ── Seed Users ────────────────────────────────────────
if (db.prepare('SELECT COUNT(*) c FROM users').get().c === 0) {
  const u = db.prepare('INSERT INTO users(email,password,name,role) VALUES(?,?,?,?)')
  u.run('admin@demo', bcrypt.hashSync('admin123', 10), 'Administrator', 'admin')
  u.run('faculty@demo', bcrypt.hashSync('faculty123', 10), 'Demo Faculty', 'faculty')
  u.run('reviewer@demo', bcrypt.hashSync('review123', 10), 'Attendance Reviewer', 'reviewer')
}

// ── Seed 57 Students ──────────────────────────────────
if (db.prepare('SELECT COUNT(*) c FROM students').get().c === 0) {
  const s = db.prepare('INSERT INTO students(roll,student_id,reg_no,name,class,dept,year,active) VALUES(?,?,?,?,?,?,?,1)')
  const data = [
    [1,'SRM-001','911125104001','AARA DHILBER K'],
    [2,'SRM-002','911125104002','AMIRTHA PONVARSHINI S'],
    [3,'SRM-003','911125104003','ANNUNITHA RAJ A'],
    [4,'SRM-004','911125104004','ANURAGAN M'],
    [5,'SRM-005','911125104005','ANUSGA M'],
    [6,'SRM-006','911125104006','ARTHI B M'],
    [7,'SRM-007','911125104007','ARTHY BHAVANA A'],
    [8,'SRM-008','911125104008','BALARANJANI M'],
    [9,'SRM-009','911125104009','BALAYOGESH R'],
    [10,'SRM-010','911125104010','BHAVANA M'],
    [11,'SRM-011','911125104011','BHAVATHALANI P'],
    [12,'SRM-012','911125104012','BHUVANASUNDHARI N'],
    [13,'SRM-013','911125104013','CELSIYA BAANU I'],
    [14,'SRM-014','911125104014','DEVADARSHINI K R'],
    [15,'SRM-015','911125104015','DHANUSH A'],
    [16,'SRM-016','911125104016','DHARSHAN N'],
    [17,'SRM-017','911125104017','DHARSHIKA N S'],
    [18,'SRM-018','911125104018','DHARSNI K'],
    [19,'SRM-019','911125104019','DHARUN ABISHEIK S'],
    [20,'SRM-020','911125104020','DINESH KARTHICK S'],
    [21,'SRM-021','911125104021','DINESHPANDI N'],
    [22,'SRM-022','911125104022','DIVYA S'],
    [23,'SRM-023','911125104023','ESSAKKI SANDHIYA B'],
    [24,'SRM-024','911125104024','GOKUL PANDI N'],
    [25,'SRM-025','911125104025','HARINI M'],
    [26,'SRM-026','911125104026','HARINI R'],
    [27,'SRM-027','911125104027','HARINI P A'],
    [28,'SRM-028','911125104028','HARI PRASATH R'],
    [29,'SRM-029','911125104029','HARIPRIYA P'],
    [30,'SRM-030','911125104030','HARISH A'],
    [31,'SRM-031','911125104031','HARISH T'],
    [32,'SRM-032','911125104032','HARI SRI S'],
    [33,'SRM-033','911125104033','HARSHINI P'],
    [34,'SRM-034','911125104034','HARSHINI V'],
    [35,'SRM-035','911125104035','HARSHITHA V'],
    [36,'SRM-036','911125104036','HEMAVARNA S'],
    [37,'SRM-037','911125104037','ILAKIYA S'],
    [38,'SRM-038','911125104039','JANANI V'],
    [39,'SRM-039','911125104040','JANANI M'],
    [40,'SRM-040','911125104041','JANANI ASOKAN'],
    [41,'SRM-041','911125104042','JASMINE CINDLA B'],
    [42,'SRM-042','911125104043','JEEVAN KISHORE T'],
    [43,'SRM-043','911125104044','JEYA SRI R'],
    [44,'SRM-044','911125104045','JEYSIVAHARIS G'],
    [45,'SRM-045','911125104046','KAMALESH M'],
    [46,'SRM-046','911125104047','KARTHIKA M'],
    [47,'SRM-047','911125104048','KARTHIKAA K S'],
    [48,'SRM-048','911125104049','KEVIN CYRUS RAJSINGH D'],
    [49,'SRM-049','911125104050','KINGSLY AZHARIYA A'],
    [50,'SRM-050','911125104051','KISHORRE CHARAN N'],
    [51,'SRM-051','911125104052','KOUSALYA LAKSHMI K'],
    [52,'SRM-052','911125104053','LAKSHMI NARAYANAN S A'],
    [53,'SRM-053','911125104054','LATHIKA M'],
    [54,'SRM-054','911125104055','LOGEETHA K'],
    [55,'SRM-055','911125104056','MANISHA S'],
    [56,'SRM-056','911125104057','MUKESH KANNAN M'],
    [57,'SRM-057','911125104058','MUKISHA M'],
  ]
  data.forEach(([roll, sid, reg, name]) =>
    s.run(roll, sid, reg, name, 'CSE-A', 'CSE', 'Second Year'))
}

// ── Seed Subjects ─────────────────────────────────────
if (db.prepare('SELECT COUNT(*) c FROM subjects').get().c === 0) {
  const sb = db.prepare('INSERT INTO subjects(name,faculty,class) VALUES(?,?,?)')
  sb.run('Data Structures', 'Dr. Meenakshi R', 'CSE-A')
  sb.run('Operating Systems', 'Demo Faculty', 'CSE-A')
  sb.run('Database Management Systems', 'Prof. Suresh K', 'CSE-B')
  sb.run('Computer Networks', 'Dr. Anitha P', 'CSE-B')
  sb.run('Software Engineering', 'Prof. Vignesh S', 'CSE-C')
  sb.run('Java Programming', 'Prof. Kalaivani M', 'CSE-A')
}

// ── Helpers ───────────────────────────────────────────
const userName = (id) => {
  const u = db.prepare('SELECT name FROM users WHERE id=?').get(id)
  return u ? u.name : 'Unknown'
}

const addAudit = (who, action) =>
  db.prepare('INSERT INTO audit(at,who,action) VALUES(?,?,?)').run(new Date().toISOString(), who, action)

// ── Middleware ────────────────────────────────────────
function auth(req, res, next) {
  try {
    req.user = jwt.verify(
      (req.headers.authorization || '').replace('Bearer ', ''), SECRET
    )
    next()
  } catch {
    res.status(401).json({ error: 'Login required' })
  }
}

function adminOnly(req, res, next) {
  if (req.user.role !== 'admin')
    return res.status(403).json({ error: 'Admin mattum access' })
  next()
}

function canAccess(req, sessionId) {
  const s = db.prepare(`
    SELECT s.*, sb.faculty, sb.name AS subject
    FROM sessions s JOIN subjects sb ON sb.id = s.subject_id
    WHERE s.id=?`).get(sessionId)
  if (!s) return null
  if (req.user.role === 'faculty' && s.faculty !== userName(req.user.id)) return null
  return s
}

// ── Multer ────────────────────────────────────────────
const upload = multer({
  dest: 'uploads/',
  limits: { fileSize: 500 * 1024 * 1024 },
  fileFilter: (req, f, cb) =>
    f.mimetype.startsWith('video/') ? cb(null, true) : cb(new Error('Video only')),
})

const photoUpload = multer({
  dest: 'uploads/photos/',
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, f, cb) =>
    f.mimetype.startsWith('image/') ? cb(null, true) : cb(new Error('Image only')),
})

// ── Demo candidates ───────────────────────────────────
function demoCandidates(k) {
  const out = []
  for (let i = 0; i < 57; i++) {
    const r = (i * (k ? 53 : 37) + k * 11) % 100
    let result = 'Not detected', conf = 0
    if (r < 68) { result = 'Identified'; conf = 88 + (r % 10) }
    else if (r < 80) { result = 'Uncertain'; conf = 55 + (r % 15) }
    const ts = conf
      ? '00:' + String(5 + (i % 40)).padStart(2, '0') + ':' + String((i * 7) % 60).padStart(2, '0')
      : '-'
    out.push({ roll: i + 1, result, conf, ts })
  }
  return out
}

// ══════════════════════════════════════════════════════
// ROUTES
// ══════════════════════════════════════════════════════

// ── Login ─────────────────────────────────────────────
app.post('/api/login', (req, res) => {
  const { email, password } = req.body
  const u = db.prepare('SELECT * FROM users WHERE email=?').get(email)
  if (!u || !bcrypt.compareSync(password || '', u.password))
    return res.status(401).json({ error: 'Wrong email or password' })
  const token = jwt.sign({ id: u.id, role: u.role }, SECRET, { expiresIn: '8h' })
  res.json({ token, user: { name: u.name, role: u.role } })
})

// ── Students ──────────────────────────────────────────
app.get('/api/subjects', auth, (req, res) => {
  res.json(db.prepare('SELECT * FROM subjects').all())
})
app.get('/api/students', auth, (req, res) => {
  res.json(db.prepare('SELECT * FROM students ORDER BY roll').all())
})
app.post('/api/students', auth, adminOnly, (req, res) => {
  const { roll, student_id, reg_no, name, cls } = req.body
  if (!roll || !name) return res.status(400).json({ error: 'Roll and name venum' })
  try {
    db.prepare('INSERT INTO students(roll,student_id,reg_no,name,class,dept,year,active) VALUES(?,?,?,?,?,?,?,1)')
      .run(roll, student_id || 'SRM-' + roll, reg_no || '', name, cls || 'CSE-A', 'CSE', 'Second Year')
    res.json({ ok: true })
  } catch {
    res.status(409).json({ error: 'Roll number already irukku' })
  }
})

app.put('/api/students/:roll', auth, adminOnly, (req, res) => {
  const { name, student_id, reg_no, cls, dept, year } = req.body
  db.prepare('UPDATE students SET name=?,student_id=?,reg_no=?,class=?,dept=?,year=? WHERE roll=?')
    .run(name, student_id, reg_no, cls, dept || 'CSE', year || 'Second Year', req.params.roll)
  res.json({ ok: true })
})

app.delete('/api/students/:roll', auth, adminOnly, (req, res) => {
  db.prepare('DELETE FROM students WHERE roll=?').run(req.params.roll)
  res.json({ ok: true })
})

app.patch('/api/students/:roll/deactivate', auth, adminOnly, (req, res) => {
  db.prepare('UPDATE students SET active=0 WHERE roll=?').run(req.params.roll)
  res.json({ ok: true })
})

// Photo upload
app.post('/api/students/:roll/photo', auth, adminOnly, (req, res) => {
  photoUpload.single('photo')(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message })
    if (!req.file) return res.status(400).json({ error: 'Photo venum' })
    const old = db.prepare('SELECT photo FROM students WHERE roll=?').get(req.params.roll)
    if (old && old.photo) {
      try { fs.unlinkSync(path.join(__dirname, 'uploads/photos', old.photo)) } catch {}
    }
    db.prepare('UPDATE students SET photo=? WHERE roll=?')
      .run(req.file.filename, req.params.roll)
    res.json({ ok: true, photo: req.file.filename })
  })
})

// CSV import
app.post('/api/students/import', auth, adminOnly, (req, res) => {
  const { rows } = req.body
  if (!Array.isArray(rows)) return res.status(400).json({ error: 'rows array venum' })
  const ins = db.prepare('INSERT OR IGNORE INTO students(roll,student_id,reg_no,name,class,dept,year,active) VALUES(?,?,?,?,?,?,?,1)')
  let added = 0, skipped = 0
  rows.forEach(r => {
    try {
      ins.run(r.roll, r.student_id || '', r.reg_no || '', r.name, r.class || 'CSE-A', r.dept || 'CSE', r.year || 'Second Year')
      added++
    } catch { skipped++ }
  })
  addAudit('admin', 'CSV import: ' + added + ' added, ' + skipped + ' skipped')
  res.json({ ok: true, added, skipped })
})

// ── Subjects ──────────────────────────────────────────
app.get('/api/subjects', auth, (req, res) => {
  let all = db.prepare('SELECT * FROM subjects').all()
  if (req.user.role === 'faculty') {
    const me = userName(req.user.id)
    all = all.filter(s => s.faculty === me)
  }
  res.json(all)
})

app.post('/api/subjects', auth, adminOnly, (req, res) => {
  const { name, faculty, cls } = req.body
  if (!name || !faculty) return res.status(400).json({ error: 'Name and faculty venum' })
  try {
    db.prepare('INSERT INTO subjects(name,faculty,class) VALUES(?,?,?)').run(name, faculty, cls || 'CSE-A')
    res.json({ ok: true })
  } catch { res.status(409).json({ error: 'Subject already irukku' }) }
})

app.put('/api/subjects/:id', auth, adminOnly, (req, res) => {
  const { name, faculty, cls } = req.body
  db.prepare('UPDATE subjects SET name=?,faculty=?,class=? WHERE id=?').run(name, faculty, cls, req.params.id)
  res.json({ ok: true })
})

app.delete('/api/subjects/:id', auth, adminOnly, (req, res) => {
  db.prepare('DELETE FROM subjects WHERE id=?').run(req.params.id)
  res.json({ ok: true })
})

// ── Sessions ──────────────────────────────────────────
app.get('/api/sessions', auth, (req, res) => {
  let rows = db.prepare(`
    SELECT s.id, s.class, sb.name AS subject, sb.faculty,
           s.period, s.date, s.status
    FROM sessions s JOIN subjects sb ON sb.id = s.subject_id
    ORDER BY s.id DESC`).all()
  if (req.user.role === 'faculty') {
    const me = userName(req.user.id)
    rows = rows.filter(r => r.faculty === me)
  }
  res.json(rows)
})

app.post('/api/sessions', auth, (req, res) => {
  const { subject_id, period, date } = req.body
  const sb = db.prepare('SELECT * FROM subjects WHERE id=?').get(subject_id)
  if (!sb || !period || !date) return res.status(400).json({ error: 'Subject, period, date venum' })
  const me = userName(req.user.id)
  if (req.user.role === 'faculty' && sb.faculty !== me)
    return res.status(403).json({ error: 'Indha subject ungalukku assign aagala' })
  try {
    db.prepare('INSERT INTO sessions(class,subject_id,period,date,created_by) VALUES(?,?,?,?,?)')
      .run(sb.class, sb.id, period, date, me)
    res.json({ ok: true })
  } catch {
    res.status(409).json({ error: 'Duplicate session: already irukku' })
  }
})

// ── CCTV ─────────────────────────────────────────────
app.post('/api/sessions/:id/cctv', auth, (req, res) => {
  const sess = canAccess(req, req.params.id)
  if (!sess) return res.status(403).json({ error: 'Access illa' })
  upload.single('video')(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message })
    if (req.file) {
      db.prepare('INSERT INTO evidence(session_id,source,stored_name,original_name,created_at) VALUES(?,?,?,?,?)')
        .run(sess.id, 'cctv', req.file.filename, req.file.originalname, new Date().toISOString())
    }
    db.prepare('DELETE FROM candidates WHERE session_id=? AND source=?').run(sess.id, 'cctv')
    const ins = db.prepare('INSERT INTO candidates(session_id,source,roll,result,confidence,ts) VALUES(?,?,?,?,?,?)')
    demoCandidates(0).forEach(c => ins.run(sess.id, 'cctv', c.roll, c.result, c.conf, c.ts))
    res.json({ ok: true })
  })
})

app.get('/api/sessions/:id/candidates', auth, (req, res) => {
  const sess = canAccess(req, req.params.id)
  if (!sess) return res.status(403).json({ error: 'Access illa' })
  const rows = db.prepare(`
    SELECT c.roll, st.name, st.reg_no, st.photo,
           c.result, c.confidence, c.ts
    FROM candidates c
    JOIN students st ON st.roll = c.roll
    WHERE c.session_id=? AND c.source='cctv'
    ORDER BY c.roll`).all(sess.id)
  res.json({ session: sess, rows })
})

// ── Staff Video ───────────────────────────────────────
app.post('/api/sessions/:id/staff', auth, (req, res) => {
  const sess = canAccess(req, req.params.id)
  if (!sess) return res.status(403).json({ error: 'Access illa' })
  upload.single('video')(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message })
    if (req.file) {
      db.prepare('INSERT INTO evidence(session_id,source,stored_name,original_name,created_at) VALUES(?,?,?,?,?)')
        .run(sess.id, 'staff', req.file.filename, req.file.originalname, new Date().toISOString())
    }
    db.prepare('DELETE FROM candidates WHERE session_id=? AND source=?').run(sess.id, 'staff')
    const ins = db.prepare('INSERT INTO candidates(session_id,source,roll,result,confidence,ts) VALUES(?,?,?,?,?,?)')
    demoCandidates(1).forEach(c => ins.run(sess.id, 'staff', c.roll, c.result, c.conf, c.ts))
    res.json({ ok: true })
  })
})

// ── Cross Verify ──────────────────────────────────────
app.get('/api/sessions/:id/compare', auth, (req, res) => {
  const sess = canAccess(req, req.params.id)
  if (!sess) return res.status(403).json({ error: 'Access illa' })
  const get = (src) => Object.fromEntries(
    db.prepare('SELECT roll,result,confidence,ts FROM candidates WHERE session_id=? AND source=?')
      .all(sess.id, src).map(r => [r.roll, r]))
  const c = get('cctv'), s = get('staff')
  const d = Object.fromEntries(
    db.prepare('SELECT * FROM decisions WHERE session_id=?').all(sess.id).map(r => [r.roll, r]))
  const rows = db.prepare('SELECT roll,name,reg_no,photo FROM students WHERE class=? ORDER BY roll').all(sess.class)
    .map(st => ({ ...st, cctv: c[st.roll] || null, staff: s[st.roll] || null, decision: d[st.roll] || null }))
  res.json({ rows, hasCctv: Object.keys(c).length > 0, hasStaff: Object.keys(s).length > 0 })
})

// ── Decisions ─────────────────────────────────────────
app.post('/api/sessions/:id/decision', auth, (req, res) => {
  const sess = canAccess(req, req.params.id)
  if (!sess) return res.status(403).json({ error: 'Access illa' })
  const { roll, decision, reason } = req.body
  if (!['P', 'A'].includes(decision) || !reason || reason.trim().length < 3)
    return res.status(400).json({ error: 'Decision and reason venum' })
  const me = userName(req.user.id)
  db.prepare('INSERT OR REPLACE INTO decisions VALUES(?,?,?,?,?,?)')
    .run(sess.id, roll, decision, reason.trim(), me, new Date().toISOString())
  addAudit(me, 'Session ' + sess.id + ': roll ' + roll + ' marked ' + decision + '. Reason: ' + reason)
  res.json({ ok: true })
})

// ── Approve ───────────────────────────────────────────
app.post('/api/sessions/:id/approve', auth, (req, res) => {
  const sess = canAccess(req, req.params.id)
  if (!sess) return res.status(403).json({ error: 'Access illa' })
  if (sess.status === 'final') return res.status(409).json({ error: 'Already approved' })
  const n = db.prepare('SELECT COUNT(DISTINCT source) n FROM candidates WHERE session_id=?').get(sess.id).n
  if (n < 2) return res.status(400).json({ error: 'CCTV-um Staff video-um process pannunga' })
  const get = (src) => Object.fromEntries(
    db.prepare('SELECT roll,result,confidence FROM candidates WHERE session_id=? AND source=?')
      .all(sess.id, src).map(r => [r.roll, r]))
  const c = get('cctv'), s = get('staff')
  const d = Object.fromEntries(
    db.prepare('SELECT roll,decision FROM decisions WHERE session_id=?').all(sess.id).map(r => [r.roll, r.decision]))
  const sup = (x) => x && x.result === 'Identified' && x.confidence >= 85
  const rows = db.prepare('SELECT roll FROM students WHERE class=?').all(sess.class).map(st => ({
    roll: st.roll,
    status: sup(c[st.roll]) && sup(s[st.roll]) ? 'P' : d[st.roll] || '?',
  }))
  const ins = db.prepare('INSERT OR REPLACE INTO records VALUES(?,?,?)')
  db.transaction(() => rows.forEach(r => ins.run(sess.id, r.roll, r.status)))()
  const me = userName(req.user.id)
  db.prepare("UPDATE sessions SET status='final', approved_by=?, approved_at=? WHERE id=?")
    .run(me, new Date().toISOString(), sess.id)
  const pending = rows.filter(r => r.status === '?').length
  addAudit(me, 'Session ' + sess.id + ' approved (' + pending + ' pending)')
  res.json({ ok: true, pending })
})

// ── Summary / Reports ─────────────────────────────────
app.get('/api/summary', auth, (req, res) => {
  const subjectId = req.query.subject_id ? Number(req.query.subject_id) : null
  let subs = db.prepare('SELECT * FROM subjects').all()
  if (req.user.role === 'faculty') {
    const me = userName(req.user.id)
    subs = subs.filter(x => x.faculty === me)
  }
  if (subjectId) subs = subs.filter(x => x.id === subjectId)
  const ids = subs.map(x => x.id)
  const classes = subs.map(x => x.class)
  const sessions = db.prepare('SELECT id,subject_id,period,date,status,approved_by FROM sessions ORDER BY date DESC, period').all()
    .filter(x => ids.includes(x.subject_id))
    .map(x => {
      const sb = subs.find(y => y.id === x.subject_id)
      return { ...x, subject: sb ? sb.name : '', class: sb ? sb.class : '' }
    })
  const finalIds = sessions.filter(x => x.status === 'final').map(x => x.id)
  const recs = finalIds.length
    ? db.prepare('SELECT session_id,roll,status FROM records').all().filter(r => finalIds.includes(r.session_id))
    : []
  const students = db.prepare('SELECT roll,name,reg_no,photo,class FROM students ORDER BY roll').all()
    .filter(st => classes.length === 0 || classes.includes(st.class))
    .map(st => {
      const m = recs.filter(r => r.roll === st.roll)
      const present = m.filter(r => r.status === 'P').length
      const absent = m.filter(r => r.status === 'A').length
      const pending = m.filter(r => r.status === '?').length
      const conducted = present + absent
      return { ...st, conducted, present, absent, pending, pct: conducted ? Math.round(present / conducted * 100) : 0 }
    })
  res.json({ sessions, students })
})

// ── Audit ─────────────────────────────────────────────
app.get('/api/audit', auth, (req, res) => {
  res.json(db.prepare('SELECT * FROM audit ORDER BY id DESC LIMIT 100').all())
})

// ── AI Sync ───────────────────────────────────────────
app.post('/api/ai/sync-students', auth, (req, res) => {
  const students = db.prepare('SELECT roll,student_id,reg_no,name,photo FROM students WHERE active=1 AND photo IS NOT NULL').all()
  const cachePath = path.join(__dirname, '../ai/students_cache.json')
  try {
    fs.mkdirSync(path.join(__dirname, '../ai'), { recursive: true })
    fs.writeFileSync(cachePath, JSON.stringify(students))
    res.json({ ok: true, count: students.length })
  } catch (e) {
    res.status(500).json({ error: 'Cache write failed' })
  }
})

// ── Start ─────────────────────────────────────────────
db.exec(`CREATE TABLE IF NOT EXISTS live_events(
  id INTEGER PRIMARY KEY, session_id INTEGER,
  roll INTEGER, name TEXT, reg_no TEXT,
  event_type TEXT DEFAULT 'entry',
  confidence REAL, detected_at TEXT,
  is_unknown INTEGER DEFAULT 0
)`)

app.post('/api/sessions/:id/live-detect', auth, (req, res) => {
  const sess = canAccess(req, req.params.id)
  if (!sess) return res.status(403).json({ error: 'Access illa' })
  const { roll, name, reg_no, confidence, is_unknown, event_type } = req.body
  const now = new Date().toISOString()
  db.prepare('INSERT INTO live_events(session_id,roll,name,reg_no,event_type,confidence,detected_at,is_unknown) VALUES(?,?,?,?,?,?,?,?)')
    .run(sess.id, roll || null, name || 'Unknown', reg_no || '', event_type || 'entry', confidence || 0, now, is_unknown ? 1 : 0)
  if (roll && !is_unknown) {
    try {
      db.prepare('INSERT OR IGNORE INTO candidates(session_id,source,roll,result,confidence,ts) VALUES(?,?,?,?,?,?)')
        .run(sess.id, 'cctv', roll, 'Identified', Math.round(confidence), now)
    } catch {}
  }
    const present = db.prepare("SELECT COUNT(DISTINCT roll) c FROM live_events WHERE session_id=? AND is_unknown=0 AND event_type='entry'").get(sess.id).c
  const unknown = db.prepare('SELECT COUNT(*) c FROM live_events WHERE session_id=? AND is_unknown=1').get(sess.id).c
  res.json({ ok: true, present, unknown })
})

app.get('/api/sessions/:id/live-events', auth, (req, res) => {
  const sess = canAccess(req, req.params.id)
  if (!sess) return res.status(403).json({ error: 'Access illa' })
  const events = db.prepare('SELECT * FROM live_events WHERE session_id=? ORDER BY id DESC LIMIT 50').all(sess.id)
    const present = db.prepare("SELECT COUNT(DISTINCT roll) c FROM live_events WHERE session_id=? AND is_unknown=0 AND event_type='entry'").get(sess.id).c
  const unknown = db.prepare('SELECT COUNT(*) c FROM live_events WHERE session_id=? AND is_unknown=1').get(sess.id).c
  const exited = db.prepare("SELECT COUNT(DISTINCT roll) c FROM live_events WHERE session_id=? AND event_type='exit'").get(sess.id).c
  res.json({ events, present, unknown, exited })
})
app.listen(3000, () => console.log('Server running on http://localhost:3000'))