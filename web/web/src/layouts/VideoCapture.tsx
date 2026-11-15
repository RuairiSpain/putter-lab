import { useEffect, useRef, useState } from 'react'
import { tv } from '../settings/tuning'

type State = 'idle' | 'ready' | 'recording' | 'saved' | 'error'

/**
 * Records the ball and putter with the front camera. It reports the frame rate the camera really gives, because ball
 * speed needs a high rate. Analysing the clip is not built yet. The clip stays on the device.
 */
export function VideoCapture() {
  const [state, setState] = useState<State>('idle')
  const [fps, setFps] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [clip, setClip] = useState('')
  const stream = useRef<MediaStream | null>(null)
  const rec = useRef<MediaRecorder | null>(null)
  const chunks = useRef<Blob[]>([])
  const preview = useRef<HTMLVideoElement>(null)

  useEffect(() => () => { stream.current?.getTracks().forEach((t) => t.stop()) }, [])

  const open = async () => {
    setError('')
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', frameRate: { ideal: 240 }, width: { ideal: 1280 } }, audio: false })
      stream.current = s
      setFps(s.getVideoTracks()[0]?.getSettings().frameRate ?? null)
      if (preview.current) preview.current.srcObject = s
      setState('ready')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setState('error')
    }
  }
  const start = () => {
    if (!stream.current) return
    chunks.current = []
    const r = new MediaRecorder(stream.current)
    r.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data) }
    r.onstop = () => { setClip(URL.createObjectURL(new Blob(chunks.current, { type: r.mimeType || 'video/webm' }))); setState('saved') }
    r.start()
    rec.current = r
    setState('recording')
  }
  const stop = () => rec.current?.stop()

  const min = tv('videoMinFps')
  const low = fps != null && fps < min
  return (
    <section className="pl-set-row" aria-label="Video recorder">
      <div className="pl-set-head"><span className="pl-set-label">Video</span><span className="pl-set-badge">Front camera</span></div>
      <p className="pl-set-explain">Put the phone on a tripod beside the line, outside the stroke path, with the screen facing the ball and putter.</p>
      <video ref={preview} className="pl-video" autoPlay playsInline muted aria-label="Camera preview" />
      {fps != null && <p className="pl-set-meta">Camera is giving {Math.round(fps)} frames per second.{low ? ` Ball speed needs ${min} or more, so it will be coarse at this rate.` : ''}</p>}
      {error && <p className="pl-set-error" role="alert">{error}</p>}
      <div className="pl-set-control">
        {state === 'idle' || state === 'error' ? <button type="button" className="pl-set-reset" onClick={() => void open()}>Open camera</button> : null}
        {state === 'ready' || state === 'saved' ? <button type="button" className="pl-set-reset" onClick={start}>Start recording</button> : null}
        {state === 'recording' ? <button type="button" className="pl-set-reset" onClick={stop}>Stop</button> : null}
        {clip && state === 'saved' && <a href={clip} download="putt.webm">Download clip</a>}
      </div>
      <p className="pl-set-meta">Ball speed, smash factor and roll analysis of the clip are not built yet. This records and saves the clip.</p>
    </section>
  )
}
