import { referencePlan } from './backup'
import { chiosSixProgram, previousProgram, priorPidProgram, raceProgram } from './techcupPlan'
import { switchChios, hardwareSchema, separatePID } from './hardware'
import { blankIndex, colorPlan, techCupSector, newProgram, programSchema, instruction } from './program'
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
  curved: z.boolean().default(false),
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
export const planSchema = z.object({
  guide: z.boolean().optional(),
  chiosSixRace: z.boolean().optional(),
  pidRevision: z.number().optional(),
  raceRevision: z.number().optional(),
  raceMode: z.enum(['PID', 'LQR']).optional(),
  program: programSchema.optional(),
  number: z.number().int().positive(),
  name,
  steps: z.array(step).max(1000),
})
const schema = z.object({
  hardware: hardwareSchema.prefault({}),
  mmPerPx: z.number().min(0.1).max(100).default(5),
  name,
  lane: z.enum(['red', 'blue']).optional(),
  createdAt: z.string().default(() => new Date().toISOString()),
  imageDataUrl: z.string().regex(/^data:image\/(png|jpeg|webp|svg\+xml);base64,[a-z0-9+/\s]+=*$/i),
  processing: processing.prefault({}),
  sensorConfig: sensorConfig.prefault({}),
  start: point,
  finish: point.nullable().default(null),
  checkpoints: z.array(checkpoint).max(100).default([]),
  plans: z.array(planSchema).min(1).max(99).optional(),
  selectedPlan: z.number().int().optional(),
})
export type Step = z.infer<typeof step>
export type Plan = z.infer<typeof planSchema>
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
    hardware: hardwareSchema.parse({}),
    mmPerPx: 5,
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
  const plans = data.plans ?? [
    referencePlan(
      1,
      data.checkpoints.map((c) => c.id),
    ),
  ]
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
  const track = blankTrack('', simple ? 'Oval Latihan' : 'Sirkuit latihan')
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
  if (simple) {
    track.plans[0] = newPlan(track, 1, 'Oval ikut garis', 90)
    track.sensorConfig.curved = true
  }
  track.selectedPlan = simple ? 0 : 3
  return track
}
function technowars() {
  const t = blankTrack('', 'Technowars 5')
  t.id = 'technowars'
  // Effective scale fitted to the screenshot and public P4 timing.
  t.mmPerPx = 8.6
  t.builtin = true
  t.start = { x: 269.55, y: 599.4, heading: 270 }
  t.finish = { x: 319, y: 54, heading: 270 }
  t.sensorConfig = sensorConfig.parse({ spacingPx: 1.6, widthPx: 1, forwardPx: 21, curved: true })
  t.plans = [
    newPlan(t, 1, 'Ikuti sensor', 60),
    { number: 4, name: 'Ganti warna garis', steps: [], program: colorPlan() },
  ]
  t.selectedPlan = 1
  return t
}
function techCup(lane: Lane): Track {
  const track = blankTrack(techCupImage, 'TechCup Season 1 · ' + (lane === 'red' ? 'Merah' : 'Biru'))
  const route = routeMarkers(lane)
  track.builtin = true
  track.id = 'techcup-' + lane
  track.lane = lane
  track.mmPerPx = 7.5
  track.start = route[0]
  track.checkpoints = route.slice(1, -1)
  track.finish = route.at(-1)!
  // Simulation pixels at 800 px per 6 m of track, adjustable in the editor.
  track.sensorConfig = sensorConfig.parse({ spacingPx: 1.5, widthPx: 1, forwardPx: 19, curved: true })
  track.plans = [newPlan(track, 1, 'Rute panduan', 45), newPlan(track, 2, 'Ikuti sensor', 35)]
  track.selectedPlan = 5
  return track
}
function zone() {
  const t = blankTrack('', 'Zona Warna Terbalik')
  t.id = 'zone'
  t.builtin = true
  t.mmPerPx = 2700 / 800
  t.start = { x: 400, y: 320 + 600 / t.mmPerPx, heading: 0 }
  t.sensorConfig = sensorConfig.parse({
    curved: true,
    spacingPx: 9.5 / t.mmPerPx,
    forwardPx: 142.8 / t.mmPerPx,
    widthPx: 1,
  })
  t.plans = [{ number: 4, name: 'Ganti warna garis', steps: [], program: colorPlan() }]
  return t
}
export function selectPlan(track: Track, selectedPlan: number) {
  const plan = track.plans[selectedPlan]
  const hardware = plan.chiosSixRace
    ? switchChios(track.hardware, 6)
    : plan.raceMode
      ? { ...switchChios(track.hardware, 8), mode: plan.raceMode }
      : track.hardware
  return { ...track, selectedPlan, hardware }
}

export function selectFirmware(track: Track, version: 6 | 8) {
  const hardware = switchChios(track.hardware, version)
  const current = track.plans[track.selectedPlan]
  if (current.raceMode || current.chiosSixRace) {
    const match = track.plans.findIndex((p) =>
      version === 6 ? p.chiosSixRace : p.raceMode === hardware.mode,
    )
    if (match >= 0) return { ...track, hardware, selectedPlan: match }
  }
  return { ...track, hardware }
}
function upgrade(t: Track): Track {
  if (!t.hardware) {
    if (t.builtin && t.lane === 'blue') {
      const route = routeMarkers('blue')
      t = { ...t, start: route[0], checkpoints: route.slice(1, -1), finish: route.at(-1)! }
    }
    const plans = t.plans.map((p) => {
      if (!p.program) return p
      const program = programSchema.parse(p.program)
      if (
        t.id === 'technowars' &&
        p.number === 4 &&
        program.rows[1].delay === 120 &&
        program.rows[1].timerB === 0
      ) {
        program.rows[1] = { ...program.rows[1], delayUnit: 'encR', timerB: 99999, modeB: 'FREE', speedB: 100 }
        program.rows[2].slot = 4
      }
      return { ...p, program }
    })
    t = {
      ...t,
      hardware: hardwareSchema.parse({}),
      mmPerPx: t.lane ? 7.5 : t.id === 'technowars' ? 4050 / 640 : 5,
      plans,
    }
  }
  if (t.builtin && t.id === 'tech5' && t.name === 'Technowars 5') t = { ...t, name: 'Sirkuit latihan' }
  if (t.builtin && t.id === 'oval' && t.name === 'Sprint Oval') t = { ...t, name: 'Oval Latihan' }
  if (t.builtin && t.sensorConfig.curved === undefined)
    t = {
      ...t,
      sensorConfig: { ...t.sensorConfig, curved: true, forwardPx: t.lane ? 19 : t.sensorConfig.forwardPx },
    }
  if (t.lane && t.builtin && !t.plans.some((p) => p.number === 3))
    t = {
      ...t,
      plans: [...t.plans, { number: 3, name: 'Latihan indeks', steps: [], program: newProgram(35) }],
    }
  if (t.builtin && t.lane && !t.plans.some((p) => p.number === 4)) {
    const program = newProgram(35)
    program.rows[0] = instruction.parse({ speedA: 35, timerA: 10, unitA: 'cm' })
    t = { ...t, plans: [...t.plans, { number: 4, name: 'Uji encoder 10 cm', steps: [], program }] }
  }
  if (t.builtin && t.lane && t.plans.length < 99 && !t.plans.some((p) => p.number === 5)) {
    t = {
      ...t,
      plans: [...t.plans, { number: 5, name: 'Start ke CP 01', steps: [], program: techCupSector() }],
    }
  }
  if (
    t.id === 'technowars' &&
    t.builtin &&
    t.mmPerPx === 4050 / 640 &&
    t.start.y === 604.35 &&
    t.sensorConfig.forwardPx === 26
  ) {
    const ref = technowars()
    t = { ...t, start: ref.start, mmPerPx: ref.mmPerPx, sensorConfig: ref.sensorConfig }
  }
  if (t.hardware.profiles.some((p) => p.pidDt === undefined)) {
    t = { ...t, hardware: { ...t.hardware, profiles: t.hardware.profiles.map(separatePID) } }
    // Only migrate untouched factory values. Keep user-edited rows and plans.
    if (t.builtin && ['zone', 'technowars'].includes(t.id)) {
      const oldBlank = instruction.parse({ speedA: 80, timerA: 250 })
      const old2 = { ...colorPlan().rows[2], speedB: 40 }
      t.plans = t.plans.map((p) => {
        if (p.number !== 4 || !p.program) return p
        return {
          ...p,
          program: {
            ...p.program,
            rows: p.program.rows.map((r, i) => {
              if (i === 2 && JSON.stringify(r) === JSON.stringify(old2)) return { ...r, speedB: 10 }
              return i > 2 && i > p.program!.stop && JSON.stringify(r) === JSON.stringify(oldBlank)
                ? blankIndex()
                : r
            }),
          },
        }
      })
    }
  }
  if (t.builtin && t.lane) {
    const lane = t.lane
    t = {
      ...t,
      plans: t.plans.map((plan) => {
        const mode = plan.raceMode
        if (!mode || plan.raceRevision) {
          if (plan.number === 5 && plan.name === 'Start ke CP 01' && plan.program) {
            const sector = techCupSector()
            sector.rows[3].delay = 244
            if (JSON.stringify(sector) === JSON.stringify(plan.program))
              return { ...plan, program: techCupSector() }
          }
          return plan
        }
        const old = mode === 'PID' && !plan.pidRevision ? priorPidProgram(lane) : previousProgram(lane, mode)
        if (JSON.stringify(plan.program) !== JSON.stringify(old)) return { ...plan, raceMode: undefined }
        return { ...plan, program: raceProgram(lane, mode), raceRevision: 2 }
      }),
    }
    for (const raceMode of ['LQR', 'PID'] as const) {
      if (t.plans.length >= 99 || t.plans.some((p) => p.raceMode === raceMode)) continue
      let number = raceMode === 'LQR' ? 6 : 7
      while (t.plans.some((p) => p.number === number)) number++
      const preset = {
        number,
        raceMode,
        raceRevision: 2,
        name: 'TechCup Finish ' + raceMode,
        steps: [],
        program: raceProgram(lane, raceMode),
      }
      t = { ...t, plans: [...t.plans, preset] }
    }
  }
  if (!t.builtin) {
    const legacy = newPlan(t)
    t = {
      ...t,
      plans: t.plans.map((p) =>
        JSON.stringify(p) === JSON.stringify(legacy)
          ? referencePlan(
              1,
              t.checkpoints.map((c) => c.id),
            )
          : p,
      ),
    }
  }
  if (t.builtin) {
    const ids = t.checkpoints.map((c) => c.id)
    const old1 = t.lane
      ? newPlan(t, 1, 'Rute panduan', 45)
      : t.id === 'technowars'
        ? newPlan(t, 1, 'Ikuti sensor', 60)
        : t.id === 'oval'
          ? newPlan(t, 1, 'Oval ikut garis', 90)
          : newPlan(t, 1, 'Latihan dasar', 60)
    const plans = t.plans.map((p) => {
      if (p.number === 1 && JSON.stringify(p) === JSON.stringify(old1)) return referencePlan(1, ids)
      if (
        p.number === 4 &&
        t.id === 'technowars' &&
        p.name === 'Ganti warna garis' &&
        JSON.stringify(p.program) === JSON.stringify(colorPlan())
      )
        return referencePlan(4, ids)
      return p
    })
    if (!plans.some((p) => p.number === 1) && plans.length < 99) plans.push(referencePlan(1, ids))
    if (
      t.lane &&
      plans.length < 99 &&
      !plans.some((p) => !p.program && p.name === 'Rute panduan') &&
      t.plans.some((p) => JSON.stringify(p) === JSON.stringify(old1))
    )
      plans.push({ ...old1, number: Math.max(...plans.map((p) => p.number)) + 1, guide: true })
    if (t.lane && plans.length < 99 && !plans.some((p) => p.chiosSixRace)) {
      let number = 9
      while (plans.some((p) => p.number === number)) number++
      plans.push({
        number,
        name: 'TechCup Finish Chios 6',
        chiosSixRace: true,
        steps: [],
        program: chiosSixProgram(t.lane),
      })
    }
    t = { ...t, plans }
  }
  return t
}
const defaults = [techCup('red'), techCup('blue'), technowars(), zone(), circuit(true), circuit(false)].map(
  upgrade,
)
type Project = { tracks: Track[]; active: string; savedAt?: number }
type Library = Project & {
  status: 'loading' | 'ready' | 'saving' | 'error'
  save: (track: Track) => void
  select: (active: string) => void
  remove: (id: string) => void
}
const projectKey = 'lfm-project-v1'
// A reload can interrupt an IndexedDB write after the new plan is visible.
// Keep a short-lived, per-tab copy of pending edits without duplicating image data.
const pendingKey = projectKey + '-pending'
function pending(project: Project | null, previous?: Project) {
  try {
    if (!project) {
      sessionStorage.removeItem(pendingKey)
      return
    }
    const tracks = project.tracks.map((t) => {
      const known = previous?.tracks.find((p) => p.id === t.id)
      if (t.builtin || known?.imageDataUrl === t.imageDataUrl) {
        const { imageDataUrl, thumbnail, ...config } = t
        return config
      }
      return t
    })
    sessionStorage.setItem(pendingKey, JSON.stringify({ ...project, tracks }))
  } catch {
    // Restricted storage and large images still use IndexedDB.
    try {
      sessionStorage.removeItem(pendingKey)
    } catch {
      /* unavailable */
    }
  }
}
function recover(project: Project) {
  try {
    const raw = sessionStorage.getItem(pendingKey)
    if (!raw) return
    const copy = JSON.parse(raw) as Project
    if (!copy.savedAt || copy.savedAt <= (project.savedAt ?? 0)) return
    const tracks = copy.tracks.map((t) => ({ ...project.tracks.find((old) => old.id === t.id), ...t }))
    if (tracks.some((t) => typeof t.imageDataUrl !== 'string') || !tracks.some((t) => t.id === copy.active))
      return
    return { ...copy, tracks }
  } catch {
    return
  }
}
let persisted: Project | undefined
let revision = 0
let loaded = false
export const useLibrary = create<Library>((update, read) => {
  function commit(project: Project) {
    const current = ++revision
    project.savedAt = Math.max(Date.now(), (read().savedAt ?? 0) + 1)
    if (loaded) pending(project, persisted)
    update({ ...project, status: 'saving' })
    const finish = (status: Library['status']) => {
      if (current === revision) update({ status })
    }
    if (!loaded) return finish('error')
    set(projectKey, project).then(
      () => {
        persisted = project
        if (current === revision) pending(null)
        finish('ready')
      },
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
    const tracks = defaults.map((t) => project?.tracks.find((saved) => saved.id === t.id) ?? t).map(upgrade)
    const custom = project?.tracks.filter((t) => !t.builtin) ?? []
    persisted = { active: defaults[0].id, ...project, tracks: [...tracks, ...custom.map(upgrade)] }
    const recovered = recover(persisted)
    useLibrary.setState({
      ...(recovered ? { ...recovered, tracks: recovered.tracks.map(upgrade) } : persisted),
      status: 'ready',
    })
    if (recovered) useLibrary.getState().select(recovered.active)
    else pending(null)
  })
  .catch(() => useLibrary.setState({ status: 'error' }))
