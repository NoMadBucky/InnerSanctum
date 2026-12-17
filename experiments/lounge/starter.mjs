import { heart, note, pin, plan, reply, rsvp } from './spaces.mjs'

// One copy per new visitor. Sample people have neither sessions nor DIDs.
export function seed(store, me, day) {
  const ago = minutes => new Date(Date.now() - minutes * 60_000).toISOString()
  const maya = store.person('Maya Brooks', 'maya')
  const omar = store.person('Omar Patel', 'omar')
  const liv = store.person('Liv Ellis', 'liv')
  const kat = store.person('Kat Bennett', 'kat')
  const jules = store.person('Jules Park', 'jules')
  const friends = [maya, omar, liv, kat, jules]
  const room = store.room(me, { name: 'The Usual', icon: 'sofa' }, true)
  for (const friend of friends) store.addMember(room, friend)
  const write = (author, schema, value, options) => store.write(room, author, schema, value, options)

  const list = write(liv, note, {
    text: 'Our running list of places to try: Juniper for brunch, the rooftop at Nell’s, and that tiny bookshop by the river. What am I missing?',
    drawing: false, createdAt: ago(1600),
  })
  write(me, pin, {}, { target: list })
  write(kat, note, {
    text: 'I left a little something at our usual table.', place: 'Juniper Café · Window booth',
    drawing: true, createdAt: ago(130),
  }, { sampleImage: '/booth.svg' })
  const trip = write(maya, note, {
    text: 'Found the perfect spot for our next weekend away. Who’s in?',
    drawing: false, createdAt: ago(18),
  }, { sampleImage: '/lake.webp' })
  for (const person of [liv, kat, omar, jules]) write(person, heart, {}, { target: trip })
  write(omar, reply, { text: 'That little cabin! I’m in.', createdAt: ago(12) }, { target: trip })
  write(jules, reply, { text: 'I’ll bring the coffee.', createdAt: ago(7) }, { target: trip })

  for (const [days, hour, name, details] of [
    [2, 10, 'Coffee & catch-up', 'At the big table by the window at Juniper Café.'],
    [5, 19, 'Movie night', 'At Liv’s. Bring a favorite snack and a movie suggestion.'],
  ]) {
    const start = new Date(Date.now() + days * day)
    start.setHours(hour, 0, 0, 0)
    const target = write(liv, plan, { name, details, startsAt: start.toISOString(), createdAt: ago(800) })
    for (const person of [liv, omar, maya]) write(person, rsvp, {}, { target })
  }

  const books = store.room(me, { name: 'Book Club', icon: 'book' }, true)
  const club = store.room(me, { name: 'After Hours', icon: 'moon' }, true)
  for (const person of [liv, jules, omar]) store.addMember(books, person)
  for (const person of [kat, maya]) store.addMember(club, person)
  store.write(books, liv, note, {
    text: 'Sunday morning, same table? Bring a book you’d happily read twice.',
    drawing: false, createdAt: ago(60),
  }, { sampleImage: '/coffee.webp' })
  store.write(club, maya, note, {
    text: 'What song have you had on repeat this week?', drawing: false, createdAt: ago(300),
  })
  store.db.prepare('UPDATE members SET seen=? WHERE room=? AND person=?').run(ago(100), books, me)
}
