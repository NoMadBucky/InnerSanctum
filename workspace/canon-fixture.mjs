// Synthetic CR2 for range, stream and signed-in browser tests.
export const ifd1 = 8278, small = 14336, large = 27136

// Two gray blocks with a private comment and optionally a JPEG orientation.
export function jpeg(orientation) {
  const exif = Buffer.from('ffe1002245786966000049492a0008000000010012010300010000000000000000000000', 'hex')
  if (orientation) exif.writeUInt16LE(orientation, 28)
  return Buffer.concat([
    Buffer.of(255, 216), orientation ? exif : Buffer.alloc(0),
    Buffer.of(255, 254, 0, 9), Buffer.from('Private'),
    Buffer.of(255, 219, 0, 67, 0), Buffer.alloc(64, 1),
    Buffer.of(255, 192, 0, 11, 8, 0, 8, 0, 16, 1, 1, 17, 0),
    Buffer.of(255, 196, 0, 38, 0, 1), Buffer.alloc(16), Buffer.of(16, 1), Buffer.alloc(16),
    Buffer.of(255, 218, 0, 8, 1, 1, 0, 0, 63, 0, 15, 255, 217),
  ])
}

export function canonFixture({ orientation = 1, image = jpeg(), extra = [], thumbnail = image } = {}) {
  // Deliberately return nonzero-offset views into a sparse 60 MiB fixture.
  const data = Buffer.alloc(32768 + 19).subarray(19)
  data.write('II*\0')
  data.writeUInt32LE(16, 4)
  data.write('CR\x02\0', 8)
  function directory(start, entries, next) {
    let at = data.writeUInt16LE(entries.length, start)
    for (const [tag, type, value] of entries) {
      at = data.writeUInt16LE(tag, at)
      at = data.writeUInt16LE(type, at)
      at = data.writeUInt32LE(1, at)
      at = data.writeUInt32LE(value, at)
    }
    data.writeUInt32LE(next, at)
    return at
  }
  const pointer = directory(16, [[0x103, 3, 6], [0x111, 4, large], [0x117, 4, image.length],
    [0x112, 3, orientation]], ifd1)
  directory(ifd1, [[0x201, 4, small], [0x202, 4, thumbnail.length], ...extra], ifd1)
  thumbnail.copy(data, small)
  image.copy(data, large)
  const reads = []
  const source = {
    size: 60 * 1024 * 1024, current: () => true,
    read(offset, length, job) {
      reads.push([offset, length, job.aborted])
      return data.subarray(offset, offset + length)
    },
  }
  return { data, pointer, source, reads }
}
