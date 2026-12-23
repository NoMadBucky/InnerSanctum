// Each day has one clock for plans. Travel days may use a different city.
// Tickets always retain the local date and time at each airport.
export function planClock(trip, day) {
  return trip.dayZones?.[day] ?? { zone: trip.zone, label: trip.region || trip.destination }
}

function localMinute(instant, zone) {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
    hourCycle: 'h23', hour: '2-digit', minute: '2-digit',
  }).formatToParts(new Date(instant))
  const { year, month, day, hour, minute } = Object.fromEntries(parts.map(p => [p.type, p.value]))
  return `${year}-${month}-${day}T${hour}:${minute}`
}

// Follow the current leg's departure airport until landing, then the
// connecting airport through the layover and onward flight.
export function travelAirport(trip, instant) {
  for (const { legs } of trip.flights.journeys) {
    if (instant < Date.parse(legs[0].departs)) break
    const leg = legs.find(l => instant < Date.parse(l.arrives))
    if (leg) return leg.from
  }
}

export function tripDay({ trip, now }) {
  const journeys = trip.flights.journeys
  const first = journeys[0].legs[0], last = journeys.at(-1).legs.at(-1)
  const instant = now * 1000
  const airport = instant < Date.parse(first.departs) ? first.from :
    instant >= Date.parse(last.arrives) ? last.to : travelAirport(trip, instant)
  return localMinute(instant, airport ? trip.airports[airport].zone : trip.zone).slice(0, 10)
}

// Convert local wall time to an instant without using the device's time zone.
// Correct once more if the offset changed that day. Skip nonexistent minutes.
function planInstant(plan, zone) {
  const local = `${plan.day}T${plan.time}`
  const target = Date.parse(`${local}Z`)
  let ms = target
  for (let i = 0; i < 3; i++) {
    const actual = localMinute(ms, zone)
    if (actual === local) return ms
    ms += target - Date.parse(`${actual}Z`)
  }
  return NaN
}

export function dayEntries({ trip, plans }, day, all) {
  const entries = plans.filter(p => p.day === day).map(plan => ({
    plan, key: `plan-${plan.id}`, at: `${day}T${plan.time || '24:00'}`,
  }))
  trip.flights.journeys.forEach((journey, index) => {
    const first = journey.legs[0].departs, last = journey.legs.at(-1).arrives
    const start = first.slice(0, 10)
    if (day === start || (!all && start < day && day <= last.slice(0, 10))) {
      entries.push({ journey, key: `journey-${index}`, at: localMinute(first, planClock(trip, day).zone), start })
    }
  })
  return entries.sort((a, b) => a.at.localeCompare(b.at))
}

// The schedule gives each landing and departure its own row on the
// airport's calendar day. Order by instant, even across clock changes.
export function scheduleEntries({ trip, plans }, day) {
  const { zone } = planClock(trip, day)
  const entries = plans.filter(p => p.day === day).map(plan => ({
    plan, at: plan.time ? planInstant(plan, zone) : Infinity,
  }))
  for (const { legs } of trip.flights.journeys) {
    const start = legs[0].departs.slice(0, 10)
    for (const leg of legs) {
      for (const arrival of [false, true]) {
        const instant = arrival ? leg.arrives : leg.departs
        if (instant.startsWith(day)) entries.push({ leg, arrival, start, at: Date.parse(instant) })
      }
    }
  }
  return entries.sort((a, b) => a.at - b.at)
}

// Short, land-based stops from the bundled guide. Windows are conservative
// planning hours, in island time. The listings carry the actual hours and caveats.
const stops = {
  northpath: [30, 8, 17], hanalei: [20, 9, 16, '23456'], wake: [30, 8, 12],
  positive: [25, 8, 13], bakery: [25, 8, 17], loop: [30, 8, 17], javaNorth: [25, 8, 16],
  nativepath: [40, 8, 17], java: [30, 8, 16], museum: [60, 9, 14, '123456'], lihue: [25, 8, 15],
  spout: [20, 8, 17], little: [30, 8, 12], coffee: [45, 10, 15],
  littleWest: [25, 8, 16], book: [30, 10, 16, '23456'], waimea: [45, 11, 17],
}
const plain = s => s.normalize('NFD').replace(/[\u0300-\u036fʻ’']/g, '').toLowerCase()
const trivia = {
  Hanalei: ['Which winter visitor has a unique pattern under its tail?', 'The humpback whale. Researchers use fluke markings to recognize individuals.'],
  Hāʻena: ['What does pali mean in Nā Pali?', 'Cliff. From Kēʻē, the coast turns southwest into a long run of sea cliffs.'],
  'ʻAnini': ['What is a honu eating when it grazes on limu?', 'Algae. Green turtles often feed on reef algae. Give them at least 10 feet of space.'],
  Kīlauea: ['How many eggs does a mōlī pair tend at a time?', 'One. The parents take turns incubating it while the other forages at sea.'],
  Anahola: ['Why does beach naupaka look like half a flower?', 'The petals form a fan on one side. The blossom is complete.'],
  Keālia: ['Are all of Kauaʻi’s roaming chickens descended from escaped barnyard birds?', 'They have both domestic and red junglefowl ancestry.'],
  Kalapakī: ['How does a triggerfish hold itself in a reef crevice?', 'A small second spine locks its large dorsal spine upright.'],
  Poʻipū: ['What powers Spouting Horn?', 'Incoming surf pushes water through an opening in a natural lava tube. Watch from the lookout.'],
  'Salt Pond': ['Which wetland bird wears bright pink “stilts”?', 'The aeʻo, or Hawaiian stilt. Its long legs help it feed in shallow water.'],
  Pākalā: ['What carved Waimea Canyon?', 'Flowing water cut into the volcanic rock. The gorge is more than 3,000 feet deep.'],
  Kekaha: ['Why do spinner dolphins rest near the coast during the day?', 'They spend the night hunting fish and squid. Give them at least 50 yards.'],
  Polihale: ['Can you follow the road around the northwest coast to Hāʻena?', 'No road connects those ends. Keep the rental out of Polihale and off unpaved roads.'],
}

export function islandIdeas(data, day, chosen) {
  const { trip, passPlanId } = data
  const nearby = trip.guide.nearby
  const rows = scheduleEntries(data, day)
  const plans = rows.filter(r => r.plan).map(r => r.plan)
  const text = plain(plans.map(p => `${p.place} ${p.title}`).join(' '))
  const shuttle = plans.some(p => p.id === passPlanId && passPlanId != null)
  const areas = Object.keys(nearby.areas).filter(a => trivia[a])
  const match = shuttle ? 'Hāʻena' : areas.find(a => text.includes(plain(a))) ||
    [['kapaʻa', 'Keālia'], ['wailua', 'Keālia'], ['līhuʻe', 'Kalapakī'], ['kōloa', 'Poʻipū'],
      ['waimea', 'Pākalā'], ['princeville', 'ʻAnini']].find(([word]) => text.includes(plain(word)))?.[1]
  const area = areas.includes(chosen) ? chosen : areas.includes(match) ? match : areas.includes('ʻAnini') ? 'ʻAnini' : areas[0]
  const result = { areas, area, trivia: trivia[area], ideas: [], source: chosen ? 'Selected coast' :
    match ? 'From the day’s plans' : 'Near home in Princeville' }
  const skip = note => ({ ...result, note })
  if (!area || planClock(trip, day).zone !== 'Pacific/Honolulu' || rows.some(r => r.leg)) {
    return skip('Travel day · Keep the time around flights and transfers open.')
  }
  if (shuttle) return skip('Shuttle day · Consider the Hāʻena boardwalk once inside the park. Keep the return shuttle and time to walk back in mind.')
  if (plans.some(p => !p.time)) return skip('Some plans have no time yet. Set their times before looking for a gap.')
  const weekday = String(new Date(day).getUTCDay())
  const starts = plans.map(p => +p.time.slice(0, 2) * 60 + +p.time.slice(3))
  const local = localMinute(data.now * 1000, trip.zone)
  if (day < local.slice(0, 10)) return skip('This day has passed. Pick another date for outing ideas.')
  const first = day === local.slice(0, 10) ? +local.slice(11, 13) * 60 + +local.slice(14) + 30 : 480
  // Plans have no end times. Leave at least 90 minutes after a start
  // and an hour before the next one. Never put a guess on the schedule.
  for (const id of nearby.areas[area].ids) {
    const place = nearby.places[id]
    if (!stops[id] || !place || text.includes(plain(place.name))) continue
    const [minutes, open, close, days] = stops[id]
    if (days && !days.includes(weekday) || day.endsWith('-01-01') && ['book', 'museum', 'hanalei'].includes(id)) continue
    for (let i = 0; i <= starts.length; i++) {
      const from = Math.max(first, open * 60, i ? starts[i - 1] + 90 : 0)
      const to = Math.min(close * 60, i < starts.length ? starts[i] - 60 : 1020)
      if (to - from < minutes) continue
      result.ideas.push({ place, minutes, from, to })
      break
    }
  }
  result.ideas.sort((a, b) => Number(b.place.kind === 'On land') - Number(a.place.kind === 'On land'))
  return result.ideas.length ? result : skip('No short stops fit the listed start times and usual hours. Try another coast or day.')
}

export function nextEvent({ trip, plans }, now) {
  const current = Math.floor(now / 60000) * 60000
  let next
  for (const plan of plans) {
    if (!plan.day || !plan.time || plan.kind === 'Pending') continue
    const at = planInstant(plan, planClock(trip, plan.day).zone)
    if (at >= current && (!next || at < next.at)) next = { at, day: plan.day, key: `plan-${plan.id}`, plan }
  }
  for (const [index, journey] of trip.flights.journeys.entries()) {
    for (const [legIndex, leg] of journey.legs.entries()) {
      if (Date.parse(leg.arrives) <= now) continue
      const airborne = Date.parse(leg.departs) < now
      const instant = airborne ? leg.arrives : leg.departs
      const at = Date.parse(instant)
      if (airborne || !next || at <= next.at) {
        const zone = trip.airports[airborne ? leg.to : leg.from].zone
        next = { at, day: instant.slice(0, 10), key: `journey-${index}`, leg, legIndex, airborne, instant, zone }
      }
      return next
    }
  }
  return next
}
