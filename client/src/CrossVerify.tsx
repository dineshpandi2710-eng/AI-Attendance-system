import { useState, useEffect, useRef } from 'react'

const API = 'http://localhost:3000/api'
const TH = 85
const STAGES = ['Uploading', 'Validating video', 'Sampling frames', 'Matching identities']
const FILTERS = ['All', 'Present', 'CCTV Only', 'Staff Video Only', 'Uncertain', 'Not Observed']

type Ev = { result: string; confidence: number; ts: string } | null
type Row = {
  roll: number
  name: string
  cctv: Ev
  staff: Ev
  decision: { decision: string; reason: string } | null
}

const sup = (e: Ev) => !!e && e.result === 'Identified' && e.confidence >= TH
const unc = (e: Ev) => !!e && e.result !== 'Not detected' && !sup(e)

function cat(r: Row) {
  if (sup(r.cctv) && sup(r.staff)) return 'Present'
  if (sup(r.cctv)) return 'CCTV Only'
  if (sup(r.staff)) return 'Staff Video Only'
  if (unc(r.cctv) || unc(r.staff)) return 'Uncertain'
  return 'Not Observed'
}

const show = (e: Ev) =>
  e ? e.result + (e.confidence ? ' ' + e.confidence + '%' : '') : '—'

const catColor: Record<string, string> = {
  Present: '#16a34a',
  'CCTV Only': '#2563eb',
  'Staff Video Only': '#7c3aed',
  Uncertain: '#d97706',
  'Not Observed': '#dc2626',
}

export default function CrossVerify({
  token,
  sessionId,
}: {
  token: string
  sessionId: number
}) {
  const [rows, setRows] = useState<Row[]>([])
  const [ready, setReady] = useState(false)
  const [filter, setFilter] = useState('All')
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState('')
  const [recording, setRecording] = useState(false)
  const [busy, setBusy] = useState(false)
  const [stage, setStage] = useState('')
  const [progress, setProgress] = useState(0)
  const [msg, setMsg] = useState('')
  const [pending, setPending] = useState<{ roll: number; decision: string } | null>(null)
  const [reason, setReason] = useState('')
  const [confirming, setConfirming] = useState(false)

  const mr = useRef<MediaRecorder | null>(null)
  const chunks = useRef<Blob[]>([])
  const stream = useRef<MediaStream | null>(null)
  const cam = useRef<HTMLVideoElement>(null)
  const auth = { Authorization: 'Bearer ' + token }

  function load() {
    fetch(`${API}/sessions/${sessionId}/compare`, { headers: auth })
      .then(r => r.json())
      .then(d => {
        if (d.rows) {
          setRows(d.rows)
          setReady(d.hasCctv && d.hasStaff)
        }
      })
  }

  useEffect(() => { load() }, [])

  function pick(f: File | undefined) {
    if (!f) return
    if (!f.type.startsWith('video/') || f.size > 500 * 1024 * 1024) {
      setMsg('✖ 500 MB-kulla video file mattum allowed')
      return
    }
    setMsg('')
    setFile(f)
    setPreview(URL.createObjectURL(f))
  }

  async function startRec() {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setMsg('✖ Indha browser-la recording support illa. Upload use pannunga.')
      return
    }
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      })
    } catch {
      setMsg('✖ Camera permission denied. Upload use pannunga.')
      return
    }
    if (cam.current) {
      cam.current.srcObject = stream.current
      cam.current.play()
    }
    chunks.current = []
    const m = new MediaRecorder(stream.current)
    m.ondataavailable = e => chunks.current.push(e.data)
    m.onerror = () => setMsg('✖ Recording error')
    m.onstop = () => {
      const blob = new Blob(chunks.current, { type: 'video/webm' })
      setFile(new File([blob], 'staff-recording.webm', { type: 'video/webm' }))
      setPreview(URL.createObjectURL(blob))
      stream.current?.getTracks().forEach(t => t.stop())
      setRecording(false)
    }
    m.start()
    mr.current = m
    setRecording(true)
    setMsg('')
  }

  function stopRec() {
    if (mr.current && mr.current.state === 'recording') mr.current.stop()
  }

  async function processStaff() {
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
      const r = await fetch(`${API}/sessions/${sessionId}/staff`, {
        method: 'POST',
        headers: auth,
        body: fd,
      })
      const d = await r.json()
      setMsg(r.ok ? '✔ Staff video results ready (DEMO DATA)' : '✖ ' + d.error)
      if (r.ok) load()
    } catch {
      setMsg('✖ Server connect aagala')
    }
    setBusy(false)
  }

  async function saveDecision() {
    if (!pending) return
    if (reason.trim().length < 3) {
      setMsg('✖ Reason type pannunga (minimum 3 characters)')
      return
    }
    const r = await fetch(`${API}/sessions/${sessionId}/decision`, {
      method: 'POST',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ roll: pending.roll, decision: pending.decision, reason }),
    })
    const d = await r.json()
    if (!r.ok) {
      setMsg('✖ ' + d.error)
    } else {
      setMsg('✔ Decision saved')
      setPending(null)
      setReason('')
      load()
    }
  }

  const count = (c: string) => rows.filter(r => cat(r) === c).length
  const fin = (r: Row) => (cat(r) === 'Present' ? 'P' : r.decision?.decision || '?')
  const fp = rows.filter(r => fin(r) === 'P').length
  const fa = rows.filter(r => fin(r) === 'A').length
  const fq = rows.length - fp - fa
  const anySup = rows.filter(r => sup(r.cctv) || sup(r.staff)).length
  const agree = Math.round((count('Present') / Math.max(anySup, 1)) * 100)

  async function approve() {
    const r = await fetch(`${API}/sessions/${sessionId}/approve`, {
      method: 'POST',
      headers: auth,
    })
    const d = await r.json()
    setMsg(r.ok ? `✔ Final attendance approved! (${d.pending} pending)` : '✖ ' + d.error)
    setConfirming(false)
    if (r.ok) load()
  }

  const filtered = rows.filter(r => filter === 'All' || cat(r) === filter)

  return (
    <div>
      {/* Staff Video */}
      <div className="card">
        <h3>Staff Video Verification</h3>
        <p style={{ color: '#5b6b86', fontSize: 13 }}>
          Phone-la upload option use pannalaam. Laptop localhost-la camera work aagum.
        </p>
        <video ref={cam} muted playsInline
          style={{ width: '100%', maxHeight: 220, background: '#000',
            borderRadius: 10, display: recording ? 'block' : 'none' }} />
        {preview && !recording && (
          <video src={preview} controls
            style={{ width: '100%', maxHeight: 220, borderRadius: 10 }} />
        )}
        <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
          <button disabled={recording || busy} onClick={startRec}>● Start</button>
          <button disabled={!recording} onClick={stopRec}
            style={{ background: recording ? '#dc2626' : undefined }}>■ Stop</button>
        </div>
        <label style={{ fontSize: 12, color: '#5b6b86', marginTop: 10, display: 'block' }}>
          Illa video upload pannunga
        </label>
        <input type="file" accept="video/*" onChange={e => pick(e.target.files?.[0])} />
        <button disabled={busy || recording} onClick={processStaff} style={{ marginTop: 8 }}>
          Upload &amp; Process
        </button>
        {busy && (
          <div style={{ marginTop: 10 }}>
            <p><b>{stage}</b> ({progress}%)</p>
            <div style={{ height: 10, background: '#dbe3f0', borderRadius: 9 }}>
              <div style={{ height: 10, width: progress + '%',
                background: '#2563eb', borderRadius: 9, transition: 'width 0.3s' }} />
            </div>
          </div>
        )}
        <p style={{ color: msg.startsWith('✔') ? '#16a34a' : '#dc2626' }}>{msg}</p>
      </div>

      {/* Cross-Verification */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <h3 style={{ margin: 0 }}>
            Cross-Verification{' '}
            <span style={{ background: '#fef3c7', color: '#92400e',
              padding: '2px 8px', borderRadius: 99, fontSize: 11 }}>DEMO DATA</span>
          </h3>
          <button onClick={load} style={{ background: '#5b6b86' }}>↻ Refresh</button>
        </div>

        {!ready ? (
          <p style={{ color: '#5b6b86', marginTop: 12 }}>
            CCTV-um Staff Video-um rendum process pannunga, aprm Refresh pannunga.
          </p>
        ) : (
          <>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '12px 0 6px' }}>
              {FILTERS.map(f => (
                <button key={f} onClick={() => setFilter(f)}
                  style={{ background: filter === f ? catColor[f] || '#2563eb' : '#dbe3f0',
                    color: filter === f ? '#fff' : '#0f1b33', fontSize: 12, padding: '4px 10px' }}>
                  {f} ({f === 'All' ? rows.length : count(f)})
                </button>
              ))}
            </div>

            <p style={{ fontSize: 12, color: '#5b6b86' }}>
              Oru source-la therila na absent nu artham illa. Manual decision-ku reason venum.
            </p>

            {pending && (
              <div style={{ background: '#eff6ff', border: '2px solid #2563eb',
                borderRadius: 10, padding: 12, margin: '8px 0' }}>
                <b>Roll {pending.roll}: {pending.decision === 'P' ? '✔ Present' : '✖ Absent'}</b>
                <input placeholder="Reason type pannunga (kandippa venum)"
                  value={reason} onChange={e => setReason(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && saveDecision()} autoFocus />
                <div style={{ display: 'flex', gap: 8 }}>
                  <button onClick={saveDecision}>Save decision</button>
                  <button onClick={() => { setPending(null); setReason('') }}
                    style={{ background: '#5b6b86' }}>Cancel</button>
                </div>
              </div>
            )}

            <div style={{ overflowX: 'auto' }}>
              <table>
                <thead>
                  <tr>
                    <th>Roll</th><th>Name</th><th>CCTV</th>
                    <th>Staff video</th><th>Match</th><th>Evidence</th><th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(r => {
                    const c = cat(r)
                    return (
                      <tr key={r.roll}>
                        <td>{r.roll}</td>
                        <td>{r.name}</td>
                        <td>{show(r.cctv)}</td>
                        <td>{show(r.staff)}</td>
                        <td><span style={{ color: catColor[c], fontWeight: 700, fontSize: 12 }}>{c}</span></td>
                        <td style={{ fontSize: 11, color: '#5b6b86' }}>
                          C {r.cctv?.ts || '-'} / S {r.staff?.ts || '-'}
                        </td>
                        <td>
                          {c === 'Present' ? (
                            <span style={{ color: '#16a34a', fontWeight: 600 }}>Auto: Present</span>
                          ) : r.decision ? (
                            <span style={{ color: r.decision.decision === 'P' ? '#16a34a' : '#dc2626', fontWeight: 600 }}>
                              {r.decision.decision === 'P' ? '✔ Present' : '✖ Absent'} (manual)
                            </span>
                          ) : (
                            <span style={{ display: 'flex', gap: 4 }}>
                              <button onClick={() => { setPending({ roll: r.roll, decision: 'P' }); setMsg('') }}
                                style={{ background: '#16a34a', fontSize: 12, padding: '3px 8px' }}>Present</button>
                              <button onClick={() => { setPending({ roll: r.roll, decision: 'A' }); setMsg('') }}
                                style={{ background: '#dc2626', fontSize: 12, padding: '3px 8px' }}>Absent</button>
                              <span style={{ color: '#d97706', fontSize: 11 }}>Pending</span>
                            </span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Final Attendance */}
      {ready && (
        <div className="card">
          <h3>Final Attendance</h3>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginBottom: 12 }}>
            {([['Enrolled', rows.length, '#0f1b33'],
              ['Present', fp, '#16a34a'],
              ['Absent', fa, '#dc2626'],
              ['Pending', fq, '#d97706'],
              ['Attendance %', rows.length ? Math.round(fp / rows.length * 100) + '%' : '0%', '#2563eb'],
              ['Agreement', agree + '%', '#7c3aed']] as [string, string|number, string][]).map(([l, v, c]) => (
              <div key={l} style={{ background: '#f4f7fb', borderRadius: 10,
                padding: '10px 16px', minWidth: 90, textAlign: 'center' }}>
                <div style={{ fontSize: 22, fontWeight: 700, color: c }}>{v}</div>
                <div style={{ fontSize: 11, color: '#5b6b86' }}>{l}</div>
              </div>
            ))}
          </div>
          {fq > 0 && (
            <p style={{ color: '#d97706', fontSize: 13 }}>
              ⚠ {fq} student records innum pending-la irukku.
            </p>
          )}
          {!confirming ? (
            <button onClick={() => setConfirming(true)}>Approve final attendance</button>
          ) : (
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <span style={{ fontWeight: 600 }}>
                {fq > 0 ? `${fq} record pending. ` : ''}Sure-ah?
              </span>
              <button onClick={approve} style={{ background: '#16a34a' }}>✔ Yes, approve</button>
              <button onClick={() => setConfirming(false)} style={{ background: '#5b6b86' }}>Cancel</button>
            </div>
          )}
          <p style={{ marginTop: 8, color: msg.startsWith('✔') ? '#16a34a' : '#dc2626', fontWeight: msg ? 600 : 400 }}>
            {msg}
          </p>
        </div>
      )}
    </div>
  )
}