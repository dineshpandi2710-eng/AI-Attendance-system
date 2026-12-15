import { useState, useEffect } from 'react'
import './App.css'
import LiveCCTV from './LiveCCTV'
import Reports from './Reports'
import AdminPanel from './AdminPanel'
const API = 'http://localhost:3000/api'
type Student = { id: number; roll: number; student_id: string; name: string; class: string }
type User = { name: string; role: string }
const MENU = ['Dashboard','Departments','Classes & Sections','Students','Faculty','Subjects','Timetable','Live Attendance','CCTV Management','Mobile Verification','Verification Queue','Attendance Reports','Settings']

export default function App() {
  const [token, setToken] = useState('')
  const [user, setUser] = useState<User | null>(null)
  const [email, setEmail] = useState('faculty@demo')
  const [password, setPassword] = useState('faculty123')
  const [error, setError] = useState('')
  const [page, setPage] = useState('Dashboard')
  const [students, setStudents] = useState<Student[]>([])
  const [open, setOpen] = useState(true)
  useEffect(() => {
  if (!token) return
  fetch(API + '/students', { headers: { Authorization: 'Bearer ' + token } })
    .then(r => r.json())
    .then(d => { if (Array.isArray(d)) setStudents(d) })
}, [token])
  async function login() {
    setError('')
    try {
      const r = await fetch(API + '/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      const d = await r.json()
      if (!r.ok) { setError(d.error || 'Login failed'); return }
      setToken(d.token)
      setUser(d.user)
    } catch {
      setError('Server run aagala. Server terminal-la npm run dev check pannunga.')
    }
  }

  useEffect(() => {
    if (!token) return
    fetch(API + '/students', { headers: { Authorization: 'Bearer ' + token } })
      .then(r => r.json())
      .then(setStudents)
  }, [token])

  if (!user) {
    return (
      <div className="login card">
        <h2>🎓 VideoAttend</h2>
        <label>Email</label>
        <input value={email} onChange={e => setEmail(e.target.value)} />
        <label>Password</label>
        <input type="password" value={password} onChange={e => setPassword(e.target.value)} />
        <button onClick={login}>Login</button>
        <p className="err">{error}</p>
        <small>admin@demo / admin123<br />faculty@demo / faculty123<br />reviewer@demo / review123</small>
      </div>
    )
  }

  return (
    <div className="layout">
      <div className={'side ' + (open ? '' : 'closed')}>
        <h3>🎓 VideoAttend</h3>
        {MENU.map(m => (
          <a key={m} className={page === m ? 'on' : ''} onClick={() => setPage(m)}>{m}</a>
        ))}
      </div>
      <div className="main">
        <button onClick={() => setOpen(!open)}>☰</button>{' '}
        <b>{user.name}</b> ({user.role}){' '}
        <button onClick={() => { setUser(null); setToken('') }}>Logout</button>
        <h2>{page}</h2>
        {page === 'Dashboard' && (
  <div>
    <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
      {[
        ['Total Students', students.length, '#2563eb'],
        ['Department', 1, '#7c3aed'],
        ['Faculty', 6, '#16a34a'],
        ['Subjects', 6, '#d97706'],
      ].map(([l, v, c]) => (
        <div key={l as string} className="card" style={{ minWidth: 140, textAlign: 'center', flex: 1 }}>
          <div style={{ fontSize: 28, fontWeight: 700, color: c as string }}>{v}</div>
          <div style={{ fontSize: 12, color: '#5b6b86' }}>{l}</div>
        </div>
      ))}
    </div>
    <div className="card">
      <h3>SRM Madurai College for Engineering and Technology</h3>
      <p>Department: Computer Science and Engineering (CSE)</p>
      <p>Academic Year: 2024–2025 · Second Year CSE-A · 40 students enrolled</p>
      <p>Demo credentials: faculty@demo / faculty123 · admin@demo / admin123</p>
    </div>
    <div className="card">
      <h3>Quick links</h3>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {['Live Attendance', 'Attendance Reports', 'Subjects', 'Students'].map(p => (
          <button key={p} onClick={() => setPage(p)} style={{ background: '#2563eb' }}>{p}</button>
        ))}
      </div>
    </div>
  </div>
)}
        {page === 'Live Attendance' && <LiveCCTV token={token} />}
        {(page === 'Students' || page === 'Faculty' || page === 'Subjects') && user && user.role === 'admin' && (
  <AdminPanel token={token} section={page} />
)}
        {(page === 'Subjects' || page === 'Attendance Reports') && <Reports token={token} />}
        {page === 'Students' && user && user.role !== 'admin' && (
          <div className="card">
            <table>
              <thead><tr><th>Roll</th><th>ID</th><th>Name</th><th>Class</th></tr></thead>
              <tbody>
                {students.map(s => (
                  <tr key={s.id}><td>{s.roll}</td><td>{s.student_id}</td><td>{s.name}</td><td>{s.class}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!['Dashboard', 'Students', 'Live Attendance', 'Subjects', 'Attendance Reports'].includes(page) && (
          <div className="card">Indha page adutha stage-la varum.</div>
        )}
      </div>
    </div>
  )
}