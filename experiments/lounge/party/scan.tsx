import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Signals } from '../src/Signals'

export function scan(element: HTMLElement, member: boolean, meet: () => void) {
  function VisitorScan() {
    const [error, setError] = useState('')
    return <>
      <Signals member={member} meet={meet} setError={setError} />
      {error && <p role="alert">{error}</p>}
    </>
  }
  const root = createRoot(element)
  root.render(<VisitorScan />)
  return () => root.unmount()
}
