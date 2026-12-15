import { useState, useEffect } from 'react'

const API = 'http://localhost:3000/api'
type Subject = { id: number; name: string; class: string }

export default function Reports({ token }: { token: string }) {
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [subjectId, setSubjectId] = useState(0)
  const [data, setData] = useState<{ sessions: any[]; students: any[] }>({ sessions: [], students: [] })
  const [q, setQ] = useState('')
  const auth = { Authorization: 'Bearer ' + token }

  useEffect(() => {
    fetch(API + '/subjects', { headers: auth })
      .then(r => r.json())
      .then(setSubjects)
  }, [])

  useEffect(() => {
    fetch(API + '/summary' + (subjectId ? `?subject_id=${subjectId}` : ''), { headers: auth })
      .then(r => r.json())
      .then(d => { if (d.students) setData(d) })
  }, [subjectId])

  const rows = data.students.filter(s =>
    (s.name + s.roll).toLowerCase().includes(q.toLowerCase())
  )

  function exportCsv() {
    const lines = [
      'Roll,Name,Class,Conducted,Present,Absent,Pending,Percent',
      ...rows.map(s =>
        [s.roll, s.name, s.class, s.conducted, s.present, s.absent, s.pending, s.pct].join(',')
      ),
    ]
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }))
    a.download = 'attendance-report.csv'
    a.click()
  }

  return (
    <div>
      <div className="card">
        <label>Subject filter</label>
        <select value={subjectId} onChange={e => setSubjectId(+e.target.value)}>
          <option value={0}>All subjects</option>
          {subjects.map(s => (
            <option key={s.id} value={s.id}>{s.name} ({s.class})</option>
          ))}
        </select>
        <small style={{ color: '#5b6b86' }}>
          Percentage = finalized (approved) sessions mattum. Pending separate.
        </small>
      </div>

      <div className="card">
        <h3>Session history</h3>
        {data.sessions.length === 0 ? (
          <p style={{ color: '#5b6b86' }}>Innum session approve aagala.</p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Class</th>
                  <th>Subject</th>
                  <th>Period</th>
                  <th>Status</th>
                  <th>Approved by</th>
                </tr>
              </thead>
              <tbody>
                {data.sessions.map(s => (
                  <tr key={s.id}>
                    <td>{s.date}</td>
                    <td>{s.class}</td>
                    <td>{s.subject}</td>
                    <td>{s.period}</td>
                    <td>
                      <span style={{
                        background: s.status === 'final' ? '#dcfce7' : '#fef3c7',
                        color: s.status === 'final' ? '#166534' : '#92400e',
                        padding: '2px 8px', borderRadius: 99, fontSize: 11, fontWeight: 700
                      }}>
                        {s.status === 'final' ? 'Final' : 'Pending Review'}
                      </span>
                    </td>
                    <td>{s.approved_by || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card">
        <h3>Student attendance</h3>
        <div style={{ display: 'flex', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
          <input
            placeholder="Search name or roll"
            value={q}
            onChange={e => setQ(e.target.value)}
            style={{ flex: 1, minWidth: 160 }}
          />
          <button onClick={exportCsv}>Export CSV</button>
          <button onClick={() => window.print()} style={{ background: '#5b6b86' }}>Print</button>
        </div>
        {rows.length === 0 ? (
          <p style={{ color: '#5b6b86' }}>
            Data illai. Oru session approve pannunga, aprm indha page-la varum.
          </p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table>
              <thead>
                <tr>
                  <th>Roll</th>
                  <th>Name</th>
                  <th>Class</th>
                  <th>Conducted</th>
                  <th>Present</th>
                  <th>Absent</th>
                  <th>Pending</th>
                  <th>%</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(s => (
                  <tr key={s.roll}>
                    <td>{s.roll}</td>
                    <td>{s.name}</td>
                    <td>{s.class}</td>
                    <td>{s.conducted}</td>
                    <td>{s.present}</td>
                    <td>{s.absent}</td>
                    <td>{s.pending}</td>
                    <td style={{
                      color: s.pct >= 75 ? '#16a34a' : s.pct >= 65 ? '#d97706' : '#dc2626',
                      fontWeight: 700
                    }}>
                      {s.conducted > 0 ? s.pct + '%' : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}