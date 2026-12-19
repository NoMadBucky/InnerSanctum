import { useEffect, useRef, useState } from 'react'
import { Camera } from 'lucide-react'
import QRCode from 'qrcode'
import jsQR from 'jsqr'
import { useApp } from './ui'

export function Code({ value, label }: { value: string; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    void QRCode.toCanvas(canvas.current!, value, { width: 216, margin: 4 })
  }, [value])
  return <canvas ref={canvas} aria-label={label} />
}

export function ScanCode({ label, found }: { label: string; found: (code: string) => void }) {
  const { setError } = useApp()
  const [scanning, setScanning] = useState(false)
  const video = useRef<HTMLVideoElement>(null)
  const callback = useRef(found)
  callback.current = found
  useEffect(() => {
    if (!scanning) return
    const preview = video.current!
    let camera: MediaStream | undefined
    let stopped = false
    let timer: number | undefined
    const off = () => camera?.getTracks().forEach(t => t.stop())
    const stop = () => setScanning(false)
    const hide = () => { if (document.hidden) stop() }
    const timeout = window.setTimeout(stop, 30_000)
    document.addEventListener('visibilitychange', hide)
    async function start() {
      try {
        camera = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
        if (stopped) return off()
        preview.srcObject = camera
        await preview.play()
        if (stopped) return
        const canvas = document.createElement('canvas')
        canvas.width = 480
        canvas.height = Math.round(480 * preview.videoHeight / preview.videoWidth)
        const ctx = canvas.getContext('2d', { willReadFrequently: true })!
        timer = window.setInterval(() => {
          ctx.drawImage(preview, 0, 0, canvas.width, canvas.height)
          const qr = jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height)
          if (!qr) return
          clearInterval(timer)
          stop()
          callback.current(qr.data)
        }, 180)
      } catch {
        if (!stopped) { stop(); setError('Check camera permission and try again.') }
      }
    }
    void start()
    return () => {
      stopped = true
      off()
      preview.srcObject = null
      clearInterval(timer)
      clearTimeout(timeout)
      document.removeEventListener('visibilitychange', hide)
    }
  }, [scanning, setError])
  return scanning ? <>
    <video ref={video} muted playsInline />
    <button className="secondary" onClick={() => setScanning(false)}>Stop scanning</button>
  </> : <button className="secondary" onClick={() => { setError(''); setScanning(true) }}><Camera />{label}</button>
}
