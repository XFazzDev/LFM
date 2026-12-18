import { readPlan, download } from './workbook'
import { memo } from 'react'
import { toast } from 'sonner'
import { IndexTable } from './IndexTable'
import { newProgram } from './program'
import { useEffect, useRef } from 'react'
import {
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
import { Button } from './ui'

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
const hints = [['↑'], ['↓'], ['Enter'], ['+', '→'], ['−', '←'], ['⌫', 'Esc']]
export function Robot({ track, press }: { track: Track; press: (key: string, held?: boolean) => void }) {
  const { menu, cursor, sim, sensors, pressed, detail } = useRobot()
  const plan = track.plans[track.selectedPlan]
  const stop = plan.steps.find((s) => s.action === 'Stop')
  const checkpoint = markers(track).find((p) => p.id === sim.checkpoint)
  const held = useRef<{ key: string; time: number } | null>(null)
  function down(key: string) {
    if (key !== 'OKR' && key !== 'OKL') return trigger(key)
    if (held.current) return
    held.current = { key, time: performance.now() }
    useRobot.setState({ pressed: key })
  }
  function cancel() {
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
        down(key)
      }
    }
    function release(e: KeyboardEvent) {
      const key = keys.find((k) => bindings[k].includes(e.key))
      if (key) up(key)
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
                  down(name)
                }
              }}
              onPointerUp={(e) => {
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
            {detail !== null ? (
              <Details plan={plan} index={detail} />
            ) : (
              <>
                <div className="lcd-status">
                  <Bot />

                  <span>ULTIMATE 5 MAX</span>
                  <span className="ml-auto">12.0V</span>
                  <BatteryFull />
                </div>
                <div className="lcd-graph">
                  {sensors.map((s, i) => (
                    <b key={i} className={s.active ? 'detect' : ''} />
                  ))}
                </div>
                <div className="plan-title">{plan.name}</div>
                {menu ? (
                  <div className="lcd-menu">
                    <h3>MAIN MENU</h3>
                    {[
                      'Set plan',
                      sim.running ? 'Jeda' : 'Jalankan',
                      'Reset',
                      'Calibrate',
                      'Check Sensor',
                      'Advance',
                    ]
                      .slice(3 * Math.floor(cursor / 3), 3 * Math.floor(cursor / 3) + 3)
                      .map((item, i) => (
                        <div key={item} className={highlight(i + 3 * Math.floor(cursor / 3))}>
                          {item}
                        </div>
                      ))}
                  </div>
                ) : (
                  <div className="lcd-menu">
                    <h3 className={highlight(0)}>SET PLAN {plan.number}</h3>
                    <div className={highlight(1)}>
                      {sim.elapsed && cursor !== 1
                        ? sim.status + ' i:' + String(sim.index).padStart(3, '0')
                        : 'Stop i:' +
                          (plan.program || stop
                            ? String(plan.program?.stop ?? stop!.index).padStart(3, '0')
                            : '---') +
                          ' SPEED A'}
                    </div>
                    <div className={highlight(2)}>Checkpoint {checkpoint?.name.toUpperCase()}</div>
                    <footer>
                      <div className={highlight(3)}>to MAIN MENU</div>
                      <div className={highlight(4)}>V:{String(sim.speed).padStart(3, '0')}</div>
                    </footer>
                  </div>
                )}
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
        {detail !== null ? (
          '↑ ↓ pilih indeks · OKR kembali'
        ) : (
          <>
            Tahan <b>OKR</b> lalu lepas untuk mulai atau jeda. Tahan <b>OKL</b> di SET PLAN untuk detail
            indeks.
          </>
        )}
      </div>
    </>
  )
}

function Details({ plan, index }: { plan: Plan; index: number }) {
  const row = plan.program?.rows[index]
  const step = plan.steps[index]
  return (
    <div className="detail-screen">
      <h3>
        SET P{plan.number} – I:{String(row ? index : (step?.index ?? 0)).padStart(3, '0')}
      </h3>
      {row ? (
        <>
          <div>
            {row.trigger === 'Motion'
              ? 'Motion/Direct'
              : row.mask.toString(2).padStart(14, '0') + ' ' + row.logic}
          </div>
          <section>
            <div>
              {row.action}
              <br />B {row.brake}
              <br />L {row.left}
              <br />R {row.right}
              <br />D {row.delay}ms
              <br />
              {row.gripper}
              <br />
              FAN {row.fan ? row.fan + 's' : 'OFF'}
            </div>
            <div>
              SA {row.speedA}
              <br />t {row.timerA}ms
              <br />
              {row.line}
              <br />
              F.{row.follow}
              <br />
              SB {row.speedB}
              <br />t {row.timerB}ms
              <br />→ {row.action === 'JUMP TO' ? row.jump : '—'}
            </div>
          </section>
        </>
      ) : (
        step && (
          <>
            <div>{step.action}</div>
            <div>V {step.speed}</div>
            <div>Sensor {step.condition}</div>
            <div>{step.checkpoint}</div>
          </>
        )
      )}
    </div>
  )
}

export const PlanTable = memo(function PlanTable({ track }: { track: Track }) {
  const plan = track.plans[track.selectedPlan]
  const points = markers(track)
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
  function add() {
    append(newPlan(track, number, 'Plan ' + number))
  }
  return (
    <section className="plan-table">
      <div className="plan-head flex items-center gap-2 p-3">
        <strong className="text-sky-400">P{plan.number}</strong>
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
        <Button size="sm" variant="outline" onClick={add} disabled={track.plans.length >= 99}>
          <Plus size={14} />
          Plan baru
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-1 px-3 pb-3">
        <Button
          size="sm"
          variant="blue"
          disabled={track.plans.length >= 99}
          onClick={() => append({ number, name: 'Indeks ' + number, steps: [], program: newProgram() })}
        >
          + Plan indeks
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={async () => {
            try {
              await download(plan)
            } catch {
              toast.error('Ekspor gagal.')
            }
          }}
        >
          Export Excel
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={track.plans.length >= 99}
          onClick={() => file.current?.click()}
        >
          Import Excel
        </Button>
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
              append(await readPlan(selected, track, number))
            } catch {
              toast.error('Periksa format Excel LFM, nomor indeks dan checkpoint.')
            }
          }}
        />
      </div>
      {plan.program ? (
        <IndexTable
          key={plan.number}
          track={track}
          program={plan.program}
          change={(program) => change({ program })}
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
    </section>
  )
})
