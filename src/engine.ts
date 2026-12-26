import runs from './techcup.rle?raw'
import { freshMotion } from './hardware'
import { drawTechnowars } from './technowars'
import { runIndex, drive, motorTest, type Phase } from './indexed'
import { routePosition, routeDistance, routeLength } from './techcup'
import { useEffect, useMemo, useState } from 'react'
import { HEIGHT, WIDTH, markers, type Track, type Point, type Step } from './model'

export type Surface = {
  canvas: HTMLCanvasElement
  pixels: Uint8ClampedArray
  gray: Uint8Array
  preview: HTMLImageElement | null
}
export type Sensor = { x: number; y: number; active: boolean }
const oval =
  'M190 558 H632 A90 90 0 0 0 722 468 V172 A90 90 0 0 0 632 82 H168 A90 90 0 0 0 78 172 V468 A90 90 0 0 0 168 558 Z'
const circuit = `M190 558 H263 Q307 558 307 514 V498 Q307 454 351 454 H466
 Q510 454 510 498 V514 Q510 558 554 558 H640 A82 82 0 0 0 722 476
 V412 Q722 366 676 366 H588 A52 52 0 0 1 588 262 H676 Q722 262 722 216
 V164 A82 82 0 0 0 640 82 H566 Q520 82 520 128 V155 A57 57 0 0 1 406 155
 V128 Q406 82 360 82 H158 A80 80 0 0 0 78 162 V198 Q78 240 120 240 H237
 C290 240 290 277 342 277 H391 A46.5 46.5 0 0 1 391 370 H125 Q78 370 78 417
 V478 A80 80 0 0 0 158 558 Z`

export function decodeImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(Error('Gambar tidak dapat dibaca.'))
    image.src = src
  })
}
export async function rasterize(source: string) {
  const img = await decodeImage(source)
  const ratio = Math.min(1, 1800 / Math.max(img.naturalWidth, img.naturalHeight))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(img.naturalWidth * ratio))
  canvas.height = Math.max(1, Math.round(img.naturalHeight * ratio))
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
  const png = canvas.toDataURL()
  return png.length < 10000000 ? png : canvas.toDataURL('image/webp', 0.95)
}
// Reference threshold mask for the unmodified PDF. Native image resampling
// differs by browser/GPU. Each big-endian run stores one color bit and 15 length bits.
const techCupMask = new Uint8Array(WIDTH * HEIGHT)
const binary = atob(runs)
for (let i = 0, offset = 0; i < binary.length; i += 2) {
  const run = (binary.charCodeAt(i) << 8) | binary.charCodeAt(i + 1)
  const end = offset + (run & 32767)
  techCupMask.fill(run >>> 15, offset, end)
  offset = end
}
export function surfaceFor(track: Track, image: HTMLImageElement | null): Surface {
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  const p = track.processing
  ctx.fillStyle = p.invert ? '#000' : '#fff'
  ctx.fillRect(0, 0, WIDTH, HEIGHT)
  ctx.save()
  ctx.translate(WIDTH / 2 + p.offsetX, HEIGHT / 2 + p.offsetY)
  ctx.rotate((p.rotation * Math.PI) / 180)
  ctx.scale(p.scale, p.scale)
  if (image) {
    const fit = Math.min(WIDTH / image.naturalWidth, HEIGHT / image.naturalHeight)
    const w = image.naturalWidth * fit
    const h = image.naturalHeight * fit
    ctx.drawImage(image, -w / 2, -h / 2, w, h)
  } else {
    ctx.translate(-WIDTH / 2, -HEIGHT / 2)
    if (track.id === 'zone') {
      ctx.translate(400, 320)
      ctx.scale(800 / 2700, 800 / 2700)
      ctx.lineWidth = 20
      ctx.beginPath()
      ctx.roundRect(-1050, -600, 2100, 1200, 300)
      ctx.stroke()
      ctx.globalCompositeOperation = 'difference'
      ctx.fillStyle = 'white'
      ctx.fillRect(150, -750, 700, 300)
    } else if (track.id === 'technowars') drawTechnowars(ctx)
    else {
      ctx.lineWidth = 11
      ctx.stroke(new Path2D(track.id === 'oval' ? oval : circuit))
    }
  }
  ctx.restore()
  const fixed =
    track.builtin &&
    track.lane &&
    !p.invert &&
    p.threshold === 128 &&
    p.scale === 1 &&
    !p.rotation &&
    !p.offsetX &&
    !p.offsetY
  const bitmap = ctx.getImageData(0, 0, WIDTH, HEIGHT)
  const pixels = bitmap.data
  const gray = new Uint8Array(WIDTH * HEIGHT)
  for (let i = 0; i < pixels.length; i += 4) {
    const luma = pixels[i] * 0.299 + pixels[i + 1] * 0.587 + pixels[i + 2] * 0.114
    gray[i / 4] = Math.round(p.invert ? 255 - luma : luma)
    const black = fixed ? techCupMask[i / 4] : p.invert ? luma > p.threshold : luma <= p.threshold
    pixels[i] = pixels[i + 1] = pixels[i + 2] = black ? 0 : 255
  }
  ctx.putImageData(bitmap, 0, 0)
  return { canvas, gray, pixels, preview: track.lane ? image : null }
}
export function useSurface(track: Track) {
  const [loaded, setLoaded] = useState<{ src: string; image: HTMLImageElement | null }>()
  const src = track.imageDataUrl
  useEffect(() => {
    if (!src) return
    let alive = true
    decodeImage(src)
      .then((image) => {
        if (alive) setLoaded({ src, image })
      })
      .catch(() => {
        if (alive) setLoaded({ src, image: null })
      })
    return () => {
      alive = false
    }
  }, [src])
  const image = loaded?.src === src ? loaded.image : null
  return useMemo(
    () => (src && !image ? null : surfaceFor(track, image)),
    [track.id, track.processing, src, image],
  )
}

export function sample(
  surface: Surface,
  pose: Point,
  config: Track['sensorConfig'],
  threshold?: number,
): Sensor[] {
  const angle = (pose.heading * Math.PI) / 180
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  return Array.from({ length: config.count }, (_, index) => {
    const offset = (index - 6.5) * config.spacingPx + config.centerPx
    const edge = Math.min(index, 13 - index)
    const forward = config.forwardPx * (config.curved ? ([0.727, 0.848, 0.943][edge] ?? 1) : 1)
    const x = pose.x + forward * cos - offset * sin
    const y = pose.y + forward * sin + offset * cos
    const width = Math.round(config.widthPx)
    let hits = 0
    for (let j = 0; j < width; j++) {
      const delta = j - (width - 1) / 2
      const col = Math.round(x - sin * delta)
      const row = Math.round(y + cos * delta)
      if (
        col >= 0 &&
        col < WIDTH &&
        row >= 0 &&
        row < HEIGHT &&
        (threshold === undefined
          ? surface.pixels[(row * WIDTH + col) * 4] === 0
          : surface.gray[row * WIDTH + col] <= threshold)
      )
        hits++
    }
    return { x, y, active: hits >= width / 2 }
  })
}
export function initial(track: Track, origin = 'start', surface?: Surface | null) {
  const start = markers(track).find((p) => p.id === origin) ?? { ...track.start, id: 'start' }
  const plan = track.plans[track.selectedPlan]
  const signals = surface ? sample(surface, start, track.sensorConfig).map((s) => s.active) : []
  const first = start.id === 'start' ? 0 : (plan.program?.starts[start.id] ?? (plan.program ? 1 : 0))
  const cpAction = plan.program?.cpActions[start.id]

  const speed =
    plan.program?.defaultSpeed ??
    plan.program?.rows[first].speedA ??
    plan.steps.find((step) => step.checkpoint === start.id && matches(step.condition, signals))?.speed ??
    80
  return {
    pose: { x: start.x, y: start.y, heading: start.heading },
    speed,
    elapsed: 0,
    status: 'Siap',
    running: false,
    visited: [] as string[],
    checkpoint: start.id,
    routeOffset:
      track.lane && (plan.guide || plan.number === 1) && !plan.program ? routeDistance(start.id) : null,
    inverted: false,
    cal: 0,
    lastIndex: Math.max(0, first - 1),
    index: cpAction ? Math.max(0, first - 1) : first,
    pendingCP: cpAction ? start.id : '',
    direct: start.id === 'start' || !!cpAction,
    activePlan: track.selectedPlan,
    ...freshMotion(),
    forward: track.sensorConfig.forwardPx,
    spacing: track.sensorConfig.spacingPx,
    center: track.sensorConfig.centerPx,
    phase: 'Trigger' as Phase,
    phaseMs: 0,
    fan: 0,
    gripper: 'STAND BY',
    follow: 'CENTER',
  }
}
export type Simulation = ReturnType<typeof initial>

function matches(condition: Step['condition'], signals: boolean[]) {
  switch (condition) {
    case 'Kiri':
      return signals.slice(0, 5).some(Boolean)
    case 'Tengah':
      return signals.slice(5, 9).some(Boolean)
    case 'Kanan':
      return signals.slice(9).some(Boolean)
    case 'Kosong':
      return !signals.some(Boolean)
    case 'Garis':
      return signals.some(Boolean)
    default:
      return true
  }
}

export function sense(sim: Simulation, track: Track, surface: Surface) {
  const limit = track.hardware.calibration[sim.cal]
  return sample(surface, sim.pose, track.sensorConfig, limit === 128 ? undefined : limit)
}
export function advance(sim: Simulation, surface: Surface, track: Track, dt: number): Simulation {
  const next = { ...sim, pose: { ...sim.pose } }
  const plan = track.plans[sim.activePlan]
  if (next.motorTest) {
    motorTest(next, track)
    return next
  }
  const signals = sense(sim, track, surface).map((s) => s.active)
  const marker = markers(track).find(
    (m) =>
      !sim.visited.includes(m.id) && Math.hypot(m.x - sim.pose.x, m.y - sim.pose.y) <= (track.lane ? 3 : 13),
  )
  if (marker) {
    const steps = plan.program ? [] : plan.steps
    const step = steps.find(
      (rule) =>
        rule.checkpoint === marker.id &&
        matches(
          rule.condition,
          signals.map((s) => s !== sim.inverted),
        ),
    )
    next.checkpoint = marker.id
    next.visited = [...sim.visited, marker.id]
    if (step) {
      if (marker.id !== sim.checkpoint || sim.elapsed > 0) next.speed = step.speed
      next.index = step.index
      if (step.action === 'Turn') {
        next.pose.heading += step.direction === 'Kiri' ? -90 : 90
        next.routeOffset = null
      }
      if (step.action === 'Color') next.inverted = !sim.inverted
    }
    if ((!plan.program && marker.id === 'finish') || step?.action === 'Stop') {
      return { ...next, running: false, status: marker.id === 'finish' ? 'Selesai' : 'Berhenti' }
    }
  }
  if (plan.program) {
    runIndex(next, track, signals, surface)
    const pg = plan.program
    if (next.status === 'Selesai' && pg.finishIndex === pg.stop && track.finish) {
      const order = markers(track).map((m) => m.id)
      const expected = order.slice(order.indexOf(next.visited[0]))
      if (
        Math.hypot(next.pose.x - track.finish.x, next.pose.y - track.finish.y) > 3 ||
        expected.some((id, i) => next.visited[i] !== id)
      )
        next.status = 'Finis belum tercapai'
    }
    return next
  }
  if (track.lane && next.routeOffset !== null) {
    next.routeOffset = Math.min(routeLength, next.routeOffset + dt * next.speed)
    next.pose = routePosition(track.lane, next.routeOffset)
    next.elapsed += dt
    next.status = next.running ? 'Berjalan' : 'Jeda'
    if (next.routeOffset === routeLength) {
      next.status = 'Selesai'
      next.running = false
    }
    return next
  }
  next.status = next.running ? 'Berjalan' : 'Jeda'
  drive(next, track, signals, next.speed, 3)
  next.elapsed += dt
  return next
}
