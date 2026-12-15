import { useState, useEffect } from 'react'
import CrossVerify from './CrossVerify'
const API = 'http://localhost:3000/api'
const STAGES = ['Video validation', 'Frame sampling', 'Person detection', 'Student identity verification',
  'Duplicate detection', 'Candidate generation', 'Confidence evaluation', 'Summary generation']
const THRESHOLD = 85
type Row = { roll: number; name: string; result: string; confidence: number; ts: string }

function statusOf(r: Row) {
  if (r.result === 'Identified' && r.confidence >= THRESHOLD) return 'Candidate Present'
  if (r.result === 'Not detected') return 'Needs Verification'
  return 'Manual Review'
}

export default function SessionDetail({ token, sessionId, onBack }: { token: string; sessionId: number; onBack: () => void }) {
  const [info, setInfo] = useState<any>(null)
  const [rows, setRows] = useState<Row[]>([])
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState('')
  const [stage, setStage] = useState('')
  const [progress, setProgress] = useState(0)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const auth = { Authorization: 'Bearer ' + token }

  function load() {
    fetch(`${API}/sessions/${sessionId}/candidates`, { headers: auth })
      .then(r => r.json())
      .then(d => { if (d.session) { setInfo(d.session); setRows(d.rows) } })
  }
  useEffect(load, [])

  function pick(f: File | undefined) {
    if (!f) return
    if (!f.type.startsWith('video/') || f.size > 500 * 1024 * 1024) {
      setMsg('✖ 500 MB-kulla video file mattum')
      return
    }
    setMsg('')
    setFile(f)
    setPreview(URL.createObjectURL(f))
  }

  async function process() {
    setBusy(true)
    setMsg('')
    for (let i = 0; i < STAGES.length; i++) {
      setStage(STAGES[i])
      setProgress(Math.round(((i + 1) / STAGES.length) * 100))
      await new Promise(r => setTimeout(r, 400))
    }
    const fd = new FormData()
    if (file) fd.append('video', file)
    try {
      const r = await fetch(`${API}/sessions/${sessionId}/cctv`, { method: 'POST', headers: auth, body: fd })
      const d = await r.json()
      setMsg(r.ok ? '✔ CCTV candidates generated (DEMO DATA)' : '✖ ' + d.error)
      if (r.ok) load()
    } catch {
      setMsg('✖ Server connect aagala')
    }
    setBusy(false)
  }

  const count = (s: string) => rows.filter(r => statusOf(r) === s).length

  return (
    <div>
      <button onClick={onBack}>← Back</button>
      <div className="card">
        <h3>CCTV Capture</h3>
        {info && <p><b>{info.subject}</b> · {info.class} · Period {info.period} · {info.date}</p>}
        <p>Camera: Online (demo) · Recording: Idle · RTSP stream: not connected</p>
        {preview && <video src={preview} controls style={{ width: '100%', maxHeight: 220 }} />}
        <label>Upload CCTV recording (optional)</label>
        <input type="file" accept="video/*" onChange={e => pick(e.target.files?.[0])} />
        <button disabled={busy} onClick={process}>Process CCTV Video</button>
        {busy && (
          <div>
            <p><b>{stage}</b> ({progress}%)</p>
            <div style={{ height: 10, background: '#dbe3f0', borderRadius: 9 }}>
              <div style={{ height: 10, width: progress + '%', background: '#2563eb', borderRadius: 9 }} />
            </div>
          </div>
        )}
        <p>{msg}</p>
      </div>

      {rows.length > 0 && (
        <div className="card">
          <h3>CCTV results <span style={{ color: '#d97706' }}>DEMO DATA</span></h3>
          <p>
            Candidate Present: <b>{count('Candidate Present')}</b> · Manual Review: <b>{count('Manual Review')}</b> · Needs Verification: <b>{count('Needs Verification')}</b>
          </p>
          <small>Missing detection ku absent nu artham illa. Verification venum.</small>
          <table>
            <thead><tr><th>Roll</th><th>Name</th><th>CCTV Result</th><th>Confidence</th><th>Status</th></tr></thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.roll}>
                  <td>{r.roll}</td><td>{r.name}</td><td>{r.result}</td>
                  <td>{r.confidence ? r.confidence + '%' : '—'}</td><td>{statusOf(r)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <CrossVerify token={token} sessionId={sessionId} />
    </div>
  )
}