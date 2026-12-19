import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { ImagePlus, MapPin, PenLine, Undo2, X } from 'lucide-react'
import { Avatar, Modal, useApp } from './ui'
import { HostedSpace } from './HostedSpace'

type Stroke = { ink: string; points: [number, number][] }
const colors = ['#244437', '#d3542f', '#356baa', '#a13866', '#fffcf3']

export function Composer({ mode }: { mode: 'write' | 'photo' | 'draw' }) {
  const { home, room, run, close, busy, setError } = useApp()
  const [text, setText] = useState('')
  const [place, setPlace] = useState('')
  const [photo, setPhoto] = useState<HTMLImageElement>()
  const [drawing, setDrawing] = useState(mode === 'draw')
  const [ink, setInk] = useState(colors[0])
  const [strokes, setStrokes] = useState<Stroke[]>([])
  const active = useRef<Stroke | null>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const [loading, setLoading] = useState(false)

  async function load(image: File) {
    const url = URL.createObjectURL(image)
    setLoading(true)
    try {
      const img = new Image()
      img.src = url
      await img.decode()
      setStrokes([])
      setPhoto(img)
      setError('')
    } catch {
      setError('Choose a JPEG, PNG or WebP photo.')
    } finally {
      setLoading(false)
      URL.revokeObjectURL(url)
    }
  }

  function line(ctx: CanvasRenderingContext2D, { ink, points }: Stroke) {
    ctx.strokeStyle = ink
    ctx.lineWidth = ctx.canvas.width / 175
    ctx.lineJoin = ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(...points[0])
    for (const point of points) ctx.lineTo(...point)
    ctx.stroke()
  }

  useEffect(() => {
    const el = canvas.current
    if (!el) return
    const scale = photo ? Math.min(1, 1440 / Math.max(photo.width, photo.height)) : 1
    el.width = photo ? Math.max(1, photo.width * scale) : 1200
    el.height = photo ? Math.max(1, photo.height * scale) : 675
    const ctx = el.getContext('2d')!
    ctx.fillStyle = '#fff4d8'
    ctx.fillRect(0, 0, el.width, el.height)
    if (photo) ctx.drawImage(photo, 0, 0, el.width, el.height)
    if (drawing) strokes.forEach(stroke => line(ctx, stroke))
  }, [photo, drawing, strokes])

  function trace(e: PointerEvent<HTMLCanvasElement>) {
    if (!drawing || !e.isPrimary || !active.current) return
    const el = e.currentTarget
    const rect = el.getBoundingClientRect()
    active.current.points.push([(e.clientX - rect.left) * el.width / rect.width, (e.clientY - rect.top) * el.height / rect.height])
    line(el.getContext('2d')!, active.current)
  }

  function finish() {
    const stroke = active.current
    if (stroke) setStrokes(previous => [...previous, stroke])
    active.current = null
  }

  const ready = drawing ? strokes.length > 0 : !!(photo || text.trim())
  return <Modal title={drawing ? 'Leave Marginalia' : 'New post'} wide>
    <div className="row"><Avatar person={home.me} /><strong>{home.me.name}</strong><small>in {room!.name}</small></div>
    <HostedSpace />
    <form onSubmit={async e => {
      e.preventDefault()
      if (!ready) return
      const image = canvas.current?.toDataURL('image/jpeg', 0.83)
      if (await run('post', { text, drawing, place: drawing ? place : '', image })) close()
    }}>
      <textarea aria-label="Post text" autoFocus={!drawing} rows={drawing ? 2 : 4} maxLength={2000}
        placeholder={drawing || photo ? 'Add a caption…' : 'What’s on your mind?'} value={text}
        onChange={e => setText(e.target.value)} />
      <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" hidden
        onChange={e => {
          const item = e.target.files?.[0]
          if (item) void load(item)
          e.target.value = ''
        }} />
      {mode === 'photo' && !photo && !drawing &&
        <button type="button" className="drop" onClick={() => file.current?.click()}><ImagePlus />Choose a photo</button>}
      {(photo || drawing) && <div className="artboard">
        <canvas ref={canvas} aria-label="Drawing area" className={drawing ? 'drawing' : ''}
          onPointerDown={e => {
            if (!drawing || !e.isPrimary) return
            e.currentTarget.setPointerCapture(e.pointerId)
            active.current = { ink, points: [] }
            trace(e)
          }}
          onPointerMove={trace} onLostPointerCapture={finish} />
        {photo && <button type="button" className="icon corner" aria-label="Remove photo" onClick={() => {
          setPhoto(undefined)
          setStrokes([])
        }}><X /></button>}
      </div>}
      {drawing && <>
        <div className="row between">
          <div className="row inks">{colors.map((color, i) =>
            <button type="button" key={color} aria-label={['Green', 'Orange', 'Blue', 'Pink', 'White'][i] + ' ink'}
              aria-pressed={ink === color} onClick={() => setInk(color)} style={{ background: color }} />)}</div>
          <button className="icon" type="button" aria-label="Undo last stroke" disabled={!strokes.length}
            onClick={() => setStrokes(strokes.slice(0, -1))}><Undo2 /></button>
        </div>
        <div className="row"><MapPin size={18} />
          <input aria-label="Place hint" placeholder="Place hint, e.g. the window booth" maxLength={80} value={place} onChange={e => setPlace(e.target.value)} />
        </div>
        <small>Draw here or on a photo. Everyone in {room!.name} can see the drawing and hint.</small>
      </>}
      <div className="row">
        <button className="icon" type="button" aria-label="Add photo" title="Add photo" onClick={() => file.current?.click()}><ImagePlus /></button>
        <button className="icon" type="button" aria-label="Draw Marginalia" title="Draw Marginalia"
          aria-pressed={drawing} onClick={() => setDrawing(!drawing)}><PenLine /></button>
        <button className="primary push" disabled={!ready || busy || loading}>Post to lounge</button>
      </div>
    </form>
  </Modal>
}
