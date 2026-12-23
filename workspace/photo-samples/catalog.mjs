// Fictional capture records for the UI trial. Credits and places describe
// the public-domain previews in README.md. Dates, equipment,
// edit choices, source filenames and copy results are examples.
const glacier = 'Glacier National Park, Montana'
const teton = 'Grand Teton National Park, Wyoming'
const yellowstone = 'Yellowstone National Park, Wyoming'
const arches = 'Arches National Park, Utah'
const frank = 'NPS / Jacob W. Frank'
const adams = 'NPS / Adams'
const tobiason = 'NPS / Tobiason'
const formats = {
  RAW: ['Nikon Z 8', '35 mm · ƒ/8 · 1/250 s · ISO 100', 'Mac Studio', 'NEF', 'XMP'],
  'RAW + JPEG': ['Canon EOS R5', '400 mm · ƒ/5.6 · 1/1250 s · ISO 640', 'Camera card', 'CR3', 'JPG'],
  HEIC: ['iPhone 16 Pro', '24 mm · ƒ/1.78 · 1/500 s · ISO 80', 'Apple Photos', 'HEIC'],
  'Live Photo': ['iPhone 15 Pro', '24 mm · ƒ/1.78 · 1/320 s · ISO 64', 'Apple Photos', 'HEIC', 'MOV'],
  ProRAW: ['iPhone 16 Pro', '24 mm · ƒ/1.78 · 1/125 s · ISO 160', 'Apple Photos', 'DNG'],
  JPEG: ['Fujifilm X-T5', '50 mm · ƒ/4 · 1/400 s · ISO 200', 'Synology Drive', 'JPG'],
  DNG: ['Leica Q3', '28 mm · ƒ/5.6 · 1/250 s · ISO 100', 'Lightroom', 'DNG', 'XMP'],
  TIFF: ['Film scanner', '16 bit · 3200 dpi', 'External drive · Offline', 'TIF'],
  MOV: ['iPhone 15 Pro', '4K · HEVC · 30 fps', 'Mac Studio', 'MOV'],
}
const items = [
  ['sunbeams', 'Last light on the Tetons', teton, adams, '2026-09-28', 'RAW', { ratio: 2.03, favorite: true }],
  ['bluebird', 'Mountain bluebird', teton, tobiason, '2026-09-27', 'RAW + JPEG', { ratio: .94, edit: 'Amber' }],
  ['fall-colors', 'Autumn on the range', teton, tobiason, '2026-09-26', 'HEIC', { ratio: 1.87, nas: 'Not copied' }],
  ['bull-elk', 'Bull elk in the sage', teton, adams, '2026-09-25', 'RAW + JPEG', { favorite: true }],
  ['jackson-lake', 'Jackson Lake at dusk', teton, adams, '2026-09-24', 'DNG', { ratio: 3.48, edit: 'Cyanotype' }],
  ['gibbon-river', 'Along the Gibbon River', yellowstone, 'USGS / Scott Horvath', '2026-09-19', 'MOV', { video: '0:08', ratio: 16 / 9 }],
  ['lower-falls', 'Lower Falls', yellowstone, frank, '2026-09-18', 'Live Photo', { nas: 'Motion missing' }],
  ['yellowstone-river', 'Steam on the Yellowstone', yellowstone, frank, '2026-09-17', 'ProRAW', { edit: 'Amber' }],
  ['fiery-sky', 'Above the ridgeline', teton, adams, '2026-09-15', 'JPEG', { ratio: 2.28 }],
  ['swiftcurrent', 'Swiftcurrent Lake at sunrise', glacier, frank, '2026-07-24', 'DNG', { favorite: true }],
  ['alpine-flowers', 'Below Clements Mountain', glacier, frank, '2026-07-23', 'HEIC', { backup: 'Pending' }],
  ['two-medicine', 'Two Medicine Lake', glacier, frank, '2026-07-22', 'ProRAW', { ratio: .67 }],
  ['cracker-lake', 'First view of Cracker Lake', glacier, frank, '2026-07-19', 'RAW', { edit: 'Amber' }],
  ['milky-way', 'Milky Way over Glacier', glacier, frank, '2026-07-18', 'RAW', { ratio: .67, favorite: true }],
  ['wild-goose-island', 'Wild Goose Island', glacier, frank, '2026-07-16', 'Live Photo'],
  ['granite-canyon', 'Wildflowers in Granite Canyon', teton, adams, '2026-07-13', 'JPEG'],
  ['tanager', 'Western tanager', teton, adams, '2026-07-11', 'RAW + JPEG', { nas: 'JPEG missing' }],
  ['winter-sunset', 'Winter alpenglow', teton, 'NPS / Bill Bjornstad', '2025-01-21', 'HEIC', { edit: 'Cyanotype' }],
  ['bald-eagle', 'Bald eagle', teton, adams, '2025-01-19', 'RAW + JPEG'],
  ['winter-cascades', 'Sacred Dancing Cascades', glacier, frank, '2025-01-14', 'RAW', { ratio: 2.03, edit: 'Cyanotype' }],
  ['delicate-arch', 'Delicate Arch', arches, 'NPS / Neal Herbert', '2025-01-05', 'ProRAW', { favorite: true }],
  ['balanced-rock', 'Balanced Rock', arches, 'NPS / Chris Wonderly', '2025-01-04', 'JPEG'],
  ['eagle-mountain', 'Eagle Mountain', 'Joshua Tree National Park, California', 'NPS / Robb Hannawacker', null, 'TIFF',
    { ratio: 1.33, nas: 'Not checked' }],
].map(([id, title, place, credit, date, format, fields], index) => {
  const [camera, exposure, source, ...extensions] = formats[format]
  const files = extensions.map(ext => `IMG_${8100 + index}.${ext}`).join(' · ')
  return { id, title, place, credit, date, camera, exposure, format, source, files,
    nas: 'Verified', backup: fields?.nas ? 'Not checked' : 'Verified', ratio: 1.5, edit: 'Monochrome', ...fields }
})

const albums = [
  ['Mountain light', ['sunbeams', 'fall-colors', 'winter-sunset', 'milky-way', 'two-medicine', 'fiery-sky']],
  ['Wildlife', ['bull-elk', 'bluebird', 'tanager', 'bald-eagle']],
  ['By the water', ['swiftcurrent', 'jackson-lake', 'gibbon-river', 'lower-falls', 'winter-cascades', 'wild-goose-island', 'cracker-lake']],
  ['Desert trails', ['delicate-arch', 'balanced-rock', 'eagle-mountain']],
  ['In bloom', ['alpine-flowers', 'granite-canyon']],
  ['Yellowstone', ['yellowstone-river', 'lower-falls', 'gibbon-river']],
].map(([name, ids]) => ({ name, ids, cover: ids[0] }))
// Gather uses the actual WebPs and film as files, independent of the sample
// catalog's fictional metadata. One repeat demonstrates a renamed copy.
const examples = {
  mosaic: ['sunbeams', 'bluebird', 'two-medicine'],
  sources: [
    ['Grand Teton', ['sunbeams', 'bluebird', 'bull-elk', 'jackson-lake', 'winter-sunset']],
    ['Glacier', ['swiftcurrent', 'milky-way', 'two-medicine', 'alpine-flowers', 'wild-goose-island']],
    ['Travel picks', ['lower-falls', 'gibbon-river', 'delicate-arch', 'bluebird', 'yellowstone-river']],
  ],
}
export const photoSample = { items, albums, cover: 'sunbeams', examples }

// The browser can select a fixed preview ID, never a file path. Keep these
// out of the project gallery, Mac index and Chat source lists.
export const samplePreviews = new Map()
for (const { id, video } of items) {
  const path = `workspace/photo-samples/${id}`
  samplePreviews.set(`sample:${id}:thumb`, { type: 'image/webp', path: `${path}-thumb.webp` })
  if (video) {
    samplePreviews.set(`sample:${id}:poster`, { type: 'image/webp', path: `${path}.webp` })
    for (const ext of ['mp4', 'webm']) samplePreviews.set(`sample:${id}:${ext}`, { type: `video/${ext}`, path: `${path}.${ext}` })
  } else samplePreviews.set(`sample:${id}`, { type: 'image/webp', path: `${path}.webp` })
}
