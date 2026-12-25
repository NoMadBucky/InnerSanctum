// An invented field station. The example uses the same summaries and directed
// references as the reader, and never needs access to a bundle.
export function exampleGraph() {
  const groups = [
    ['Notebook', 'The night survey', 'On moonless nights, the crew followed a ribbon of blue light from the outer reef to the sheltered waters of the sound.',
      'First crossing|Tide tables|Field sketches|Deep water|The winter flotilla|Drift station|Slow currents|Return passage|Southbound|Blue hour|Island weather|The lantern run|Last light|Windward|Ashore at dawn|Low water|After the squall|Plankton diary|Below the ice|The quiet sea|Anchor watch|First thaw|Long exposure|Soundings|Night passage|The morning line|Cloud cover|Fog signals|Six fathoms|The littoral zone|Late arrivals|Red sails'],
    ['Place', 'Lantern Sound', 'A narrow channel between the basalt cliffs. The strongest currents run close to the north shore.',
      'Kelp Harbor|Pale Rock|Longwater|The Narrows|Bell Reef|Glass Point|Spindle Island|Tern Shoal|Tidepool Bay|Fog Island|Deepwater Bank|West Scar|Seal Beach|Aster Inlet|Whale Road|Outer Banks|Station North|Echo Reach|The Causeway|Puffin Head|Marble Strand|Oar Channel|Needle Spit|East Pier|South Shoal|Winter Cape|Pearl Sound|Driftwood Beach|Oyster Flats|Greywater'],
    ['Species', 'Comb jelly', 'A nearly transparent drifter. Eight rows of tiny beating hairs scatter the beam of a dive light into ripples of color.',
      'Moon jelly|Arctic tern|Silver herring|Sea angel|Ribbon kelp|Brittle star|Blue mussel|Glass sponge|Night smelt|Harbor seal|Green urchin|Sail jelly|Sea lemon|Leopard star|Wolf eel|Giant kelp|Hermit crab|Storm petrel|Basking shark|Blue whale|Ghost shrimp|Lionsmane|Painted anemone|Sunfish|Butterfly squid|Razorbill|Lanternfish|Red alga'],
    ['Recording', 'Whale song', 'A descending call captured just before sunrise. The second microphone picked up a faint answer almost a minute later.',
      'Reef chorus|The fog bell|Under the hull|Shingle wash|First birds|Breathing ice|Flood tide|Rigging in wind|Deep pulse|Rock pools|Early rain|Tern colony|Evening calls|Mooring line|Storm waves|Kelp bed|Seals at rest|Winter swells|Midwater clicks|Surf at dusk|Harbor bells|October wind|Ice break|Sandbar|Gull flight|Rain on deck'],
    ['Observation', 'Living light', 'A flash under the bow traced each stroke of the oars. The brightest patches drifted toward the channel at slack tide.',
      'Tidal bloom|Plankton trail|Fogbow|Feeding circle|Spring migration|Red tide|Spawning shoal|Whale spout|A line of foam|Green flash|Eelgrass beds|Changing winds|First frost|Westbound pod|Bioluminescence|Singing sand|High tide mark|Purple haze|Long swell|Stranded shells|Kelp canopy|Water clarity|Distant thunder|Ebb current'],
    ['Chart', 'The outer reef', 'Depth contours and marked hazards from the first three crossings, aligned with the high-water line.',
      'Coastal shelf|Depth profile|Drift paths|Sea floor|Estuary channels|South passage|Survey transects|Winter routes|Sound velocity|Southern approach|Anchorages|Temperature bands|Shallows|Sailing marks|Outer islets|Reef contours|Tidal range|Surface salinity|Night lights|Sandbanks|Tide races|Shoreline'],
  ]
  const nodes = [], links = []
  const clusters = groups.map(([type, title, description, others]) =>
    [title, ...others.split('|')].map((name, i) => {
      const node = {
        type, title: name, id: `${type === 'Species' ? type : type + 's'}/${name.toLowerCase().replaceAll(' ', '-')}`,
        description: i ? '' : description,
        tags: i ? ['field station'] : ['expedition', 'nocturnal'],
      }
      nodes.push(node)
      return node
    }))
  function connect(a, b, via = 'Markdown') {
    links.push({ source: a.id, target: b.id, via: [via] })
  }
  // Repeated crossings between two collections give each strand a distinct
  // endpoint. Within a collection the field notes form smaller branches.
  clusters.forEach(([lead, ...rest], g) => {
    if (g) connect(g < 4 ? clusters[0][0] : lead, g < 4 ? lead : clusters[0][0], g === 2 ? 'sources[].resource' : 'Markdown')
    rest.forEach((item, i) => {
      const parent = i % 3 ? rest[i - i % 3] : lead
      if (i % 2) connect(item, parent)
      else connect(parent, item)
      if (i % 4 === 1) connect(item, rest[(i + 7) % rest.length])
    })
  })
  for (const [a, b, count] of [[0, 1, 32], [0, 2, 19], [0, 3, 26], [0, 4, 33], [0, 5, 18],
    [1, 2, 29], [1, 5, 16], [2, 3, 19], [3, 4, 32], [4, 5, 26]]) {
    const from = clusters[a].slice(1), to = clusters[b].slice(1)
    for (let i = 0; i < count; i++) {
      const left = from[(i + b * 3) % from.length], right = to[(i * 7 + a) % to.length]
      if (i % 3) connect(left, right, 'sources[].resource')
      else connect(right, left)
    }
  }
  nodes.push({ type: 'Notebook', title: 'Unsent letter', id: 'Notebooks/unsent-letter', tags: [],
    description: 'A folded page tucked into the back of the last notebook. It has no links to other concepts.' })
  return { nodes, links, skipped: 0 }
}
