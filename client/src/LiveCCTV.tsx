import { useState, useEffect, useRef } from 'react'

const API = 'http://localhost:3000/api'
const AI_URL = 'http://localhost:5050'

type Student = { roll: number; name: string; reg_no: string; photo: string | null }
type LiveEvent = { id: number; roll: number | null; name: string; reg_no: string; event_type: string; confidence: number; detected_at: string; is_unknown: number }
type StatusMap = Record<number, 'present' | 'pending' | 'exited'>
type SubjectItem = { id: number; name: string }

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
  const [pendingCount, setPendingCount] = useState(0)
  const [unknownCount, setUnknownCount] = useState(0)
  const [exitedCount, setExitedCount] = useState(0)
  const [aiStatus, setAiStatus] = useState<'unknown' | 'online' | 'offline'>('unknown')
  const [aiLoaded, setAiLoaded] = useState(0)
  const [msg, setMsg] = useState('')
  const [subjectList, setSubjectList] = useState<SubjectItem[]>([])
  const [subjectId, setSubjectId] = useState(0)
  const [subjectName, setSubjectName] = useState('')
  const [period, setPeriod] = useState(3)
  const [rtspMode, setRtspMode] = useState(false)
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const frameInterval = useRef<ReturnType<typeof setInterval> | null>(null)
  const pollInterval = useRef<ReturnType<typeof setInterval> | null>(null)
  const detectedRolls = useRef<Set<number>>(new Set())
  const auth = { Authorization: 'Bearer ' + token }

  useEffect(() => {
  const h = { Authorization: 'Bearer ' + token }
  fetch('http://localhost:3000/api/students', { headers: h })
    .then(r => r.json())
    .then(d => {
      console.log('Students:', d)
      if (Array.isArray(d)) setStudents(d)
    })
    .catch(e => console.error('Error:', e))
  fetch('http://localhost:3000/api/subjects', { headers: h })
    .then(r => r.json())
    .then(d => {
      if (Array.isArray(d)) {
        setSubjectList(d)
        if (d.length) { setSubjectId(d[0].id); setSubjectName(d[0].name) }
      }
    })
  navigator.mediaDevices?.enumerateDevices().then(devices => {
    const cams = devices.filter(d => d.kind === 'videoinput')
    setCameras(cams)
    if (cams.length) setSelectedCam(cams[0].deviceId)
  })
}, [token])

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
      setMsg('✔ ' + d.loaded + ' students sync aachu')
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
      setMsg('✔ Camera connected – ' + cameraMode.toUpperCase() + ' mode')
    } catch {
      setMsg('✖ Camera denied')
    }
  }
  async function connectRtsp() {
    setMsg('CCTV connect aagudhu...')
    try {
      const r = await fetch(AI_URL + '/camera/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({})
      })
      const d = await r.json()
      if (d.ok) {
        setRtspMode(true)
        setStreaming(true)
        setMsg('✔ CCTV connected (RTSP)')
      } else {
        setMsg('✖ ' + (d.error || 'CCTV connect aagala'))
      }
    } catch {
      setMsg('✖ AI server offline')
    }
  }

  async function disconnectRtsp() {
    try { await fetch(AI_URL + '/camera/disconnect', { method: 'POST' }) } catch {}
    setRtspMode(false)
    setStreaming(false)
    stopDetection()
  }
  function stopCamera() {
    streamRef.current?.getTracks().forEach(t => t.stop())
    if (videoRef.current) videoRef.current.srcObject = null
    setStreaming(false)
    stopDetection()
  }

  async function startSession() {
    if (!subjectId) { setMsg('✖ Subject select pannunga'); return }
    try {
      const today = new Date().toISOString().slice(0, 10)
      await fetch(API + '/sessions', {
        method: 'POST',
        headers: { ...auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({ subject_id: subjectId, period, date: today })
      }).catch(() => {})
      const sessions = await fetch(API + '/sessions', { headers: auth }).then(r => r.json())
      const sess = sessions.find((s: { subject: string; date: string; period: number; id: number }) =>
        s.subject === subjectName && s.date === today && s.period === period)
      if (sess) {
        setSessionId(sess.id)
        setSessionActive(true)
        detectedRolls.current = new Set()
        setStatusMap({})
        setLiveEvents([])
        setPresentCount(0); setPendingCount(0)
        setUnknownCount(0); setExitedCount(0)
        setMsg('✔ Session started – ' + subjectName + ' Period ' + period)
        startPolling(sess.id)
      } else {
        setMsg('✖ Session create aagala. Marubadi try pannunga.')
      }
    } catch {
      setMsg('✖ Session start failed')
    }
  }

  function startPolling(id: number) {
    pollInterval.current = setInterval(async () => {
      try {
        const d = await fetch(API + '/sessions/' + id + '/live-events', { headers: auth }).then(r => r.json())
                console.log('POLL:', d)
        if (d.events) {
          setLiveEvents(d.events)
          setPresentCount(d.present || 0)
          setUnknownCount(d.unknown || 0)
          setExitedCount(d.exited || 0)
          const sm: StatusMap = {}
          let pending = 0
          d.events.forEach((e: LiveEvent) => {
            if (e.roll && !e.is_unknown) {
              if (e.name && e.name.includes('Pending')) {
                sm[e.roll] = 'pending'
                pending++
              } else {
                sm[e.roll] = e.event_type === 'exit' ? 'exited' : 'present'
              }
            }
          })
          setPendingCount(pending)
          setStatusMap(sm)
        }
      } catch {}
    }, 2000)
  }

  async function saveDetection(match: { roll: number | null; name: string; reg_no: string; confidence: number; matched: boolean; status: string }) {
        console.log('MATCH:', match.name, match.confidence, match.status, 'session:', sessionId)
    if (!sessionId) return
    const status = match.status || 'absent'
    if (status === 'absent') return
    if (status === 'present' && match.roll) {
      if (detectedRolls.current.has(match.roll)) return
      detectedRolls.current.add(match.roll)
    }
    try {
            const res = await fetch(API + '/sessions/' + sessionId + '/live-detect', {
        method: 'POST',
        headers: { ...auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roll: match.roll || null,
          name: match.name,
          reg_no: match.reg_no || '',
          confidence: match.confidence,
          status,
          event_type: cameraMode
        })
      })
            console.log('SAVE status:', res.status)
    } catch {}
  }

  function startDetection() {
    if (!streaming) { setMsg('✖ Camera connect pannunga'); return }
    if (!sessionActive) { setMsg('✖ Session start pannunga'); return }
    if (aiStatus !== 'online') { setMsg('✖ AI server offline'); return }
    setRealDetecting(true)
    setMsg('● Real-time detection running – ' + cameraMode.toUpperCase())
    frameInterval.current = setInterval(async () => {
            if (rtspMode) {
        try {
          const r = await fetch(AI_URL + '/detect_rtsp', { method: 'POST' })
          const d = await r.json()
          if (d.matches) {
            for (const m of d.matches) await saveDetection(m)
          }
        } catch {}
        return
      }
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
          body: JSON.stringify({ frame })
        })
        const d = await r.json()
        if (d.matches) {
          for (const m of d.matches) {
            await saveDetection(m)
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
    if (s === 'pending') return '#fef3c7'
    if (s === 'exited') return '#e0e7ff'
    return '#f1f5f9'
  }

  const icon = (roll: number) => {
    const s = statusMap[roll]
    if (s === 'present') return '✔'
    if (s === 'pending') return '⏳'
    if (s === 'exited') return '↩'
    return '–'
  }

  const absentCount = students.length - presentCount - pendingCount - unknownCount

  return (
    <div>
      {/* Stats */}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
        {([
          ['Total', students.length, '#2563eb'],
          ['✔ Present', presentCount, '#16a34a'],
          ['⏳ Pending', pendingCount, '#d97706'],
          ['✖ Absent', absentCount > 0 ? absentCount : 0, '#dc2626'],
          ['⚠ Unknown', unknownCount, '#7c3aed'],
          ['↩ Exited', exitedCount, '#5b6b86'],
        ] as [string, number, string][]).map(([l, v, c]) => (
          <div key={l} className="card"
            style={{ flex: 1, minWidth: 90, textAlign: 'center', padding: 10 }}>
            <div style={{ fontSize: 24, fontWeight: 700, color: c }}>{v}</div>
            <div style={{ fontSize: 10, color: '#5b6b86' }}>{l}</div>
          </div>
        ))}
      </div>

      {/* Controls */}
      <div className="card">
        <h3>Live CCTV Detection
          <span style={{ background: '#fef3c7', color: '#92400e',
            padding: '2px 8px', borderRadius: 99, fontSize: 11, marginLeft: 8 }}>
            Phase I Ready
          </span>
        </h3>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 10 }}>
          <div style={{ flex: 1, minWidth: 160 }}>
            <label>Subject</label>
            <select value={subjectId} onChange={e => {
              const id = +e.target.value
              setSubjectId(id)
              const s = subjectList.find(x => x.id === id)
              if (s) setSubjectName(s.name)
            }}>
              {subjectList.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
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
          <button onClick={checkAI}
            style={{ background: aiStatus === 'online' ? '#16a34a' : '#5b6b86' }}>
            {aiStatus === 'online' ? '✔ AI Online (' + aiLoaded + ')' : '🔍 Check AI'}
          </button>
          <button onClick={syncStudents} disabled={aiStatus !== 'online'}
            style={{ background: '#7c3aed' }}>🔄 Sync</button>
          <button onClick={startSession} disabled={sessionActive}
            style={{ background: '#2563eb' }}>▶ Start Session</button>
          <button onClick={startDetection}
            disabled={!streaming || !sessionActive || realDetecting || aiStatus !== 'online'}
            style={{ background: realDetecting ? '#d97706' : '#2563eb' }}>
            {realDetecting ? '● Detecting...' : '📸 Start Detection'}
          </button>
          <button onClick={stopDetection} disabled={!realDetecting}
            style={{ background: '#dc2626' }}>⏹ Stop</button>
          <button onClick={stopSession} disabled={!sessionActive}
            style={{ background: '#5b6b86' }}>■ Stop Session</button>
        </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
          <button onClick={connectRtsp} disabled={rtspMode}
            style={{ background: '#0891b2' }}>📡 Connect CCTV (RTSP)</button>
          <button onClick={disconnectRtsp} disabled={!rtspMode}
            style={{ background: '#dc2626' }}>⏹ Disconnect CCTV</button>
        </div>
        <p style={{ color: msg.startsWith('✖') ? '#dc2626' : '#16a34a',
          fontWeight: 600, marginTop: 8 }}>{msg}</p>
      </div>

      {/* Camera Feed */}
      <div className="card">
        <h3>Camera Feed
          <span style={{
            background: cameraMode === 'entry' ? '#dcfce7' : '#fef3c7',
            color: cameraMode === 'entry' ? '#166534' : '#92400e',
            padding: '2px 8px', borderRadius: 99, fontSize: 11, marginLeft: 8
          }}>
            {cameraMode === 'entry' ? '🚪 IN Camera' : '🚶 OUT Camera'}
          </span>
          {realDetecting && (
            <span style={{ background: '#fee2e2', color: '#dc2626',
              padding: '2px 8px', borderRadius: 99, fontSize: 11, marginLeft: 8 }}>
              ● LIVE
            </span>
          )}
        </h3>
        <canvas ref={canvasRef} style={{ display: 'none' }} />
                {rtspMode && (
          <img src={AI_URL + '/camera/stream'} alt="CCTV"
            style={{ width: '100%', maxHeight: 360, borderRadius: 10, background: '#0f1b33' }} />
        )}
        <video ref={videoRef} muted playsInline
                    style={{ display: rtspMode ? 'none' : 'block', width: '100%', maxHeight: 300, background: '#0f1b33', borderRadius: 10 }} />
      </div>

      {/* Grid */}
      <div className="card">
        <h3>Live Attendance Grid</h3>
        <div style={{ display: 'flex', gap: 4, marginBottom: 8, flexWrap: 'wrap' }}>
          <span style={{ background: '#dcfce7', padding: '3px 10px', borderRadius: 6, fontSize: 12 }}>✔ Present</span>
          <span style={{ background: '#fef3c7', padding: '3px 10px', borderRadius: 6, fontSize: 12 }}>⏳ Pending Staff Video</span>
          <span style={{ background: '#f1f5f9', padding: '3px 10px', borderRadius: 6, fontSize: 12 }}>– Absent</span>
          <span style={{ background: '#e0e7ff', padding: '3px 10px', borderRadius: 6, fontSize: 12 }}>↩ Exited</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(110px,1fr))', gap: 6 }}>
          {students.map(s => (
            <div key={s.roll} style={{
              background: bgColor(s.roll),
              border: '1px solid #dbe3f0',
              borderRadius: 8, padding: '6px 8px', fontSize: 11
            }}>
              <div style={{ fontWeight: 700, fontSize: 16 }}>{icon(s.roll)}</div>
              <div style={{ fontWeight: 600 }}>{s.name.split(' ')[0]}</div>
              <div style={{ color: '#5b6b86', fontSize: 10 }}>{s.reg_no}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Log */}
      {liveEvents.length > 0 && (
        <div className="card">
          <h3>Detection Log
            <span style={{ background: '#dbeafe', color: '#1e40af',
              padding: '2px 8px', borderRadius: 99, fontSize: 11, marginLeft: 8 }}>
              Real-time timestamps
            </span>
          </h3>
          <div style={{ overflowX: 'auto' }}>
            <table>
              <thead>
                <tr>
                  <th>Time</th><th>Event</th><th>Name</th>
                  <th>Reg No</th><th>Confidence</th><th>Status</th>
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
                    <td style={{
                      fontWeight: 700,
                      color: e.confidence >= 70 ? '#16a34a' : e.confidence >= 40 ? '#d97706' : '#dc2626'
                    }}>
                      {e.confidence ? e.confidence.toFixed(1) + '%' : '—'}
                    </td>
                    <td>
                      {e.is_unknown
                        ? <span style={{ background: '#fee2e2', color: '#dc2626', padding: '2px 6px', borderRadius: 99, fontSize: 11 }}>⚠ Unknown</span>
                        : e.name.includes('Pending')
                          ? <span style={{ background: '#fef3c7', color: '#92400e', padding: '2px 6px', borderRadius: 99, fontSize: 11 }}>⏳ Pending</span>
                          : <span style={{ background: '#dcfce7', color: '#166534', padding: '2px 6px', borderRadius: 99, fontSize: 11 }}>✔ Present</span>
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