// The two rows of the window strip use the same order. Winter is one
// choice in the room, illuminated by the sun at the start of this visit.
export const phases = ['Sunset', 'Moonlight', 'Sunrise', 'Daylight'] as const
export const views = [...phases, 'Winter'] as const
export type LakeView = typeof views[number]

export function lakeTime(now: Date) {
  const local = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Chicago', year: 'numeric', month: 'numeric', day: 'numeric',
  }).formatToParts(now)
  const date = (part: string) => Number(local.find(p => p.type === part)!.value)
  const day = date('month') * 100 + date('day')
  // SimLake’s regional medians, except for the reported 2026 freeze.
  const winter = day >= (date('year') === 2026 ? 1216 : 1205) || day < 421

  // Approximate solar elevation in the Northwoods. Work in UTC so a
  // visitor's time zone and daylight-saving changes can't move the sun.
  const rad = Math.PI / 180
  const latitude = 46 * rad
  const days = (now.getTime() - Date.UTC(now.getUTCFullYear(), 0, 0)) / 86400000
  const b = (days - 81) * 2 * Math.PI / 365.24
  const correction = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b)
  const solarMinutes = now.getUTCHours() * 60 + now.getUTCMinutes() - 89.5 * 4 + correction
  const angle = (solarMinutes / 4 - 180) * rad
  const tilt = 23.44 * rad * Math.sin(b)
  const elevation = Math.asin(Math.sin(latitude) * Math.sin(tilt)
    + Math.cos(latitude) * Math.cos(tilt) * Math.cos(angle)) / rad
  const phase = elevation < -6 ? 'Moonlight' : elevation > 7 ? 'Daylight'
    : Math.sin(angle) < 0 ? 'Sunrise' : 'Sunset'
  const view: LakeView = winter ? 'Winter' : phase
  return { view, winterPanel: phases.length + phases.indexOf(phase) }
}
