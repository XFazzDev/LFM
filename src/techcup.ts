// Route coordinates use the 1800 × 750 reference frame of the supplied PDF.
// The PDF lanes rotate around (398.5, 315) in the 800 × 640 raster. At intersections this is one practice
// route through the drawing, independent of the optical sensor readings.
const sections = [
  ['Start', 'M96 98 H142 L157 48 H180 L157 134 H294'],
  [
    'CP 01',
    'M294 134 L304 90 H336 L325 134 H404 L410 110 H433 L427 134 H518 L531 81 H555 L582 47 H603 L580 128 H667 L690 48 H706 L697 83 H749 L737 128 H790',
  ],
  [
    'CP 02',
    'M790 128 Q790 48 852 48 A49 49 0 0 1 852 144 V176 A45 45 0 0 1 807 221 H732 L708 178 L684 220 L637 218 L621 196 H547 L512 219 H465',
  ],
  [
    'CP 03',
    'M465 219 A29 29 0 0 0 407 219 C393 192 356 186 331 223 S270 244 252 220 A29 29 0 0 0 194 219 H96 V300',
  ],
  [
    'CP 04',
    'M96 300 H135 L96 367 L77 332 H57 L97 399 V437 H136 L96 504 L77 470 H57 L97 536 V606 L41 645 L86 704 L191 620 H300',
  ],
  [
    'CP 05',
    'M300 620 A50 50 0 0 0 400 620 H430 A50 50 0 0 1 530 620 L568 618 L613 612 L640 575 L689 569 L711 605 L729 642 C810 653 868 636 873 550 Q878 457 784 453 H564',
  ],
  [
    'CP 06',
    'M564 453 V405 H525 V511 H491 V426 H459 V512 H424 V448 H376 A39 39 0 0 1 298 448 A39 39 0 0 0 220 445 H183 V344 H463',
  ],
] as const

export type Lane = 'red' | 'blue'
const scale = 800 / 1800
function trace() {
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  const points: { x: number; y: number }[] = []
  const stops: { name: string; index: number }[] = sections.map(([name, section]) => {
    path.setAttribute('d', section)
    const length = path.getTotalLength()
    const index = points.length
    for (let d = 0; d < length; d++) {
      const { x, y } = path.getPointAtLength(d)
      points.push({ x: x * scale, y: 320 + (y - 375) * scale })
    }
    return { name, index }
  })
  stops.push({ name: 'Finish', index: points.length - 1 })
  return { points, stops }
}
const { points, stops } = trace()

export function routePosition(lane: Lane, distance: number) {
  const progress = Math.min(distance / scale, points.length - 1)
  const i = Math.floor(progress)
  const a = points[i]
  const b = points[Math.min(i + 1, points.length - 1)]
  const x = a.x + (b.x - a.x) * (progress - i)
  const y = a.y + (b.y - a.y) * (progress - i)
  const before = points[Math.max(i - 4, 0)]
  const after = points[Math.min(i + 4, points.length - 1)]
  const heading = (Math.atan2(after.y - before.y, after.x - before.x) * 180) / Math.PI
  return lane === 'red' ? { x, y, heading } : { x: 797 - x, y: 630 - y, heading: heading + 180 }
}

export function routeMarkers(lane: Lane) {
  return stops.map(({ name, index }, i) => ({
    ...routePosition(lane, index * scale),
    name,
    id: i === 0 ? 'start' : i === stops.length - 1 ? 'finish' : 'cp' + i,
  }))
}
export function routeDistance(origin: string) {
  const i = origin === 'start' ? 0 : Number(origin.replace('cp', ''))
  return (stops[i]?.index ?? 0) * scale
}
export const routeLength = (points.length - 1) * scale
