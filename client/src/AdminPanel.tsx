import { useState, useEffect, useRef } from 'react'

const API = 'http://localhost:3000/api'
const PH = 'http://localhost:3000/photos'

type Student = {
  id: number; roll: number; student_id: string; reg_no: string
  name: string; class: string; dept: string; year: string
  photo: string | null; active: number
}
type Subject = { id: number; name: string; faculty: string; class: string }

export default function AdminPanel({ token, section }: { token: string; section: string }) {
  const auth = { Authorization: 'Bearer ' + token }
  const hdr = { ...auth, 'Content-Type': 'application/json' }
  const [students, setStudents] = useState<Student[]>([])
  const [sEdit, setSEdit] = useState<Student | null>(null)
  const [sForm, setSForm] = useState({ roll: '', student_id: '', reg_no: '', name: '', cls: 'CSE-A', dept: 'CSE', year: 'Second Year' })
  const [sMsg, setSMsg] = useState('')
  const [q, setQ] = useState('')
  const [photoFile, setPhotoFile] = useState<File | null>(null)
  const [photoPreview, setPhotoPreview] = useState('')
  const [importing, setImporting] = useState(false)
  const csvRef = useRef<HTMLInputElement>(null)
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [sbEdit, setSbEdit] = useState<Subject | null>(null)
  const [sbForm, setSbForm] = useState({ name: '', faculty: '', cls: 'CSE-A' })
  const [sbMsg, setSbMsg] = useState('')

  function loadStudents() {
    fetch(API + '/students', { headers: auth }).then(r => r.json()).then(setStudents)
  }
  function loadSubjects() {
    fetch(API + '/subjects', { headers: auth }).then(r => r.json()).then(setSubjects)
  }
  useEffect(() => { loadStudents(); loadSubjects() }, [])

  function reset() {
    setSEdit(null); setPhotoFile(null); setPhotoPreview('')
    setSForm({ roll: '', student_id: '', reg_no: '', name: '', cls: 'CSE-A', dept: 'CSE', year: 'Second Year' })
  }

  async function saveStudent() {
    setSMsg('')
    const url = sEdit ? API + '/students/' + sEdit.roll : API + '/students'
    const method = sEdit ? 'PUT' : 'POST'
    const body = sEdit
      ? { name: sForm.name, student_id: sForm.student_id, reg_no: sForm.reg_no, cls: sForm.cls, dept: sForm.dept, year: sForm.year }
      : { roll: Number(sForm.roll), student_id: sForm.student_id, reg_no: sForm.reg_no, name: sForm.name, cls: sForm.cls, dept: sForm.dept, year: sForm.year }
    const r = await fetch(url, { method, headers: hdr, body: JSON.stringify(body) })
    const d = await r.json()
    if (!r.ok) { setSMsg('✖ ' + d.error); return }
    if (photoFile && sEdit) {
      const fd = new FormData()
      fd.append('photo', photoFile)
      await fetch(API + '/students/' + sEdit.roll + '/photo', { method: 'POST', headers: auth, body: fd })
    }
    setSMsg('✔ Saved'); loadStudents(); reset()
  }

  async function deleteStudent(roll: number) {
    if (!confirm('Delete pannattuma?')) return
    await fetch(API + '/students/' + roll, { method: 'DELETE', headers: auth })
    loadStudents()
  }

  async function deactivate(roll: number) {
    await fetch(API + '/students/' + roll + '/deactivate', { method: 'PATCH', headers: auth })
    loadStudents()
  }

  async function importCSV(f: File | undefined) {
    if (!f) return
    setImporting(true); setSMsg('')
    const text = await f.text()
    const lines = text.split('\n').filter(l => l.trim())
    const header = lines[0].split(',').map(h => h.trim().toLowerCase())
    const rows = lines.slice(1).map(line => {
      const vals = line.split(',')
      const obj: Record<string, string> = {}
      header.forEach((h, i) => { obj[h] = vals[i]?.trim() || '' })
      return { roll: Number(obj['roll'] || 0), student_id: obj['student_id'] || '', reg_no: obj['reg_no'] || '', name: obj['name'] || '', dept: obj['dept'] || 'CSE', year: obj['year'] || 'Second Year', class: obj['class'] || 'CSE-A' }
    }).filter(r => r.roll && r.name)
    const r = await fetch(API + '/students/import', { method: 'POST', headers: hdr, body: JSON.stringify({ rows }) })
    const d = await r.json()
    setSMsg(r.ok ? '✔ ' + d.added + ' added' : '✖ ' + d.error)
    loadStudents(); setImporting(false)
  }

  async function saveSubject() {
    setSbMsg('')
    const url = sbEdit ? API + '/subjects/' + sbEdit.id : API + '/subjects'
    const r = await fetch(url, { method: sbEdit ? 'PUT' : 'POST', headers: hdr, body: JSON.stringify(sbForm) })
    const d = await r.json()
    setSbMsg(r.ok ? '✔ Saved' : '✖ ' + d.error)
    if (r.ok) { loadSubjects(); setSbEdit(null); setSbForm({ name: '', faculty: '', cls: 'CSE-A' }) }
  }

  async function deleteSubject(id: number) {
    if (!confirm('Delete?')) return
    await fetch(API + '/subjects/' + id, { method: 'DELETE', headers: auth })
    loadSubjects()
  }

  const filtered = students.filter(s => (s.name + s.roll + (s.reg_no || '')).toLowerCase().includes(q.toLowerCase()))

  if (section === 'Students') return (
    <div>
      <div className="card">
        <h3>{sEdit ? 'Edit: ' + sEdit.name : 'Add New Student'}</h3>
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
          <div style={{ flex: 2, minWidth: 200 }}>
            {!sEdit && <><label>Roll</label><input value={sForm.roll} onChange={e => setSForm({ ...sForm, roll: e.target.value })} /></>}
            <label>Student ID</label><input value={sForm.student_id} onChange={e => setSForm({ ...sForm, student_id: e.target.value })} />
            <label>Register No</label><input value={sForm.reg_no} onChange={e => setSForm({ ...sForm, reg_no: e.target.value })} />
            <label>Name</label><input value={sForm.name} onChange={e => setSForm({ ...sForm, name: e.target.value })} />
            <label>Dept</label><input value={sForm.dept} onChange={e => setSForm({ ...sForm, dept: e.target.value })} />
            <label>Year</label>
            <select value={sForm.year} onChange={e => setSForm({ ...sForm, year: e.target.value })}>
              {['First Year', 'Second Year', 'Third Year', 'Fourth Year'].map(y => <option key={y}>{y}</option>)}
            </select>
            <label>Section</label>
            <select value={sForm.cls} onChange={e => setSForm({ ...sForm, cls: e.target.value })}>
              {['CSE-A', 'CSE-B', 'CSE-C'].map(c => <option key={c}>{c}</option>)}
            </select>
          </div>
          {sEdit && (
            <div style={{ textAlign: 'center', minWidth: 140 }}>
              <p style={{ fontSize: 12, color: '#5b6b86' }}>Profile Photo</p>
              {photoPreview
                ? <img src={photoPreview} style={{ width: 120, height: 120, borderRadius: 10, objectFit: 'cover' }} />
                : sEdit.photo
                  ? <img src={PH + '/' + sEdit.photo} style={{ width: 120, height: 120, borderRadius: 10, objectFit: 'cover' }} />
                  : <div style={{ width: 120, height: 120, background: '#dbe3f0', borderRadius: 10, fontSize: 48, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>👤</div>
              }
              <br />
              <input type="file" accept="image/*" onChange={e => { const f = e.target.files?.[0]; if (f) { setPhotoFile(f); setPhotoPreview(URL.createObjectURL(f)) } }} />
            </div>
          )}
        </div>
        <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
          <button onClick={saveStudent}>{sEdit ? 'Update' : 'Add Student'}</button>
          {sEdit && <button onClick={reset} style={{ background: '#5b6b86' }}>Cancel</button>}
        </div>
        <p style={{ color: sMsg.startsWith('✔') ? '#16a34a' : '#dc2626' }}>{sMsg}</p>
      </div>

      <div className="card">
        <h3>CSV Import</h3>
        <input ref={csvRef} type="file" accept=".csv" style={{ display: 'none' }} onChange={e => importCSV(e.target.files?.[0])} />
        <button disabled={importing} onClick={() => csvRef.current?.click()}>{importing ? 'Importing...' : 'Import CSV'}</button>
        <small style={{ marginLeft: 8, color: '#5b6b86' }}>Columns: roll, student_id, reg_no, name, dept, year, class</small>
      </div>

      <div className="card">
        <h3>Students ({filtered.length}/{students.length})</h3>
        <input placeholder="Search name, roll, reg no" value={q} onChange={e => setQ(e.target.value)} />
        <div style={{ overflowX: 'auto' }}>
          <table>
            <thead><tr><th>Photo</th><th>Roll</th><th>Reg No</th><th>Name</th><th>Class</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {filtered.map(s => (
                <tr key={s.roll} style={{ opacity: s.active === 0 ? 0.5 : 1 }}>
                  <td>{s.photo ? <img src={PH + '/' + s.photo} style={{ width: 36, height: 36, borderRadius: 6, objectFit: 'cover' }} /> : <span style={{ fontSize: 24 }}>👤</span>}</td>
                  <td>{s.roll}</td>
                  <td style={{ fontSize: 12 }}>{s.reg_no || '—'}</td>
                  <td>{s.name}</td>
                  <td>{s.class}</td>
                  <td><span style={{ background: s.active !== 0 ? '#dcfce7' : '#fee2e2', color: s.active !== 0 ? '#166534' : '#991b1b', padding: '2px 8px', borderRadius: 99, fontSize: 11 }}>{s.active !== 0 ? 'Active' : 'Inactive'}</span></td>
                  <td>
                    <button onClick={() => { setSEdit(s); setSForm({ roll: String(s.roll), student_id: s.student_id || '', reg_no: s.reg_no || '', name: s.name, cls: s.class, dept: s.dept || 'CSE', year: s.year || 'Second Year' }); setSMsg(''); setPhotoFile(null); setPhotoPreview('') }} style={{ background: '#d97706', marginRight: 4, fontSize: 12 }}>Edit</button>
                    <button onClick={() => deactivate(s.roll)} style={{ background: '#5b6b86', marginRight: 4, fontSize: 12 }}>Deactivate</button>
                    <button onClick={() => deleteStudent(s.roll)} style={{ background: '#dc2626', fontSize: 12 }}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )

  if (section === 'Faculty' || section === 'Subjects') return (
    <div>
      <div className="card">
        <h3>{sbEdit ? 'Edit Subject' : 'Add Subject'}</h3>
        <label>Subject Name</label><input value={sbForm.name} onChange={e => setSbForm({ ...sbForm, name: e.target.value })} />
        <label>Faculty</label><input value={sbForm.faculty} onChange={e => setSbForm({ ...sbForm, faculty: e.target.value })} />
        <label>Class</label>
        <select value={sbForm.cls} onChange={e => setSbForm({ ...sbForm, cls: e.target.value })}>
          {['CSE-A', 'CSE-B', 'CSE-C'].map(c => <option key={c}>{c}</option>)}
        </select>
        <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
          <button onClick={saveSubject}>{sbEdit ? 'Update' : 'Add'}</button>
          {sbEdit && <button onClick={() => { setSbEdit(null); setSbForm({ name: '', faculty: '', cls: 'CSE-A' }) }} style={{ background: '#5b6b86' }}>Cancel</button>}
        </div>
        <p style={{ color: sbMsg.startsWith('✔') ? '#16a34a' : '#dc2626' }}>{sbMsg}</p>
      </div>
      <div className="card">
        <h3>Subjects ({subjects.length})</h3>
        <table>
          <thead><tr><th>Name</th><th>Faculty</th><th>Class</th><th>Actions</th></tr></thead>
          <tbody>
            {subjects.map(s => (
              <tr key={s.id}>
                <td>{s.name}</td><td>{s.faculty}</td><td>{s.class}</td>
                <td>
                  <button onClick={() => { setSbEdit(s); setSbForm({ name: s.name, faculty: s.faculty, cls: s.class }) }} style={{ background: '#d97706', marginRight: 4 }}>Edit</button>
                  <button onClick={() => deleteSubject(s.id)} style={{ background: '#dc2626' }}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )

  return <div className="card">Indha section adutha stage-la varum.</div>
}