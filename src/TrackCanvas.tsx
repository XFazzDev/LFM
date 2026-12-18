import { decorateGates } from './technowars'
import { useLayoutEffect, useRef, type PointerEvent } from 'react'
import { HEIGHT, WIDTH, clamp, type Point, type Track } from './model'
import { type Sensor, type Surface } from './engine'

function drawRobot(
  ctx: CanvasRenderingContext2D,
  pose: Point,
  sensors: Sensor[],
  editing: boolean,
  size: number,
) {
  ctx.save()
  if (sensors.length === 14) {
    ctx.strokeStyle = '#262935'
    ctx.lineWidth = 4 * size
    ctx.beginPath()
    for (const i of [3, 10]) {
      ctx.moveTo(pose.x, pose.y)
      ctx.lineTo(sensors[i].x, sensors[i].y)
    }
    ctx.stroke()
  }
  ctx.translate(pose.x, pose.y)
  ctx.rotate((pose.heading * Math.PI) / 180)
  ctx.scale(size, size)
  ctx.shadowColor = '#10182855'
  ctx.shadowBlur = 6
  ctx.shadowOffsetY = 3
  ctx.fillStyle = '#151923'
  for (const y of [-21, 12]) {
    ctx.beginPath()
    ctx.roundRect(-15, y, 24, 9, 3)
    ctx.fill()
  }
  ctx.fillStyle = '#ed2943'
  ctx.strokeStyle = 'white'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.roundRect(-19, -15, 38, 30, 7)
  ctx.fill()
  ctx.shadowColor = 'transparent'
  ctx.stroke()
  ctx.fillStyle = '#181f2d'
  ctx.fillRect(-14, -9, 8, 18)
  ctx.fillStyle = '#f7c64d'
  ctx.fillRect(-12, -7, 4, 5)
  ctx.fillRect(-12, 2, 4, 5)
  ctx.fillStyle = '#fff'
  ctx.fill(new Path2D('M11 0L-6 -8L-3 0L-6 8Z'))
  if (editing) {
    ctx.strokeStyle = '#0ea5e9'
    ctx.lineWidth = 4
    ctx.stroke(new Path2D('M30 0H58 M48 -10L58 0L48 10'))
  }
  ctx.restore()
  if (sensors.length) {
    ctx.strokeStyle = '#161922'
    ctx.lineWidth = 6 * size
    ctx.beginPath()
    ctx.moveTo(sensors[0].x, sensors[0].y)
    for (const sensor of sensors) ctx.lineTo(sensor.x, sensor.y)
    ctx.stroke()
  }
  for (const sensor of sensors) {
    ctx.fillStyle = sensor.active ? '#ff244a' : '#acb4bf'
    ctx.beginPath()
    ctx.arc(sensor.x, sensor.y, 1.8 * size, 0, Math.PI * 2)
    ctx.fill()
  }
}
function drawMarker(ctx: CanvasRenderingContext2D, p: Point, kind: string, label: string, visited: boolean) {
  ctx.save()
  ctx.translate(p.x, p.y)
  const start = kind === 'start'
  const finish = kind === 'finish'
  const color = visited ? '#09966d' : start ? '#ed2943' : finish ? '#171921' : '#ffb420'
  ctx.save()
  ctx.rotate((p.heading * Math.PI) / 180)
  ctx.strokeStyle = '#eb5362'
  ctx.lineWidth = 2
  ctx.setLineDash([4, 4])
  ctx.beginPath()
  ctx.moveTo(0, -26)
  ctx.lineTo(0, 26)
  ctx.stroke()
  if (finish || start) {
    for (let i = 0; i < 8; i++) {
      for (let j = 0; j < 3; j++) {
        ctx.fillStyle = (i + j) % 2 ? '#fff' : color
        ctx.fillRect(-9 + j * 6, -24 + i * 6, 6, 6)
      }
    }
  } else {
    ctx.setLineDash([])
    ctx.fillStyle = color
    ctx.strokeStyle = '#15171d'
    ctx.lineWidth = 3.5
    ctx.beginPath()
    ctx.arc(0, 0, 10, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  }
  ctx.restore()
  ctx.font = 'bold 17px "Inter Variable", sans-serif'
  const text = label.length > 14 ? label.slice(0, 13) + '…' : label
  const w = ctx.measureText(text).width + 16
  const vertical = Math.abs(Math.sin((p.heading * Math.PI) / 180)) > 0.7
  const x = vertical ? (p.x < WIDTH / 2 ? 32 : -32 - w) : -w / 2
  const y = vertical ? -14 : p.y < HEIGHT / 2 ? -53 : 31
  ctx.translate(clamp(x, 3 - p.x, WIDTH - w - p.x - 3), clamp(y, 3 - p.y, HEIGHT - 30 - p.y))
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.roundRect(0, 0, w, 27, 6)
  ctx.fill()
  ctx.fillStyle = start || finish || visited ? '#fff' : '#211a09'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, w / 2, 14)
  ctx.restore()
}
export function render(
  canvas: HTMLCanvasElement,
  surface: Surface,
  track: Track,
  pose: Point,
  sensors: Sensor[],
  visited: string[],
  zoom: number,
  pan: { x: number; y: number },
  editing: boolean,
  trail: Trail = [],
) {
  const ctx = canvas.getContext('2d')!
  const ratio = canvas.width / WIDTH
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
  ctx.fillStyle = '#fdfbf7'
  ctx.fillRect(0, 0, WIDTH, HEIGHT)
  ctx.translate(WIDTH / 2 + pan.x, HEIGHT / 2 + pan.y)
  ctx.scale(zoom, zoom)
  ctx.translate(-WIDTH / 2, -HEIGHT / 2)
  ctx.globalCompositeOperation = 'multiply'
  if (surface.preview && !editing) {
    const height = (WIDTH * surface.preview.naturalHeight) / surface.preview.naturalWidth
    ctx.drawImage(surface.preview, 0, (HEIGHT - height) / 2, WIDTH, height)
  } else ctx.drawImage(surface.canvas, 0, 0)
  ctx.globalCompositeOperation = 'source-over'
  if (track.id === 'technowars') decorateGates(ctx)
  else if (track.id === 'zone') {
    ctx.setLineDash([6, 4])
    ctx.strokeStyle = '#ef334b'
    ctx.lineWidth = 3
    ctx.stroke(new Path2D('M474 480v36'))
    ctx.setLineDash([])
  } else if (!track.imageDataUrl) {
    ctx.fillStyle = '#b2aeaa80'
    for (let y = 10; y < HEIGHT; y += 20) {
      for (let x = 10; x < WIDTH; x += 20) ctx.fillRect(x, y, 1.7, 1.7)
    }
    const arrows =
      track.id === 'tech5'
        ? [
            [405, 454, 0],
            [722, 448, -90],
            [602, 82, 180],
            [174, 240, 0],
            [190, 370, 180],
          ]
        : [
            [400, 558, 0],
            [722, 320, -90],
            [400, 82, 180],
            [78, 240, 90],
          ]
    for (const [x, y, angle] of arrows) {
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate((angle * Math.PI) / 180)
      ctx.fillStyle = '#fff'
      ctx.fill(new Path2D('M-5 -4L1 0L-5 4H0L6 0L0 -4Z'))
      ctx.restore()
    }
  }
  if (track.lane) {
    const color = track.lane === 'red' ? '#e9213b' : '#0284c7'
    for (const [index, point] of track.checkpoints.entries()) {
      ctx.beginPath()
      ctx.fillStyle = visited.includes(point.id) ? '#047857' : color
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 1.7
      ctx.arc(point.x, point.y, 10, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = '#fff'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = 'bold 12px "Inter Variable", sans-serif'
      ctx.fillText(String(index + 1), point.x, point.y)
    }
    if (track.finish) {
      ctx.translate(track.finish.x, track.finish.y)
      ctx.strokeStyle = color
      ctx.lineWidth = 2
      ctx.strokeRect(-10, -10, 20, 20)
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 4; j++) {
          ctx.fillStyle = (i + j) % 2 ? '#fff' : '#171921'
          ctx.fillRect(-8 + 4 * i, -8 + 4 * j, 4, 4)
        }
      ctx.translate(-track.finish.x, -track.finish.y)
    }
  } else if (!['technowars', 'zone'].includes(track.id) || editing) {
    for (const cp of track.checkpoints) drawMarker(ctx, cp, cp.id, cp.name, visited.includes(cp.id))
    if (track.finish) drawMarker(ctx, track.finish, 'finish', 'FINISH', false)
    drawMarker(ctx, track.start, 'start', 'START', false)
  }
  for (let i = 1; i < trail.length; i++) {
    const a = trail[i - 1],
      b = trail[i]
    if (i === 1 || a.phase !== b.phase) {
      if (i !== 1) ctx.stroke()
      ctx.beginPath()
      ctx.strokeStyle = b.phase === 'Action' ? '#ef233c' : b.phase === 'Speed B' ? '#f59e0b' : '#00c493'
      ctx.lineWidth = 1.8
      ctx.moveTo(a.x, a.y)
    }
    ctx.lineTo(b.x, b.y)
    if (i === trail.length - 1) ctx.stroke()
  }
  drawRobot(ctx, pose, sensors, editing, Math.min(1, track.sensorConfig.spacingPx / 4))
}

type Trail = { x: number; y: number; phase: string }[]
type Props = {
  trail?: Trail
  track: Track
  surface: Surface | null
  pose: Point
  sensors: Sensor[]
  visited?: string[]
  zoom?: number
  pan?: { x: number; y: number }
  editing?: boolean
  onPan?: (dx: number, dy: number) => void
  onPlace?: (x: number, y: number) => void
}
export default function TrackCanvas({
  track,
  surface,
  pose,
  sensors,
  visited = [],
  trail,
  zoom = 1,
  pan = { x: 0, y: 0 },
  editing = false,
  onPan,
  onPlace,
}: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  useLayoutEffect(() => {
    if (surface && ref.current)
      render(ref.current, surface, track, pose, sensors, visited, zoom, pan, editing, trail)
  }, [surface, track, pose, sensors, visited, zoom, pan, editing, trail])
  function point(e: PointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    return {
      x: ((e.clientX - rect.left) * WIDTH) / rect.width,
      y: ((e.clientY - rect.top) * HEIGHT) / rect.height,
    }
  }
  function place(e: PointerEvent<HTMLCanvasElement>) {
    const pos = point(e)
    const x = Math.round((pos.x - pan.x - WIDTH / 2) / zoom + WIDTH / 2)
    const y = Math.round((pos.y - pan.y - HEIGHT / 2) / zoom + HEIGHT / 2)
    if (x >= 0 && x < WIDTH && y >= 0 && y < HEIGHT) onPlace?.(x, y)
  }
  return (
    <canvas
      ref={ref}
      width={WIDTH * 2}
      height={HEIGHT * 2}
      aria-label="Lintasan robot"
      className={'track-canvas ' + (onPlace ? 'cursor-crosshair' : onPan ? 'cursor-grab' : '')}
      style={{ touchAction: onPan || onPlace ? 'none' : 'auto' }}
      onPointerDown={(e) => {
        if (!onPlace && !onPan) return
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current = { ...point(e), moved: false }
      }}
      onPointerMove={(e) => {
        if (!drag.current) return
        if (!editing && onPlace) return place(e)
        if (!onPan) return
        const pos = point(e)
        const dx = pos.x - drag.current.x
        const dy = pos.y - drag.current.y
        if (!drag.current.moved && Math.hypot(dx, dy) < 3) return
        onPan(dx, dy)
        drag.current = { ...pos, moved: true }
      }}
      onPointerCancel={() => {
        drag.current = null
      }}
      onPointerUp={(e) => {
        if (drag.current && !drag.current.moved) place(e)
        drag.current = null
      }}
    />
  )
}
