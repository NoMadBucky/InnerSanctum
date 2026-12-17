import { createContext, useContext, useEffect, useRef, type ReactNode } from 'react'
import { BookOpen, Coffee, Moon, Music2, Sofa, Sun, X } from 'lucide-react'
import type { Home, Person, Room, Run } from './api'

export const AppContext = createContext<{
  home: Home; room?: Room; run: Run; select: (id: string) => void
  close: () => void; busy: boolean; error: string; setError: (message: string) => void
} | null>(null)
export const useApp = () => useContext(AppContext)!

export function Wordmark() {
  return <div className="brand"><img src="/sofa.svg" alt="" /><span>lounge<span>.</span>fyi</span></div>
}

export const badges = { sofa: Sofa, coffee: Coffee, book: BookOpen, moon: Moon, sun: Sun, music: Music2 }

export function Badge({ icon }: { icon: string }) {
  const Icon = badges[icon as keyof typeof badges] ?? Sofa
  return <span className={'badge ' + icon}><Icon size={19} /></span>
}

export function Avatar({ person }: { person: Person }) {
  return person.avatar
    ? <img className="avatar" alt="" src={`/${person.avatar}.webp`} />
    : <span className="avatar initials" aria-hidden="true">{person.name.split(/\s+/).slice(0, 2).map(s => Array.from(s)[0]).join('')}</span>
}

export function when(date: string) {
  const min = Math.floor((Date.now() - Date.parse(date)) / 60_000)
  if (min < 1) return 'Just now'
  if (min < 60) return `${min} min ago`
  if (min < 1440) return `${Math.floor(min / 60)} hr ago`
  return new Date(date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export function Modal({ title, children, wide = false, onClose }: { title: string; children: ReactNode; wide?: boolean; onClose?: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const { close: dismiss, busy, error } = useApp()
  const close = onClose ?? dismiss
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog className={wide ? 'wide' : ''} ref={ref} aria-labelledby="modal-title"
    onCancel={e => { e.preventDefault(); close() }}
    onClick={e => { if (e.target === ref.current) close() }}>
    <div className="modal-body" aria-busy={busy}>
      <div className="row between">
        <h2 id="modal-title">{title}</h2>
        <button type="button" className="icon" onClick={close} aria-label="Close"><X /></button>
      </div>
      {children}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  </dialog>
}
