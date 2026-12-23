// https://raw.githubusercontent.com/immich-app/immich/v4.0.1/server/src/utils/mime-types.ts
export const immichVersion = '4.0.1'

// Group listed extensions by what to check during a trial import.
const immichGroups = [
  {
    title: 'Still images',
    extensions: 'AVIF BMP GIF INSP JFIF JP2 JPE JPEG JPG JXL MPO PNG SVG WEBP',
    note: 'Check dates, orientation and color on a few sample images.',
  },
  {
    title: 'Camera RAW',
    extensions: '3FR ARI ARW CAP CIN CR2 CR3 CRW DCR DNG ERF FFF IIQ K25 KDC MRW NEF NRW ORF ORI PEF RAF RAW RW2 RWL SR2 SRF SRW X3F',
    note: 'Test RAW + JPEG stacks. Compare DNG previews, including Apple ProRAW, with edited exports.',
  },
  {
    title: 'HEIC, HEIF and HIF',
    extensions: 'HEIC HEIF HIF',
    note: 'Check HDR photos with gain maps on your displays. Test Live Photo pairs.',
  },
  {
    title: 'PSD and TIFF masters',
    extensions: 'PSD TIF TIFF',
    note: 'Keep layered originals. Compare previews with flattened exports.',
  },
  {
    title: 'Videos',
    extensions: '3GP 3GPP AVI FLV INSV M2T M2TS M4V MKV MOV MP4 MPE MPEG MPG MTS MXF TS VOB WEBM WMV',
    note: 'A container can hold different codecs. Test picture and sound on each device.',
  },
  {
    title: 'XMP sidecars',
    kind: 'sidecar',
    extensions: 'XMP',
    note: 'Test ratings and keywords with the matching originals. Export edited copies to preserve the look.',
  },
  {
    title: 'Outside the Immich list',
    kind: 'outside',
    note: 'Review these files separately. Keep catalogs and edit files with their originals.',
  },
]

const immichByExtension = new Map()
for (const group of immichGroups) {
  for (const ext of group.extensions?.split(' ') ?? []) immichByExtension.set(ext, group)
}

function immichExtension(name) {
  if (typeof name !== 'string') return 'UNKNOWN'
  const dot = name.lastIndexOf('.')
  if (dot <= 0 || dot === name.length - 1) return 'NO EXTENSION'
  const ext = name.slice(dot + 1)
  return /^[a-z0-9][a-z0-9-]{0,11}$/i.test(ext) ? ext.toUpperCase() : 'UNKNOWN'
}

export function immichFormats(items) {
  const totals = new Map(immichGroups.map(group => [group, new Map()]))
  for (const item of items) {
    const ext = immichExtension(item?.name)
    const counts = totals.get(immichByExtension.get(ext) ?? immichGroups.at(-1))
    counts.set(ext, (counts.get(ext) ?? 0) + 1)
  }

  const report = []
  for (const [{ title, note, kind = 'media' }, counts] of totals) {
    if (!counts.size) continue
    const sorted = [...counts].sort(([a, x], [b, y]) => y - x || a.localeCompare(b, 'en'))
    const count = sorted.reduce((sum, [, n]) => sum + n, 0)
    const labels = sorted.slice(0, 5).map(([ext, n]) => `${ext} × ${n}`)
    if (sorted.length > 5) labels.push(`+${sorted.slice(5).reduce((sum, [, n]) => sum + n, 0)} MORE`)
    report.push({ title, count, formats: labels.join(' · '), note, kind })
  }
  return report
}
