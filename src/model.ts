import { z } from 'zod'
import { create } from 'zustand'
import { get, set } from 'idb-keyval'
import techCupImage from './techcup.png?inline'
import { routeMarkers, type Lane } from './techcup'

export const robotProfile = { name: 'ICHIBOT Ultimate 5 Max', sensors: 14 } as const

export const WIDTH = 800
export const HEIGHT = 640
export const LIMIT = 10 * 1024 * 1024
export function id() {
  return crypto.randomUUID?.() ?? Date.now() + '-' + Math.random().toString(36).slice(2)
}
export function clamp(value: number, low: number, high: number) {
  return Math.max(low, Math.min(value, high))
}

const name = z.string().trim().min(1).max(80)
const point = z.object({
  x: z
    .number()
    .min(0)
    .max(WIDTH - 1),
  y: z
    .number()
    .min(0)
    .max(HEIGHT - 1),
  heading: z.number().min(-360).max(360).default(0),
})
const checkpoint = point.extend({ id: name, name })
export type Point = z.infer<typeof point>
export type Checkpoint = z.infer<typeof checkpoint>
const processing = z.object({
  threshold: z.number().min(0).max(255).default(128),
  invert: z.boolean().default(false),
  scale: z.number().min(0.1).max(5).default(1),
  rotation: z.number().min(0).max(360).default(0),
  offsetX: z.number().min(-WIDTH).max(WIDTH).default(0),
  offsetY: z.number().min(-HEIGHT).max(HEIGHT).default(0),
})
const sensorConfig = z.object({
  count: z.literal(robotProfile.sensors).default(robotProfile.sensors),
  spacingPx: z.number().min(1).max(20).default(5),
  widthPx: z.number().min(1).max(12).default(3),
  centerPx: z.number().min(-60).max(60).default(0),
  forwardPx: z.number().min(0).max(80).default(26),
})
export const actions = ['Stop', 'Line', 'Color', 'Turn'] as const
export const conditions = ['Semua', 'Garis', 'Kosong', 'Kiri', 'Tengah', 'Kanan'] as const
const step = z.object({
  action: z.enum(actions),
  index: z.number().int().min(0).max(999),
  speed: z.number().int().min(1).max(250),
  checkpoint: name,
  condition: z.enum(conditions),
  direction: z.enum(['Kiri', 'Kanan']).default('Kanan'),
})
const plan = z.object({ number: z.number().int().positive(), name, steps: z.array(step).max(1000) })
const schema = z.object({
  name,
  lane: z.enum(['red', 'blue']).optional(),
  createdAt: z.string().default(() => new Date().toISOString()),
  imageDataUrl: z.string().regex(/^data:image\/(png|jpeg|webp|svg\+xml);base64,[a-z0-9+/\s]+=*$/i),
  processing: processing.prefault({}),
  sensorConfig: sensorConfig.prefault({}),
  start: point,
  finish: point.nullable().default(null),
  checkpoints: z.array(checkpoint).max(100).default([]),
  plans: z.array(plan).min(1).max(99).optional(),
  selectedPlan: z.number().int().optional(),
})
export type Step = z.infer<typeof step>
export type Plan = z.infer<typeof plan>
export type Track = Omit<z.infer<typeof schema>, 'plans' | 'selectedPlan'> & {
  id: string
  thumbnail: string
  plans: Plan[]
  selectedPlan: number
  builtin?: boolean
}

export function newStep(checkpoint: string, index: number, speed = 80): Step {
  return {
    checkpoint,
    index,
    action: checkpoint === 'finish' ? 'Stop' : 'Line',
    speed,
    condition: 'Semua',
    direction: 'Kanan',
  }
}
export function newPlan(
  track: Pick<Track, 'checkpoints' | 'finish'>,
  number = 1,
  name = 'Latihan',
  speed = 80,
): Plan {
  const points = ['start', ...track.checkpoints.map((p) => p.id)]
  if (track.finish) points.push('finish')
  return { number, name, steps: points.map((key, i) => newStep(key, i, speed)) }
}
export function blankTrack(imageDataUrl: string, name: string): Track {
  return {
    id: id(),
    imageDataUrl,
    name,
    createdAt: new Date().toISOString(),
    thumbnail: '',
    start: { x: 400, y: 320, heading: 0 },
    finish: null,
    checkpoints: [],
    sensorConfig: sensorConfig.parse({}),
    processing: processing.parse({}),
    plans: [],
    selectedPlan: 0,
  }
}
export function importTrack(json: unknown): Track {
  const result = schema.safeParse(json)
  if (!result.success)
    throw Error('Format JSON tidak valid. Periksa ' + result.error.issues[0].path.join('.') + '.')
  const data = result.data
  const keys = new Set(['start', 'finish'])
  for (const cp of data.checkpoints) {
    if (keys.has(cp.id)) throw Error('ID checkpoint harus unik.')
    keys.add(cp.id)
  }
  if (!data.finish) keys.delete('finish')
  const plans = data.plans ?? [newPlan(data)]
  if (plans.some((p) => p.steps.some((s) => !keys.has(s.checkpoint))))
    throw Error('Checkpoint pada plan tidak ditemukan.')
  if (new Set(plans.map((p) => p.number)).size !== plans.length) throw Error('Nomor plan harus unik.')
  const selectedPlan = data.selectedPlan ?? 0
  return { ...data, id: id(), thumbnail: '', plans, selectedPlan: plans[selectedPlan] ? selectedPlan : 0 }
}
export function markers(track: Track): Checkpoint[] {
  const all = [{ ...track.start, id: 'start', name: 'Start' }, ...track.checkpoints]
  if (track.finish) all.push({ ...track.finish, id: 'finish', name: 'Finish' })
  return all
}

function circuit(simple: boolean): Track {
  const track = blankTrack('', simple ? 'Sprint Oval' : 'Technowars 5')
  track.builtin = true
  track.id = simple ? 'oval' : 'tech5'
  track.start = { x: 190, y: 558, heading: 0 }
  track.finish = { x: 78, y: 440, heading: 90 }
  track.checkpoints = [
    { id: 'cp1', name: 'CP 01', x: 612, y: 558, heading: 0 },
    { id: 'cp2', name: 'CP 02', x: 722, y: 185, heading: 270 },
    { id: 'cp3', name: 'CP 03', x: 251, y: 82, heading: 180 },
  ]
  if (!simple) track.checkpoints.push({ id: 'cp4', name: 'CP 04', x: 324, y: 370, heading: 180 })
  const preset = newPlan(track, 4, 'Ganti warna garis')
  preset.steps.at(-1)!.index = 8
  track.plans = [
    newPlan(track, 1, 'Latihan dasar', 60),
    newPlan(track, 2, 'Sprint', 120),
    newPlan(track, 3, 'Uji sensor', 45),
    preset,
  ]
  track.selectedPlan = simple ? 0 : 3
  return track
}
function techCup(lane: Lane): Track {
  const track = blankTrack(techCupImage, 'TechCup Season 1 · ' + (lane === 'red' ? 'Merah' : 'Biru'))
  const route = routeMarkers(lane)
  track.builtin = true
  track.id = 'techcup-' + lane
  track.lane = lane
  track.start = route[0]
  track.checkpoints = route.slice(1, -1)
  track.finish = route.at(-1)!
  // Simulation pixels at 800 px per 6 m of track, adjustable in the editor.
  track.sensorConfig = sensorConfig.parse({ spacingPx: 1.5, widthPx: 1, forwardPx: 10 })
  track.plans = [newPlan(track, 1, 'Rute panduan', 45), newPlan(track, 2, 'Ikuti sensor', 35)]
  return track
}
const defaults = [techCup('red'), techCup('blue'), circuit(false), circuit(true)]
type Project = { tracks: Track[]; active: string }
type Library = Project & {
  status: 'loading' | 'ready' | 'saving' | 'error'
  save: (track: Track) => void
  select: (active: string) => void
  remove: (id: string) => void
}
const projectKey = 'lfm-project-v1'
let revision = 0
let loaded = false
export const useLibrary = create<Library>((update, read) => {
  function commit(project: Project) {
    const current = ++revision
    update({ ...project, status: 'saving' })
    const finish = (status: Library['status']) => {
      if (current === revision) update({ status })
    }
    if (!loaded) return finish('error')
    set(projectKey, project).then(
      () => finish('ready'),
      () => finish('error'),
    )
  }
  return {
    tracks: defaults,
    active: defaults[0].id,
    status: 'loading',
    select: (active) => commit({ tracks: read().tracks, active }),
    save: (track) => {
      const tracks = [...read().tracks]
      const index = tracks.findIndex((t) => t.id === track.id)
      if (index < 0) tracks.push(track)
      else tracks[index] = track
      commit({ tracks, active: track.id })
    },
    remove: (id) =>
      commit({ tracks: read().tracks.filter((t) => t.id !== id || t.builtin), active: defaults[0].id }),
  }
})
get<Project>(projectKey)
  .then((project) => {
    loaded = true
    const tracks = defaults.map((t) => project?.tracks.find((saved) => saved.id === t.id) ?? t)
    const custom = project?.tracks.filter((t) => !t.builtin) ?? []
    useLibrary.setState({ ...project, tracks: [...tracks, ...custom], status: 'ready' })
  })
  .catch(() => useLibrary.setState({ status: 'error' }))
