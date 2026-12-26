import { referencePlan } from './backup'
import { useMemo, useState } from 'react'
import { screen } from './lcd'
import { readPlan, download } from './workbook'
import { memo } from 'react'
import { toast } from 'sonner'
import { PidSettings } from './PidSettings'
import { IndexTable } from './IndexTable'
import { newProgram, patternIndex, instruction, pattern, changeAction } from './program'
import { useEffect, useRef } from 'react'
import {
  Download,
  Upload,
  BatteryFull,
  Bot,
  ChevronDown,
  ChevronUp,
  CornerDownLeft,
  Keyboard,
  Minus,
  Plus,
  Undo2,
  Trash2,
} from 'lucide-react'
import {
  actions,
  robotProfile,
  conditions,
  markers,
  newPlan,
  newStep,
  useLibrary,
  type Plan,
  type Step,
  type Track,
} from './model'
import { bindings, keys, useRobot } from './runtime'
import { Button, Modal } from './ui'

export function Sensors() {
  const sensors = useRobot((state) => state.sensors)
  const count = sensors.filter((s) => s.active).length
  return (
    <div className="sensors">
      <div className="flex items-center justify-between gap-2">
        <h2>
          Sensor garis <span className="muted font-normal">(S14 kiri → S1 kanan)</span>
        </h2>
        <span className="active-count">
          <i /> {count} aktif
        </span>
      </div>
      <div className="signals" aria-label="Sensor garis">
        {Array.from({ length: robotProfile.sensors }, (_, i) => (
          <div
            key={i}
            className={sensors[i]?.active ? 'signal on' : 'signal'}
            aria-label={'S' + (14 - i) + (sensors[i]?.active ? ' aktif' : ' mati')}
          >
            <div />S{14 - i}
          </div>
        ))}
      </div>
    </div>
  )
}

const icons = { UPL: ChevronUp, OKL: CornerDownLeft, DWNL: ChevronDown, UPR: Plus, OKR: Undo2, DWNR: Minus }
const digits = (n: number, len = 3) => (n < 0 ? '-' : '') + String(Math.abs(n)).padStart(len, '0')
const units = { ms: 'mS', cm: 'cm', encL: 'eL', encR: 'eR', degree: 'dg' }
const hints = [['↑'], ['↓'], ['Enter'], ['+', '→'], ['−', '←'], ['⌫', 'Esc']]
export function Robot({ track, press }: { track: Track; press: (key: string, held?: boolean) => void }) {
  const state = useRobot()
  const { nav, sim, sensors, pressed } = state
  const { cursor, page } = nav
  const { title, rows } = screen(track, state)
  const [ready, setReady] = useState(false)
  const startTimer = useRef(0)
  const repeat = useRef(0)
  const latest = useRef(press)
  latest.current = press
  const first = Math.max(0, Math.min(cursor - 4, rows.length - 8))
  useEffect(
    () => () => {
      window.clearTimeout(startTimer.current)
      window.clearTimeout(repeat.current)
    },
    [],
  )
  function endRepeat() {
    window.clearTimeout(repeat.current)
  }
  function startRepeat(key: string) {
    if (!['UPR', 'DWNR', 'UPL', 'DWNL'].includes(key)) return
    endRepeat()
    function next() {
      latest.current(key, true)
      repeat.current = window.setTimeout(next, 100)
    }
    repeat.current = window.setTimeout(next, 500)
  }
  const plan = track.plans[track.selectedPlan]
  const row = plan.program?.rows[nav.index]
  const selected = rows[cursor]?.label
  const cell = (label: string, value: string | number) => (
    <span className={selected === label ? 'highlight' : ''}>{value}</span>
  )
  const stop = plan.steps.find((s) => s.action === 'Stop')
  const checkpoint = markers(track).find((p) => p.id === sim.checkpoint)
  const held = useRef<{ key: string; time: number } | null>(null)
  function down(key: string) {
    if (key !== 'OKR' && key !== 'OKL') return trigger(key)
    if (held.current) return
    held.current = { key, time: performance.now() }
    useRobot.setState({ pressed: key })
    if (key === 'OKR' && page === 'Home' && !sim.running)
      startTimer.current = window.setTimeout(() => setReady(true), 600)
  }
  function cancel() {
    endRepeat()
    window.clearTimeout(startTimer.current)
    setReady(false)
    held.current = null
    useRobot.setState({ pressed: '' })
  }
  function up(key: string) {
    if (held.current?.key !== key) return
    const long = performance.now() - held.current.time >= 600
    cancel()
    trigger(key, long)
  }
  const timer = useRef<number>(0)
  function trigger(key: string, long = false) {
    press(key, long)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      if (!held.current) useRobot.setState({ pressed: '' })
    }, 125)
  }
  useEffect(() => {
    function handle(e: KeyboardEvent) {
      if (
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.defaultPrevented ||
        document.querySelector('[role="dialog"]')
      )
        return
      if (
        e.target instanceof HTMLElement &&
        e.target.closest('input,textarea,select,[contenteditable=true],[role="menu"],[role="tab"],.picker')
      )
        return
      if (e.key === 'Enter' && e.target instanceof HTMLButtonElement && e.target.matches(':focus-visible'))
        return
      const key = keys.find((key) => bindings[key].includes(e.key))
      if (key) {
        e.preventDefault()
        if (!e.repeat) {
          startRepeat(key)
          down(key)
        }
      }
    }
    function release(e: KeyboardEvent) {
      const key = keys.find((k) => bindings[k].includes(e.key))
      if (key) {
        endRepeat()
        up(key)
      }
    }
    window.addEventListener('keydown', handle)
    window.addEventListener('keyup', release)
    window.addEventListener('blur', cancel)
    return () => {
      window.removeEventListener('keydown', handle)
      window.removeEventListener('keyup', release)
      window.removeEventListener('blur', cancel)
    }
  })
  function column(side: 'L' | 'R') {
    return (
      <div className="key-column">
        {(['UP', 'OK', 'DWN'] as const).map((prefix) => {
          const name = (prefix + side) as keyof typeof icons
          const Icon = icons[name]
          return (
            <button
              key={name}
              aria-label={name}
              className={pressed === name ? 'key pressed' : 'key'}
              onPointerDown={(e) => {
                if (e.button === 0) {
                  e.currentTarget.setPointerCapture(e.pointerId)
                  startRepeat(name)
                  down(name)
                }
              }}
              onPointerUp={(e) => {
                endRepeat()
                up(name)
                e.currentTarget.blur()
              }}
              onPointerCancel={cancel}
              onContextMenu={(e) => e.preventDefault()}
              onClick={(e) => {
                if (!e.detail) trigger(name)
              }}
            >
              <Icon strokeWidth={2.5} />
              {name}
            </button>
          )
        })}
      </div>
    )
  }
  function highlight(i: number) {
    return i === cursor ? 'highlight' : ''
  }
  return (
    <>
      <div className="controller" aria-label={robotProfile.name}>
        <i />
        <i />
        <i />
        <i />
        {column('L')}
        <div className="lcd-well">
          <div className="lcd" aria-label="LCD robot">
            {ready || sim.running ? (
              <div className="run-screen">
                <b>{ready ? 'Ready to go' : sim.motorTest ? 'Motor Testing Process' : 'Running...'}</b>
                <div>{sim.elapsed.toFixed(2)} s</div>
                <div>
                  P{track.plans[sim.activePlan]?.number} I:{String(sim.index).padStart(3, '0')}
                </div>
                <div>
                  {sim.motorTest
                    ? track.hardware.testMode
                    : sim.phase + ' · ' + (sim.inverted ? 'W' : 'B') + sim.cal}{' '}
                </div>
                <div>
                  {Math.round(sim.encL)} / {Math.round(sim.encR)}
                </div>
                <div className="lcd-graph">
                  {sensors.map((v, i) => (
                    <b key={i} className={v.active ? 'detect' : ''} />
                  ))}
                </div>
              </div>
            ) : page === 'Index' && row && track.hardware.display === 'Expert' ? (
              <div className="detail-screen">
                <h3 className={highlight(0)}>{title}</h3>
                <div>
                  {row.trigger === 'If Line Sensor' ? (
                    <>
                      {cell('Logic', { XOR: 'XR', OR: 'OR', EQUAL: 'EQ' }[row.logic])}{' '}
                      {cell(
                        'Trigger',
                        row.mask.toString(2).padStart(14, '0').replaceAll('1', '■').replaceAll('0', '_'),
                      )}{' '}
                      {cell('Pattern', patternIndex(row) < 0 ? '*' : patternIndex(row))}
                    </>
                  ) : row.trigger === 'Motion' ? (
                    cell('Trigger', 'Motion/Direct')
                  ) : (
                    <>
                      {cell('Trigger', row.trigger)} {cell('ADC', row.threshold)}
                    </>
                  )}
                </div>
                <section>
                  <div>
                    {cell(
                      'Action',
                      row.action.replace('Turn ', '').replace('FORWARD', 'FRWD').replace('BACKWARD', 'BACK'),
                    )}
                    <br />
                    {row.action === 'JUMP TO' ? (
                      <>
                        {cell('Plan', 'P' + (row.jumpPlan || plan.number))} → {cell('Index', row.jump)}
                        <br />
                        <br />
                        <br />
                      </>
                    ) : (
                      <>
                        {cell('Brake', 'B:' + digits(row.brake, 2))}
                        <br />
                        {cell('Left', 'L:' + digits(row.left))}
                        <br />
                        {cell('Right', 'R:' + digits(row.right))}
                        <br />
                      </>
                    )}
                    {cell('Delay', 'D:' + digits(row.delay, 4))}
                    {cell('Unit', units[row.delayUnit])}
                    <br />
                    {cell('Gripper', 'GRP:' + row.gripper.replace('STAND BY', 'STBNY'))}
                    <br />
                    {cell('Fan', 'FAN ' + (row.fan ? row.fan + 's' : 'OFF'))}
                  </div>
                  <div>
                    {cell('Speed A', 'SA:' + digits(row.speedA))}
                    <br />
                    {cell('Timer A', 't:' + digits(row.timerA, 5))}
                    {cell('Unit A', units[row.unitA])}
                    <br />
                    {cell('Line', row.line === 'BLACK' ? 'BLK' : 'WHT')}{' '}
                    {cell(track.hardware.mode, track.hardware.mode + row.slot)}
                    <br />
                    {cell('Follow', 'F.' + row.follow)}
                    <br />
                    {cell('Speed B', 'SB:' + digits(row.speedB))}
                    <br />
                    {cell('Timer B', 't:' + digits(row.timerB, 5))}
                    {cell('Unit B', units[row.unitB])}
                    <br />
                    {cell('Mode B', row.modeB)} {cell('CAL', 'CAL' + row.cal)}
                    {selected === 'Advance index' && cell('Advance index', '...')}
                    {selected === 'Back' && cell('Back', '↩')}
                  </div>
                </section>
              </div>
            ) : page !== 'Home' ? (
              <div className={'firmware ' + (page === 'MAIN MENU' ? 'main-icons' : '')}>
                <h3>
                  {title}
                  <small>{cursor + 1}</small>
                </h3>
                {rows.slice(first, first + 8).map((r, i) => (
                  <div className={highlight(first + i)} key={i}>
                    <span>{r.label}</span>
                    <span>{r.value}</span>
                  </div>
                ))}
              </div>
            ) : (
              <>
                <div className="lcd-status">
                  <Bot />

                  <span className="truncate">{track.hardware.name}</span>
                  <span className="ml-auto">12.0V</span>
                  <BatteryFull />
                </div>
                <div className="lcd-graph">
                  {sensors.map((s, i) => (
                    <b key={i} className={s.active ? 'detect' : ''} />
                  ))}
                </div>
                <div className="plan-title">{cursor === 0 ? plan.name : rows[cursor]?.label}</div>
                <div className="lcd-menu">
                  <h3 className={highlight(0)}>SET PLAN {plan.number}</h3>
                  <div className={highlight(1)}>
                    {sim.elapsed && cursor !== 1
                      ? sim.status + ' i:' + String(sim.index).padStart(3, '0')
                      : 'Stop i:' +
                        (plan.program || stop
                          ? String(plan.program?.stop ?? stop!.index).padStart(3, '0')
                          : '---') +
                        ' ' +
                        (plan.program?.stopPhase.toUpperCase() ?? 'SPEED A')}
                  </div>
                  <div className={highlight(2)}>Checkpoint {checkpoint?.name.toUpperCase()}</div>
                  <footer>
                    <div className={highlight(3)}>to MAIN MENU</div>
                    <div className={highlight(4)}>
                      V:{String(plan.program?.defaultSpeed ?? sim.speed).padStart(3, '0')}
                    </div>
                  </footer>
                </div>
              </>
            )}
          </div>
        </div>
        {column('R')}
      </div>
      <div className="shortcuts">
        <Keyboard size={18} aria-label="Keyboard" />
        {keys.map((name, i) => (
          <span key={name}>
            {hints[i].map((key) => (
              <kbd key={key}>{key}</kbd>
            ))}{' '}
            {name}
          </span>
        ))}
      </div>
      <div className="key-guide">
        {page === 'Home' ? (
          <>
            Tahan <b>OKR</b> sampai Ready to go, lepas untuk mulai. <b>OKL</b> masuk · ↑ ↓ pilih · + − ubah.
          </>
        ) : page === 'Index' ? (
          '+ − indeks atau nilai · ↓ edit · Tahan OKL untuk Advance index · OKR kembali'
        ) : (
          '↑ ↓ pilih · + − ubah · OKL masuk · OKR kembali'
        )}
      </div>
    </>
  )
}

// Marker plans run on checkpoints. Editing their index view creates a separate motor program.
function indexDraft(plan: Plan, track: Track) {
  if (plan.program) return plan.program
  if (plan.number === 1 || plan.number === 4)
    return referencePlan(
      plan.number,
      track.checkpoints.map((c) => c.id),
    ).program!
  const pg = newProgram(plan.steps[0]?.speed)
  const sensors = { Garis: 22, Kosong: 21, Kiri: 15, Tengah: 0, Kanan: 8, Semua: 0 }
  for (const [i, step] of plan.steps.slice(0, 151).entries()) {
    const turn = step.action === 'Turn'
    const stop = step.action === 'Stop'
    if (step.checkpoint !== 'start') pg.starts[step.checkpoint] = i
    pg.rows[i] = instruction.parse({
      trigger: step.condition === 'Semua' ? 'Motion' : 'If Line Sensor',
      ...pattern(sensors[step.condition]),
      ...(turn ? changeAction(step.direction === 'Kiri' ? 'Turn LEFT' : 'Turn RIGHT') : {}),
      delay: turn ? 100 : 0,
      line: step.action === 'Color' ? 'WHITE' : 'BLACK',
      speedA: stop ? 0 : step.speed,
      timerA: stop ? 0 : 250,
      speedB: 10,
    })
    pg.stop = i
    if (stop) break
  }
  return pg
}

export const PlanTable = memo(function PlanTable({ track }: { track: Track }) {
  const plan = track.plans[track.selectedPlan]
  const points = markers(track)
  const draft = useMemo(() => indexDraft(plan, track), [plan, track.checkpoints])
  const [marker, setMarker] = useState(false)
  useEffect(() => setMarker(false), [track.selectedPlan])
  const showMarker = marker && !plan.program
  const save = useLibrary((s) => s.save)
  function change(data: Partial<Plan>) {
    const plans = track.plans.map((p) => (p === plan ? { ...p, ...data } : p))
    save({ ...track, plans })
  }
  function update(i: number, data: Partial<Step>) {
    change({ steps: plan.steps.map((step, index) => (index === i ? { ...step, ...data } : step)) })
  }
  const file = useRef<HTMLInputElement>(null)
  const number = Math.max(...track.plans.map((p) => p.number)) + 1
  function append(value: Plan) {
    if (useLibrary.getState().tracks.find((t) => t.id === track.id) !== track)
      return toast.error('Lintasan berubah. Silakan ulangi impor.')
    save({ ...track, selectedPlan: track.plans.length, plans: [...track.plans, value] })
  }
  const [choices, choose] = useState<Plan[]>([])
  function restore() {
    const n = plan.number
    if (
      (n === 1 || n === 4) &&
      window.confirm('Kembalikan P' + n + ' ke data backup ICHIBOT? Perubahan pada plan ini akan diganti.')
    ) {
      change({
        ...referencePlan(
          n,
          track.checkpoints.map((c) => c.id),
        ),
        guide: undefined,
      })
    }
  }
  function add() {
    append(newPlan(track, number, 'Plan ' + number))
  }
  return (
    <section className="plan-table">
      <div className="plan-head flex items-center gap-2 p-3">
        <strong>
          P{plan.number} · {plan.name}
        </strong>
        {showMarker && (
          <input
            className="grow min-w-24 w-24"
            aria-label="Nama plan"
            maxLength={80}
            defaultValue={plan.name}
            key={plan.number}
            onBlur={(e) => {
              e.target.value = e.target.value.trim() || plan.name
              change({ name: e.target.value })
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
            }}
          />
        )}
      </div>
      {!plan.program && (
        <div className="marker-options">
          <button onClick={() => setMarker(!marker)}>{showMarker ? 'Tabel indeks' : 'Edit marker'}</button>
          {!marker && (
            <span>
              {[1, 4].includes(plan.number) ? 'Preset ICHIBOT' : 'Draf indeks'} · Mengedit indeks menyimpan
              salinan baru. Plan marker tetap utuh.
            </span>
          )}
        </div>
      )}
      {!showMarker ? (
        <IndexTable
          key={plan.number}
          track={track}
          program={draft}
          change={(program) => {
            if (plan.program) return change({ program })
            if (track.plans.length >= 99) return toast.error('Slot plan penuh.')
            append({ number, name: plan.name.slice(0, 70) + ' · Indeks', steps: [], program })
            toast.success('Disimpan sebagai P' + number)
          }}
        />
      ) : (
        <>
          <div className="overflow-auto plan-scroll">
            <table>
              <thead>
                <tr>
                  {['No', 'Aksi', 'Indeks', 'Speed', 'Checkpoint', 'Sensor', ''].map((col) => (
                    <th key={col}>{col}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {plan.steps.map((step, i) => (
                  <tr key={i}>
                    <td>{i + 1}</td>
                    <td>
                      <select
                        aria-label={'Aksi ' + (i + 1)}
                        value={step.action}
                        onChange={(e) => update(i, { action: e.target.value as Step['action'] })}
                      >
                        {actions.map((action) => (
                          <option key={action}>{action}</option>
                        ))}
                      </select>
                      {step.action === 'Turn' && (
                        <select
                          aria-label="Arah"
                          value={step.direction}
                          onChange={(e) => update(i, { direction: e.target.value as Step['direction'] })}
                        >
                          <option>Kiri</option>
                          <option>Kanan</option>
                        </select>
                      )}
                    </td>
                    {(['index', 'speed'] as const).map((field) => (
                      <td key={field}>
                        <input
                          type="number"
                          aria-label={field + ' ' + (i + 1)}
                          min={field === 'speed' ? 1 : 0}
                          max={field === 'speed' ? 250 : 999}
                          key={plan.number + '-' + step[field]}
                          defaultValue={step[field]}
                          onBlur={(e) => {
                            if (e.target.value && e.target.validity.valid)
                              update(i, { [field]: e.target.valueAsNumber })
                            else e.target.value = String(step[field])
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') e.currentTarget.blur()
                          }}
                        />
                      </td>
                    ))}
                    <td>
                      <select
                        aria-label={'Checkpoint ' + (i + 1)}
                        value={step.checkpoint}
                        onChange={(e) => update(i, { checkpoint: e.target.value })}
                      >
                        {points.map((p) => (
                          <option value={p.id} key={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <select
                        aria-label={'Kondisi sensor ' + (i + 1)}
                        value={step.condition}
                        onChange={(e) => update(i, { condition: e.target.value as Step['condition'] })}
                      >
                        {conditions.map((item) => (
                          <option key={item}>{item}</option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <button
                        aria-label={'Hapus langkah ' + (i + 1)}
                        onClick={() => change({ steps: plan.steps.filter((_, j) => i !== j) })}
                      >
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="m-2"
            disabled={plan.steps.length >= 1000}
            onClick={() => change({ steps: [...plan.steps, newStep('start', plan.steps.length)] })}
          >
            <Plus size={15} />
            Tambah langkah
          </Button>
        </>
      )}
      <div className="plan-actions flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant="outline"
          onClick={async () => {
            try {
              await download(
                !plan.program && !showMarker ? { ...plan, program: draft, steps: [] } : plan,
                track,
              )
            } catch {
              toast.error('Ekspor gagal.')
            }
          }}
        >
          <Download size={15} /> Export Excel
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={track.plans.length >= 99}
          onClick={() => file.current?.click()}
        >
          <Upload size={15} /> Import Excel
        </Button>
        {(plan.number === 1 || plan.number === 4) && (
          <Button variant="outline" size="sm" onClick={restore}>
            Data bawaan
          </Button>
        )}
        <details className="more-plans">
          <summary aria-label="Tambah plan">
            <Plus size={17} />
          </summary>
          <div>
            {' '}
            <Button size="sm" variant="outline" onClick={add} disabled={track.plans.length >= 99}>
              <Plus size={14} />
              Plan marker
            </Button>
            <Button
              size="sm"
              variant="blue"
              disabled={track.plans.length >= 99}
              onClick={() => append({ number, name: 'Indeks ' + number, steps: [], program: newProgram() })}
            >
              + Plan indeks
            </Button>
          </div>
        </details>
        <input
          type="file"
          ref={file}
          hidden
          accept=".xlsx"
          aria-label="Import Excel LFM"
          onChange={async (e) => {
            const selected = e.target.files?.[0]
            if (!selected) return
            e.target.value = ''
            try {
              const list = await readPlan(selected, track, number)
              if (list.length === 1) append({ ...list[0], number })
              else choose(list)
            } catch {
              toast.error('Periksa format Excel ICHIBOT atau LFM, nomor indeks dan checkpoint.')
            }
          }}
        />
      </div>

      {track.hardware.mode === 'PID' && !showMarker && <PidSettings track={track} />}
      {choices.length > 0 && (
        <Modal title="Pilih plan dari backup" close={() => choose([])}>
          <p className="mb-3">Salin ke P{number} tanpa menimpa plan lama.</p>
          <div className="grid gap-2">
            {choices.map((p) => (
              <Button
                key={p.number}
                variant="outline"
                onClick={() => {
                  append({ ...p, number })
                  choose([])
                }}
              >
                P{p.number} · {p.name}
              </Button>
            ))}
          </div>
        </Modal>
      )}
    </section>
  )
})
