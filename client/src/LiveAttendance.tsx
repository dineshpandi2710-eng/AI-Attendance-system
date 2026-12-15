import { useState, useEffect, useRef } from 'react'

const API = 'http://localhost:3000/api'
const AI_URL = 'http://localhost:5050'
const THRESHOLD = 55

type Student = { roll: number; name: string; reg_no: string; photo: string | null }
type LiveEvent = { id: number; roll: number | null; name: string; reg_no: string; event_type: string; confidence: number; detected_at: string; is_unknown: number }
type StatusMap = Record<number, 'present' | 'exited' | 'pending'>

export default function LiveCCTV({ token }: { token: string }) {
  const [students, setStudents] = useState<Student[]>([])
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([])
  const [selectedCam, setSelectedCam] = useState('')
  const [cameraMode, setCameraMode] = useState<'entry' | 'exit'>('entry')
  const [streaming, setStreaming] = useState(false)
  const [realDetecting, setRealDetecting] = useState(false)
  const [sessionId, setSessionId] = useState<number | null>(null)
  const [sessionActive, setSessionActive] = useState(false)
  const [statusMap, setStatusMap] = useState<StatusMap>({})
  const [liveEvents, setLiveEvents] = useState<LiveEvent[]>([])
  const [presentCount, setPresentCount] = useState(0)
  const [unknownCount, setUnknownCount] = useState(0)
  const [exitedCount, setExitedCount] = useState(0)
  const [aiStatus, setAiStatus] = useState<'unknown' | 'online' | 'offline'>('unknown')
  const [aiLoaded, setAiLoaded] = useState(0)
  const [msg, setMsg] = useState('')
  const [subject, setSubject] = useState('Operating Systems')
  const [period, setPeriod] = useState(3)
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const frameInterval = useRef<ReturnType<typeof setInterval> | null>(null)
  const pollInterval = useRef<ReturnType<typeof setInterval> | null>(null)
  const detectedRolls = useRef<Set<number>>(new Set())
  const auth = { Authorization: 'Bearer ' + token }

  useEffect(() => {
    fetch(API + '/students', { headers: auth }).then(r => r.json()).then(d => { if (Array.isArray(d)) setStudents(d) })
    navigator.mediaDevices?.enumerateDevices().then(devices => {
      const cams = devices.filter(d => d.kind === 'videoinput')
      setCameras(cams)
      if (cams.length) setSelectedCam(cams[0].deviceId)
    })
  }, [])

  async function checkAI() {
    try {
      const r = await fetch(AI_URL + '/status')
      const d = await r.json()
      setAiStatus('online')
      setAiLoaded(d.loaded_students)
      setMsg('✔ AI Online – ' + d.loaded_students + ' students registered')
    } catch {
      setAiStatus('offline')
      setMsg('✖ AI server offline. Terminal: cd ai → py -3.12 face_server.py')
    }
  }

  async function syncStudents() {
    try {
      await fetch(API + '/ai/sync-students', { method: 'POST', headers: auth })
      const r = await fetch(AI_URL + '/reload', { method: 'POST' })
      const d = await r.json()
      setAiLoaded(d.loaded)
      setMsg('✔ ' + d.loaded + ' students AI-la sync aachu')
    } catch {
      setMsg('✖ Sync failed')
    }
  }

  async function startCamera() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: selectedCam ? { deviceId: { exact: selectedCam } } : { facingMode: 'environment' }
      })
      if (videoRef.current) { videoRef.current.srcObject = stream; videoRef.current.play() }
      streamRef.current = stream
      setStreaming(true)
      setMsg('✔ Camera connected – Mode: ' + cameraMode.toUpperCase())
    } catch {
      setMsg('✖ Camera denied. Browser camera settings check pannunga.')
    }
  }

  function stopCamera() {
    streamRef.current?.getTracks().forEach(t => t.stop())
    if (videoRef.current) videoRef.current.srcObject = null
    setStreaming(false)
    stopDetection()
  }

  async function startSession() {
    const subjects = await fetch(API + '/subjects', { headers: auth }).then(r => r.json())
    const sub = subjects.find((s: any) => s.name === subject)
    if (!sub) { setMsg('✖ Subject not found. Subjects page-la add pannunga.'); return }
    const today = new Date().toISOString().slice(0, 10)
    try {
      await fetch(API + '/sessions', {
        method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({ subject_id: sub.id, period, date: today })
      })
    } catch {}
    const sessions = await fetch(API + '/sessions', { headers: auth }).then(r => r.json())
    const sess = sessions.find((s: any) => s.subject === subject && s.date === today && s.period === period)
    if (sess) {
      setSessionId(sess.id)
      setSessionActive(true)
      detectedRolls.current = new Set()
      setStatusMap({})
      setLiveEvents([])
      setPresentCount(0); setUnknownCount(0); setExitedCount(0)
      setMsg('✔ Session started – ' + subject + ' Period ' + period)
      startPolling(sess.id)
    } else {
      setMsg('✖ Session create aagala')
    }
  }

  function startPolling(id: number) {
    pollInterval.current = setInterval(async () => {
      const d = await fetch(API + '/sessions/' + id + '/live-events', { headers: auth }).then(r => r.json())
      if (d.events) {
        setLiveEvents(d.events)
        setPresentCount(d.present)
        setUnknownCount(d.unknown)
        setExitedCount(d.exited)
        const sm: StatusMap = {}
        d.events.forEach((e: LiveEvent) => {
          if (e.roll && !e.is_unknown) sm[e.roll] = e.event_type === 'exit' ? 'exited' : 'present'
        })
        setStatusMap(sm)
      }
    }, 2000)
  }

  async function saveDetection(match: any) {
    if (!sessionId) return
    const isUnknown = !match.matched || !match.roll
    if (!isUnknown && detectedRolls.current.has(match.roll)) return
    if (!isUnknown && match.roll) detectedRolls.current.add(match.roll)
    await fetch(API + '/sessions/' + sessionId + '/live-detect', {
      method: 'POST',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        roll: match.roll || null,
        name: match.name,
        reg_no: match.reg_no || '',
        confidence: match.confidence,
        is_unknown: isUnknown ? 1 : 0,
        event_type: cameraMode
      })
    })
  }

  function startDetection() {
    if (!streaming) { setMsg('✖ Camera connect pannunga'); return }
    if (!sessionActive) { setMsg('✖ Session start pannunga'); return }
    if (aiStatus !== 'online') { setMsg('✖ AI server offline'); return }
    setRealDetecting(true)
    setMsg('● Real-time detection running – ' + cameraMode.toUpperCase() + ' mode')
    frameInterval.current = setInterval(async () => {
      if (!videoRef.current || !canvasRef.current) return
      const canvas = canvasRef.current
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      canvas.width = videoRef.current.videoWidth || 640
      canvas.height = videoRef.current.videoHeight || 480
      ctx.drawImage(videoRef.current, 0, 0)
      const frame = canvas.toDataURL('image/jpeg', 0.7)
      try {
        const r = await fetch(AI_URL + '/detect', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ frame, threshold: 0.5 })
        })
        const d = await r.json()
        if (d.matches) {
          for (const m of d.matches) {
            if (m.confidence >= THRESHOLD || !m.matched) {
              await saveDetection(m)
            }
          }
        }
      } catch {}
    }, 2500)
  }

  function stopDetection() {
    if (frameInterval.current) clearInterval(frameInterval.current)
    if (pollInterval.current) clearInterval(pollInterval.current)
    setRealDetecting(false)
    setMsg('■ Detection stopped')
  }

  function stopSession() {
    stopDetection()
    setSessionActive(false)
    setSessionId(null)
    setMsg('■ Session stopped')
  }

  const bgColor = (roll: number) => {
    const s = statusMap[roll]
    if (s === 'present') return '#dcfce7'
    if (s === 'exited') return '#fef3c7'
    return '#f1f5f9'
  }

  const icon = (roll: number) => {
    const s = statusMap[roll]
    if (s === 'present') return '✔'
    if (s === 'exited') return '↩'
    return '–'
  }

  return (
    <div>
      {/* Header Stats */}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
        {[
          ['Total Registered', students.length, '#2563eb'],
          ['Present (Entry)', presentCount, '#16a34a'],
          ['Exited', exitedCount, '#d97706'],
          ['Unknown Persons', unknownCount, '#dc2626'],
          ['AI Loaded', aiLoaded, '#7c3aed'],
        ].map(([l, v, c]) => (
          <div key={l as string} className="card" style={{ flex: 1, minWidth: 100, textAlign: 'center', padding: 10 }}>
            <div style={{ fontSize: 26, fontWeight: 700, color: c as string }}>{v}</div>
            <div style={{ fontSize: 11, color: '#5b6b86' }}>{l}</div>
          </div>
        ))}
      </div>

      {/* Controls */}
      <div className="card">
        <h3>Live CCTV Detection
          <span style={{ background: '#fef3c7', color: '#92400e', padding: '2px 8px', borderRadius: 99, fontSize: 11, marginLeft: 8 }}>
            Phase I Ready
          </span>
        </h3>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 10 }}>
          <div style={{ flex: 1, minWidth: 160 }}>
            <label>Subject</label>
            <input value={subject} onChange={e => setSubject(e.target.value)} />
            <label>Period</label>
            <select value={period} onChange={e => setPeriod(+e.target.value)}>
              {[1,2,3,4,5,6].map(p => <option key={p}>{p}</option>)}
            </select>
          </div>
          <div style={{ flex: 1, minWidth: 160 }}>
            <label>Camera</label>
            <select value={selectedCam} onChange={e => setSelectedCam(e.target.value)}>
              {cameras.length ? cameras.map(c => (
                <option key={c.deviceId} value={c.deviceId}>{c.label || 'Camera'}</option>
              )) : <option>Camera not found</option>}
            </select>
            <label>Camera Mode</label>
            <select value={cameraMode} onChange={e => setCameraMode(e.target.value as 'entry' | 'exit')}>
              <option value="entry">🚪 Entry (IN Camera)</option>
              <option value="exit">🚶 Exit (OUT Camera)</option>
            </select>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button onClick={checkAI} style={{ background: aiStatus === 'online' ? '#16a34a' : '#5b6b86' }}>
            {aiStatus === 'online' ? '✔ AI Online (' + aiLoaded + ')' : '🔍 Check AI'}
          </button>
          <button onClick={syncStudents} disabled={aiStatus !== 'online'} style={{ background: '#7c3aed' }}>
            🔄 Sync Students
          </button>
          <button onClick={startCamera} disabled={streaming} style={{ background: '#16a34a' }}>
            📷 Connect Camera
          </button>
          <button onClick={stopCamera} disabled={!streaming} style={{ background: '#dc2626' }}>
            ⏹ Disconnect
          </button>
          <button onClick={startSession} disabled={sessionActive} style={{ background: '#2563eb' }}>
            ▶ Start Session
          </button>
          <button onClick={startDetection}
            disabled={!streaming || !sessionActive || realDetecting || aiStatus !== 'online'}
            style={{ background: realDetecting ? '#d97706' : '#2563eb' }}>
            {realDetecting ? '● Detecting...' : '📸 Start Detection'}
          </button>
          <button onClick={stopDetection} disabled={!realDetecting} style={{ background: '#dc2626' }}>
            ⏹ Stop Detection
          </button>
          <button onClick={stopSession} disabled={!sessionActive} style={{ background: '#5b6b86' }}>
            ■ Stop Session
          </button>
        </div>

        <p style={{ color: msg.startsWith('✖') ? '#dc2626' : '#16a34a', fontWeight: 600, marginTop: 8 }}>
          {msg}
        </p>
      </div>

      {/* Camera Feed */}
      <div className="card">
        <h3>Camera Feed
          <span style={{ background: cameraMode === 'entry' ? '#dcfce7' : '#fef3c7',
            color: cameraMode === 'entry' ? '#166534' : '#92400e',
            padding: '2px 8px', borderRadius: 99, fontSize: 11, marginLeft: 8 }}>
            {cameraMode === 'entry' ? '🚪 IN Camera' : '🚶 OUT Camera'}
          </span>
          {realDetecting && <span style={{ background: '#fee2e2', color: '#dc2626', padding: '2px 8px', borderRadius: 99, fontSize: 11, marginLeft: 8 }}>● LIVE</span>}
        </h3>
        <canvas ref={canvasRef} style={{ display: 'none' }} />
        <video ref={videoRef} muted playsInline
          style={{ width: '100%', maxHeight: 320, background: '#0f1b33', borderRadius: 10 }} />
      </div>

      {/* Student Grid */}
      <div className="card">
        <h3>Live Attendance Grid</h3>
        <div style={{ display: 'flex', gap: 4, marginBottom: 8, flexWrap: 'wrap' }}>
          <span style={{ background: '#dcfce7', padding: '3px 10px', borderRadius: 6, fontSize: 12 }}>✔ Present</span>
          <span style={{ background: '#fef3c7', padding: '3px 10px', borderRadius: 6, fontSize: 12 }}>↩ Exited</span>
          <span style={{ background: '#f1f5f9', padding: '3px 10px', borderRadius: 6, fontSize: 12 }}>– Not detected</span>
          <span style={{ background: '#fee2e2', padding: '3px 10px', borderRadius: 6, fontSize: 12 }}>⚠ {unknownCount} Unknown</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px,1fr))', gap: 6 }}>
          {students.map(s => (
            <div key={s.roll} style={{
              background: bgColor(s.roll),
              border: '1px solid #dbe3f0', borderRadius: 8, padding: '6px 8px', fontSize: 11
            }}>
              <div style={{ fontWeight: 700, fontSize: 16 }}>{icon(s.roll)}</div>
              <div style={{ fontWeight: 600, fontSize: 11 }}>{s.name.split(' ')[0]}</div>
              <div style={{ color: '#5b6b86', fontSize: 10 }}>{s.reg_no}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Live Event Log */}
      {liveEvents.length > 0 && (
        <div className="card">
          <h3>Live Detection Log
            <span style={{ background: '#dbeafe', color: '#1e40af', padding: '2px 8px', borderRadius: 99, fontSize: 11, marginLeft: 8 }}>
              Real-time timestamps
            </span>
          </h3>
          <div style={{ overflowX: 'auto' }}>
            <table>
              <thead>
                <tr>
                  <th>Time</th><th>Event</th><th>Name</th><th>Reg No</th>
                  <th>Confidence</th><th>Status</th>
                </tr>
              </thead>
              <tbody>
                {liveEvents.map(e => (
                  <tr key={e.id} style={{ background: e.is_unknown ? '#fff5f5' : 'transparent' }}>
                    <td style={{ fontSize: 11 }}>{new Date(e.detected_at).toLocaleTimeString()}</td>
                    <td>
                      <span style={{
                        background: e.event_type === 'entry' ? '#dcfce7' : '#fef3c7',
                        color: e.event_type === 'entry' ? '#166534' : '#92400e',
                        padding: '2px 6px', borderRadius: 99, fontSize: 11
                      }}>
                        {e.event_type === 'entry' ? '🚪 Entry' : '🚶 Exit'}
                      </span>
                    </td>
                    <td>{e.name}</td>
                    <td style={{ fontSize: 11 }}>{e.reg_no || '—'}</td>
                    <td style={{ color: e.confidence >= THRESHOLD ? '#16a34a' : '#dc2626', fontWeight: 700 }}>
                      {e.confidence ? e.confidence.toFixed(1) + '%' : '—'}
                    </td>
                    <td>
                      {e.is_unknown
                        ? <span style={{ background: '#fee2e2', color: '#dc2626', padding: '2px 6px', borderRadius: 99, fontSize: 11 }}>⚠ Unregistered</span>
                        : <span style={{ background: '#dcfce7', color: '#166534', padding: '2px 6px', borderRadius: 99, fontSize: 11 }}>✔ Registered</span>
                      }
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}