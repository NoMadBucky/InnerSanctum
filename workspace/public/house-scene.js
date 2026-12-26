import {
  Box3, DirectionalLight, HemisphereLight, LoadingManager, Matrix4, Mesh, MeshBasicMaterial, MOUSE,
  OrthographicCamera, PCFShadowMap, Plane, Raycaster, Scene, Shape, ShapeGeometry,
  TextureLoader, TOUCH, Vector3, WebGLRenderer,
} from '/three/three.module.js'
import { GLTFLoader } from '/three/loaders/GLTFLoader.js'
import { OrbitControls } from '/three/controls/OrbitControls.js'

function release(group) {
  if (!group) return
  group.removeFromParent()
  const resources = new Set()
  group.traverse(object => {
    if (!object.isMesh) return
    resources.add(object.geometry)
    for (const material of [object.material].flat()) {
      resources.add(material)
      for (const value of Object.values(material)) if (value?.isTexture) resources.add(value)
    }
  })
  for (const resource of resources) {
    resource.dispose()
    if (resource.isTexture) resource.image?.close?.()
  }
}

async function parse(bytes) {
  const manager = new LoadingManager()
  const urls = new Set()
  // The self-contained study may only load its own embedded textures.
  manager.setURLModifier(url => {
    if (!url.startsWith('blob:')) throw new Error('External resource in house model')
    urls.add(url)
    return url
  })
  const loader = new GLTFLoader(manager)
  loader.register(parser => {
    // Use the existing image policy for the packed cloth, including offline.
    parser.textureLoader = new TextureLoader(manager)
    return { name: 'EmbeddedImages' }
  })
  try {
    return (await loader.parseAsync(bytes, '')).scene
  } finally {
    for (const url of urls) URL.revokeObjectURL(url)
  }
}

function contains(outline, { x, z }) {
  let inside = false
  let [a, b] = outline.at(-1)
  for (const [c, d] of outline) {
    if ((b > z) !== (d > z) && x < (c - a) * (z - b) / (d - b) + a) inside = !inside
    a = c
    b = d
  }
  return inside
}

export function createHouseScene(canvas, { context, guide, overlay, select, fallback }) {
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true })
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  const world = new Scene()
  const camera = new OrthographicCamera(-1, 1, 1, -1, .05, 160)
  camera.position.set(0, 15, 25)
  const controls = new OrbitControls(camera, canvas)
  controls.minZoom = .6
  controls.maxZoom = 8
  controls.rotateSpeed = .65
  controls.maxPolarAngle = Math.PI * .48
  controls.zoomToCursor = true
  const sky = new HemisphereLight(0xfffcf3, 0xe0d3c1, 1.87)
  const sun = new DirectionalLight(0xffefd9, 2.28)
  sun.position.set(11, 24, 16)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.normalBias = .013
  sun.shadow.bias = -.00015
  sun.shadow.radius = 2
  Object.assign(sun.shadow.camera, { left: -17, right: 17, bottom: -17, top: 17, near: 1, far: 64 })
  sun.shadow.camera.updateProjectionMatrix()
  const rim = new DirectionalLight(0xeaf6ff, 1.03)
  rim.position.set(-13, 9, -12)
  world.add(sky, sun, rim)
  const floor = new Plane(new Vector3(0, 1, 0), -guide.elevation)
  const position = new Vector3()
  const ray = new Raycaster()
  const stage = canvas.parentElement
  let model, highlight, mode, animation, disposed, down
  let spanX = 1, spanY = 1
  function draw() {
    if (!model || disposed || animation) return
    animation = requestAnimationFrame(() => {
      animation = undefined
      if (!model || disposed) return
      try {
        renderer.render(world, camera)
        if (mode === 'exterior') return
        overlay((x, z) => {
          position.set(x, guide.elevation + .23, z).project(camera)
          return [(position.x + 1) * stage.clientWidth / 2, (1 - position.y) * stage.clientHeight / 2]
        })
      } catch {
        fallback()
      }
    })
  }
  function resize() {
    const { clientWidth: width, clientHeight: height } = stage
    if (!width || !height || disposed) return
    const aspect = width / height
    const half = Math.max(spanX / aspect, spanY) / 2
    camera.top = half
    camera.bottom = -half
    camera.right = half * aspect
    camera.left = -camera.right
    camera.updateProjectionMatrix()
    renderer.setSize(width, height, false)
    draw()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(stage)
  controls.addEventListener('change', draw)
  function setPan(move) {
    controls.enableRotate = !move
    controls.mouseButtons.LEFT = move ? MOUSE.PAN : MOUSE.ROTATE
    controls.touches.ONE = move ? TOUCH.PAN : TOUCH.ROTATE
  }
  function setWalls(full) {
    model.getObjectByName('tall').visible = full
    model.getObjectByName('cut').visible = !full
    renderer.shadowMap.needsUpdate = true
    draw()
  }
  function frame(view, room, full) {
    mode = view
    const plan = view === 'plan'
    const outside = view === 'exterior'
    if (!outside) setWalls(full)
    // Keep the cutaway legible; use the longer shadows on the exterior.
    sun.position.set(11, outside ? 24 : 38, 16)
    renderer.shadowMap.needsUpdate = true
    release(highlight)
    highlight = undefined
    const bounds = new Box3()
    if (room) {
      const shape = new Shape()
      room.outline.forEach(([x, z], i) => {
        if (i) shape.lineTo(x, -z)
        else shape.moveTo(x, -z)
        bounds.expandByPoint(position.set(x, guide.elevation, z))
      })
      const material = new MeshBasicMaterial({ color: 0xffdf80, transparent: true, opacity: .38, depthWrite: false })
      highlight = new Mesh(new ShapeGeometry(shape), material)
      highlight.rotation.x = -Math.PI / 2
      highlight.position.y = guide.elevation + .012
      world.add(highlight)
      bounds.max.y += plan ? 0 : full ? 2.8 : 1.1
      bounds.expandByScalar(.8)
    } else {
      model.traverseVisible(node => { if (node.isMesh) bounds.expandByObject(node) })
    }
    bounds.getCenter(controls.target)
    camera.zoom = 1
    const direction = outside ? [.56, .5, 1] : plan ? [0, 1, .00001] : [.31, 1.38, .62]
    camera.position.set(...direction).setLength(48).add(controls.target)
    controls.update()
    camera.updateMatrixWorld()
    // Frame the projected extent, including the long side of the base on a
    // portrait screen. Do this only on a new view, never during an orbit.
    const projected = new Box3()
    if (room) projected.copy(bounds).applyMatrix4(camera.matrixWorldInverse)
    else {
      // A bounding box includes a large empty volume above the garden.
      // Fit the visible surface so the roof and porch share equal margins.
      const matrix = new Matrix4()
      model.traverseVisible(node => {
        if (!node.isMesh) return
        matrix.multiplyMatrices(camera.matrixWorldInverse, node.matrixWorld)
        const vertices = node.geometry.attributes.position
        for (let i = 0; i < vertices.count; i++) {
          projected.expandByPoint(position.fromBufferAttribute(vertices, i).applyMatrix4(matrix))
        }
      })
      const shift = projected.getCenter(position).setZ(0).applyQuaternion(camera.quaternion)
      camera.position.add(shift)
      controls.target.add(shift)
      controls.update()
    }
    const size = projected.getSize(position)
    spanX = size.x * 1.095
    spanY = size.y * 1.095
    resize()
  }
  function adjust(command) {
    if (!model) return
    if (command === 'in' || command === 'out') {
      camera.zoom = Math.max(controls.minZoom, Math.min(controls.maxZoom, camera.zoom * (command === 'in' ? 1.3 : 1 / 1.3)))
      camera.updateProjectionMatrix()
      controls.update()
      draw()
    } else if (!controls.enableRotate) {
      controls.pan(...{ left: [55, 0], right: [-55, 0], up: [0, 55], down: [0, -55] }[command])
    } else if (command === 'left' || command === 'right') {
      controls.rotateLeft(command === 'left' ? Math.PI / 8 : -Math.PI / 8)
    } else controls.rotateUp(command === 'up' ? Math.PI / 12 : -Math.PI / 12)
  }
  const events = new AbortController()
  const { signal } = events
  canvas.addEventListener('webglcontextlost', fallback, { signal })
  canvas.addEventListener('pointerdown', event => {
    down = event.isPrimary && event.button === 0 ? [event.clientX, event.clientY] : undefined
  }, { signal })
  canvas.addEventListener('pointercancel', () => { down = undefined }, { signal })
  canvas.addEventListener('click', event => {
    if (!down || !model || mode === 'exterior') return
    const [x, y] = down
    down = undefined
    if (Math.hypot(event.clientX - x, event.clientY - y) > 5) return
    const rect = canvas.getBoundingClientRect()
    ray.setFromCamera({ x: 2 * (x - rect.left) / rect.width - 1, y: 1 - 2 * (y - rect.top) / rect.height }, camera)
    const hit = ray.ray.intersectPlane(floor, position)
    const room = hit && guide.rooms.find(item => contains(item.outline, hit))
    if (room) select(room)
  }, { signal })
  function clear() {
    release(model)
    release(highlight)
    model = highlight = undefined
    renderer.renderLists.dispose()
    renderer.clear()
  }
  return {
    frame, adjust, clear, draw, setPan, setWalls,
    async load(bytes, job) {
      const group = await parse(bytes)
      if (disposed || job.aborted) return release(group)
      group.traverse(node => {
        if (node.isMesh) node.castShadow = node.receiveShadow = true
      })
      model = group
      world.add(group)
    },
    dispose() {
      disposed = true
      events.abort()
      observer.disconnect()
      cancelAnimationFrame(animation)
      controls.removeEventListener('change', draw)
      controls.dispose()
      clear()
      sun.shadow.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}
