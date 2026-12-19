import { useEffect, useRef, useState } from 'react'
import { drawRadar, palette } from './radar'
import type { CardAudience, FeedAudience } from './api'
import './audience.css'

type Choice = { kind: 'card'; value: CardAudience; change: (scope: CardAudience) => void } |
  { kind: 'feed'; value: FeedAudience; change: (scope: FeedAudience) => void; depth?: number }

const labels = ['Lounge Crew · 1 step', 'Echo 1 · 2 steps', 'Echo 2 · 3 steps', 'Echo 3 · 4 steps']
const examples = [1, 3, 5, 8, 11]

export function Audience(props: Choice) {
  const { value, kind } = props
  const canvas = useRef<HTMLCanvasElement>(null)
  const [depth, setDepth] = useState(kind === 'feed' && props.depth && props.depth > 1 ? props.depth : 2)
  const reach = value === 'members' ? 4 : value === 'private' ? 0 : value === 'echoes' ? depth : 1
  const met = value === 'met' || value === 'members'
  const description = {
    private: 'Only you. Nothing is listed for other members.',
    crew: 'Only your direct Lounge Crew connections.',
    met: 'Your Crew and confirmed Earshot meets. Hearing a nearby signal doesn’t count.',
    members: 'All confirmed Subkey members, even beyond these rings. Never the open web.',
    echoes: `Your Crew and everyone up to ${depth} connections away, through Echo ${depth - 1}.`,
  }
  useEffect(() => {
    const pen = canvas.current?.getContext('2d')
    if (pen) drawRadar(pen, examples, 1, ring => ring <= reach, met)
  }, [reach, met])
  return <div className="audience">
    <label>Who can see my {kind === 'card' ? 'Subkey card' : 'social feed'}?
      <select name={`${kind}Audience`} value={value} onChange={event => {
        const scope = event.target.value as FeedAudience
        if (scope !== 'echoes') props.change(scope)
        else if (props.kind === 'feed') props.change(scope)
      }}>
        <option value="private">Private · only me</option>
        <option value="crew">Lounge Crew only</option>
        <option value="met">Everyone I’ve met</option>
        {kind === 'feed' && <option value="echoes">By degree · Crew and Echoes</option>}
        <option value="members">Public · all Subkey members</option>
      </select>
    </label>
    {value === 'echoes' && <label>How far?
      <select name="feedDepth" value={depth} onChange={e => setDepth(Number(e.target.value))}>
        <option value="2">Echo 1 · friends of friends</option>
        <option value="3">Echo 2 · three connections away</option>
        <option value="4">Echo 3 · four connections away</option>
      </select>
    </label>}
    <figure>
      <div className="scope" aria-hidden="true"><canvas ref={canvas} width="800" height="800" /></div>
      <figcaption>
        <strong>You at the center</strong>
        {labels.map((text, i) => <span key={text} data-on={i < reach}>
          <i style={{ background: palette[i] }} />{text}</span>)}
        <span data-on={met}><i className="diamond" />Earshot meets</span>
      </figcaption>
    </figure>
    <p role="status">{description[value]}</p>
    <small>Example only. Rings show current Crew connections. Diamonds mark people you’ve met outside your Crew, at any distance.</small>
  </div>
}
