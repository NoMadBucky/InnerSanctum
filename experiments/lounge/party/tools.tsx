import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { useHome } from '../src/api'
import { AppContext, Modal } from '../src/ui'
import { Alias, Echoes, MyProfile, Welcome } from '../src/DenDialogs'
import { CabinCard } from '../src/SubkeyCard'
import { Connections, DeviceCheck } from '../src/Nearby'
import { SonicMail } from '../src/SonicMail'
import { phone } from '../src/phone'
import './tools.css'

type View = 'meet' | 'sound' | 'polo' | 'profile' | 'echoes' | 'devices' | 'barry-card'

// In-person actions run over the party page. Neither the initial response
// nor updates include a lounge, its messages, locations, media or calls.
function Tools({ initial, close }: { initial: View; close: () => void }) {
  const app = useHome(false, true)
  const { home, error, offline } = app
  const [view, setView] = useState(initial)
  const [recipient, setRecipient] = useState('')
  const [mobile, setMobile] = useState(phone.matches)
  useEffect(() => {
    const changed = () => setMobile(phone.matches)
    phone.addEventListener('change', changed)
    return () => phone.removeEventListener('change', changed)
  }, [])
  if (!home || offline) return <button className="tool-status" onClick={close} role="status">
    {error || (offline ? 'Reconnecting…' : 'Opening…')} · Close</button>
  const meet = () => setView('meet')
  const nearby = mobile && !!home.personal?.contacts
  function content() {
    if (view === 'barry-card') return <CabinCard meet={meet} />
    if (!home!.me.username) return <Modal title="What should we call you?"><Alias done={meet} /></Modal>
    if (home!.personal?.onboarding) return <Modal title="Welcome to Subkey."><Welcome done={meet} /></Modal>
    if (view === 'profile') return <MyProfile />
    if (view === 'echoes') return <Echoes />
    if (view === 'devices' && mobile) return <DeviceCheck />
    if (nearby && (view === 'sound' || view === 'polo')) {
      if (view === 'polo' && !home!.personal?.contacts?.length) return <Modal title="Marco Polo">
        <p>Meet someone and join each other’s Lounge Crew to play.</p>
      </Modal>
      return <SonicMail game={view === 'polo'} initialPeer={recipient} />
    }
    return <Connections mobile={mobile} calling={false} mail={id => {
      setRecipient(id)
      setView('sound')
    }} signIn={() => location.assign('/enter/?meet')} />
  }
  return <AppContext.Provider value={{ ...app, home, close }}>
    {content()}
  </AppContext.Provider>
}

export function tools(element: HTMLElement, initial: View, close: () => void) {
  const root = createRoot(element)
  root.render(<Tools initial={initial} close={close} />)
  return () => root.unmount()
}
