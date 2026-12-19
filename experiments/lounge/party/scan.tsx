import { createRoot } from 'react-dom/client'
import { Signals } from '../src/Signals'

export function scan(element: HTMLElement, member: boolean, meet: () => void) {
  const root = createRoot(element)
  root.render(<Signals member={member} meet={meet} />)
  return () => root.unmount()
}
