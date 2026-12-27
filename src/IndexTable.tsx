import { useRef, useState } from 'react'
import { Button, Modal } from './ui'
import {
  logic,
  triggers,
  delays,
  timers,
  stops,
  pattern,
  patternIndex,
  blankIndex,
  changeAction,
  motion,
  grippers,
  mirror,
  patterns,
  instruction,
  type Instruction,
  type Program,
} from './program'
import { useRobot } from './runtime'
import { type Track, markers, useLibrary } from './model'

const columns = {
  trigger: 'Trigger',
  action: 'Action',
  brake: 'Break',
  delay: 'Delay',
  left: 'Left',
  right: 'Right',
  fan: 'Fan',
  gripper: 'Gripper',
  speedA: 'Speed A',
  timerA: 'Timer A',
  speedB: 'Speed B',
  timerB: 'Timer B',
  line: 'Line',
  slot: 'Slot',
  cal: 'CAL',
}
const keys = Object.keys(columns) as (keyof typeof columns)[]
const options = {
  trigger: triggers,
  delayUnit: delays,
  unitA: timers,
  unitB: timers,
  modeB: ['LOCK', 'FREE'],
  action: motion,
  logic,
  gripper: grippers,
  line: ['BLACK', 'WHITE'],
  follow: ['CENTER', 'LEFT', 'RIGHT'],
}
const sizes = {
  brake: [0, 99],
  delay: [0, 9999],
  left: [-255, 255],
  right: [-255, 255],
  fan: [0, 9],
  speedA: [0, 255],
  timerA: [0, 99999],
  speedB: [0, 255],
  timerB: [0, 99999],
  jump: [0, 150],
  jumpPlan: [0, 99],
  slot: [1, 5],
  cal: [0, 4],
  threshold: [0, 4095],
}
function maskText(mask: number) {
  return mask.toString(2).padStart(14, '0').replaceAll('0', '_').replaceAll('1', '■')
}
function RowEditor({
  row,
  index,
  save,
  close,
}: {
  row: Instruction
  index: number
  save: (r: Instruction) => void
  close: () => void
}) {
  const [draft, set] = useState(row)
  const [error, fail] = useState(false)
  function choice(key: keyof typeof options, label: string) {
    return (
      <label key={key}>
        {label}
        <select
          value={draft[key]}
          onChange={(e) =>
            set({
              ...draft,
              ...(key === 'action'
                ? changeAction(e.target.value as Instruction['action'])
                : { [key]: e.target.value }),
            })
          }
        >
          {options[key].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
    )
  }
  function numeric(key: keyof typeof sizes, label: string) {
    return (
      <label key={key}>
        {label}
        <input
          type="number"
          min={sizes[key][0]}
          max={sizes[key][1]}
          value={Number.isNaN(draft[key]) ? '' : draft[key]}
          onChange={(e) => set({ ...draft, [key]: e.target.valueAsNumber })}
        />
      </label>
    )
  }
  return (
    <Modal title={'Edit indeks ' + String(index).padStart(3, '0')} close={close}>
      <form
        className="idx-editor"
        onSubmit={(e) => {
          e.preventDefault()
          const parsed = instruction.safeParse(draft)
          if (!parsed.success) return fail(true)
          save(parsed.data)
          close()
        }}
      >
        {choice('trigger', 'Trigger')}
        {choice('action', 'Action')}
        {draft.action === 'JUMP TO' && (
          <>
            {numeric('jumpPlan', 'Plan tujuan (0 = aktif)')}
            {numeric('jump', 'Indeks tujuan')}
          </>
        )}
        {draft.trigger.startsWith('A') && numeric('threshold', 'Ambang ADC (simulasi)')}
        {draft.trigger === 'If Line Sensor' && (
          <>
            {choice('logic', 'Logika')}
            <label>
              Pola sensor
              <select
                value={patternIndex(draft)}
                onChange={(e) => set({ ...draft, ...pattern(Number(e.target.value)) })}
              >
                <option value={-1} disabled>
                  Kustom
                </option>
                {patterns.map((m, i) => (
                  <option key={i} value={i}>
                    {i} · {maskText(m)} {pattern(i).logic}
                  </option>
                ))}
              </select>
            </label>
            <div className="col-span-2">
              S14 kiri → S1 kanan
              <div className="signals">
                {Array.from({ length: 14 }, (_, i) => (
                  <button
                    type="button"
                    key={i}
                    aria-pressed={!!(draft.mask & (1 << (13 - i)))}
                    onClick={() => set({ ...draft, mask: draft.mask ^ (1 << (13 - i)) })}
                  >
                    {14 - i}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
        {numeric('brake', 'Brake (ms)')}
        {numeric('fan', 'Fan (s)')}
        {numeric('left', 'Left')}
        {numeric('right', 'Right')}
        {numeric('delay', 'Delay')}
        {choice('delayUnit', 'Satuan Delay')}
        {numeric('speedA', 'Speed A')}
        {numeric('speedB', 'Speed B')}
        {numeric('timerA', 'Timer A')}
        {choice('unitA', 'Satuan A')}
        {numeric('timerB', 'Timer B')}
        {choice('unitB', 'Satuan B')}
        {choice('modeB', 'Mode B')}
        {numeric('slot', 'Slot kontrol (1–5)')}
        {numeric('cal', 'CAL (0–4)')}
        <small className="muted">
          Timer A/B · 1 angka = 2 ms. Delay · 1 angka = 1 ms. encL dan encR · jarak roda dalam mm.
        </small>
        {choice('gripper', 'Gripper')}
        {choice('line', 'Line')}
        {choice('follow', 'Follow')}
        {error && <p className="col-span-2 text-rose-400">Periksa nilai setiap kolom.</p>}
        <div className="flex gap-2 flex-wrap col-span-2">
          <Button type="button" size="sm" variant="outline" onClick={() => set(mirror(draft))}>
            Mirror
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => set(blankIndex())}>
            Reset indeks
          </Button>
          <Button type="submit" size="sm" variant="blue" className="ml-auto">
            Simpan
          </Button>
        </div>
      </form>
    </Modal>
  )
}

export function IndexTable({
  track,
  program,
  change,
}: {
  track: Track
  program: Program
  change: (value: Program) => void
}) {
  const grid = useRef<HTMLDivElement>(null)
  function scrollColumn(column: number) {
    const scroller = grid.current
    const heads = scroller?.querySelectorAll('th')
    if (scroller && heads)
      scroller.scrollLeft = column === 0 ? 0 : heads[column].offsetLeft - heads[0].offsetWidth
  }
  const [edit, setEdit] = useState<number | null>(null)
  const save = useLibrary((s) => s.save)
  const [cell, focusCell] = useState<string>()
  const plan = track.plans[track.selectedPlan]
  const origin = useRobot((s) => s.origin)
  const index = useRobot((s) => s.sim.index)
  const [copy, copyRow] = useState<Instruction>()
  function patch(index: number, row: Instruction) {
    const rows = [...program.rows]
    rows[index] = row
    change({ ...program, rows })
  }
  function field(i: number, k: keyof typeof columns) {
    const row = program.rows[i]
    const name = columns[k] + ' i' + i
    const value = row[k]
    const onBlur = () => focusCell(undefined)
    if (cell === name && typeof value === 'number' && k in sizes) {
      const [min, max] = sizes[k as keyof typeof sizes]
      return (
        <input
          autoFocus
          aria-label={name}
          type="number"
          min={min}
          max={max}
          defaultValue={value}
          onFocus={(e) => e.target.select()}
          onClick={(e) => e.stopPropagation()}
          onBlur={(e) => {
            if (e.target.value && e.target.validity.valid && e.target.valueAsNumber !== value)
              patch(i, { ...row, [k]: e.target.valueAsNumber })
            onBlur()
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
            if (e.key === 'Escape') {
              e.currentTarget.value = String(value)
              e.currentTarget.blur()
            }
          }}
        />
      )
    }
    if (cell === name && k in options) {
      return (
        <select
          autoFocus
          aria-label={name}
          value={value}
          onBlur={onBlur}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => {
            const v = e.target.value
            patch(i, { ...row, ...(k === 'action' ? changeAction(v as Instruction['action']) : { [k]: v }) })
            onBlur()
          }}
        >
          {options[k as keyof typeof options].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      )
    }
    const pat = patternIndex(row)
    return (
      <button
        aria-label={name}
        onClick={(e) => {
          e.stopPropagation()
          if (k === 'trigger' || (k === 'action' && row.action === 'JUMP TO')) setEdit(i)
          else focusCell(name)
        }}
      >
        {k === 'trigger' ? (
          row.trigger === 'If Line Sensor' ? (
            <>
              <strong>{value}</strong> <span>({pat < 0 ? 'Kustom' : pat})</span>
              <br />
              <code>
                {maskText(row.mask)}
                <br />
                {row.logic}
              </code>
            </>
          ) : row.trigger === 'Motion' ? (
            <>
              <strong>Motion</strong>
              <br />
              <span className="muted">Direct not Use Sensor</span>
            </>
          ) : (
            value + ' ' + row.threshold
          )
        ) : k === 'action' && row.action === 'JUMP TO' ? (
          'JUMP TO P' + (row.jumpPlan || track.plans[track.selectedPlan].number) + ' i' + row.jump
        ) : k === 'fan' && !value ? (
          'OFF'
        ) : (
          value
        )}
      </button>
    )
  }
  function cycle(i: number, k: 'delayUnit' | 'unitA' | 'unitB' | 'follow' | 'modeB') {
    const row = program.rows[i],
      values: readonly string[] = options[k]
    const value = row[k]
    return (
      <button
        className="idx-unit"
        title={value === 'ms' && k !== 'delayUnit' ? '1 hitungan = 2 ms' : value}
        aria-label={k + ' i' + i}
        onClick={(e) => {
          e.stopPropagation()
          patch(i, { ...row, [k]: values[(values.indexOf(value) + 1) % values.length] })
        }}
      >
        {k === 'follow' ? 'FL.' + value : value === 'ms' ? 'mS' : value}
      </button>
    )
  }
  return (
    <>
      <div className="plan-settings">
        <strong>PENGATURAN PLAN</strong>
        <label>
          NAME:
          <input
            aria-label="Nama plan"
            key={plan.name}
            maxLength={80}
            defaultValue={plan.name}
            style={{ width: Math.max(12, plan.name.length * 0.86) + 'ch' }}
            onBlur={(e) => {
              const name = e.target.value.trim() || plan.name
              e.target.value = name
              if (name !== plan.name)
                save({ ...track, plans: track.plans.map((p) => (p === plan ? { ...p, name } : p)) })
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
            }}
          />
        </label>
        <label>
          STOP AT:
          <input
            type="number"
            min="0"
            max="150"
            key={program.stop}
            defaultValue={program.stop}
            onBlur={(e) => {
              if (e.target.value && e.target.validity.valid)
                change({ ...program, stop: e.target.valueAsNumber })
              else e.target.value = String(program.stop)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
            }}
          />
          /
          <select
            aria-label="Step"
            value={program.stopPhase}
            onChange={(e) => change({ ...program, stopPhase: e.target.value as Program['stopPhase'] })}
          >
            {stops.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <label>
          SELECT CP:
          <select
            value={program.selectedCp ?? 0}
            onChange={(e) => change({ ...program, selectedCp: Number(e.target.value) })}
          >
            <option value={0}>Start Position</option>
            {Array.from({ length: Math.max(9, track.checkpoints.length) }, (_, i) => (
              <option key={i} value={i + 1}>
                {track.checkpoints[i]?.name ?? 'CP ' + (i + 1)}
              </option>
            ))}
          </select>
        </label>
        <label>
          INVERSE:
          <select
            value={Number(!!program.inverse)}
            onChange={(e) => change({ ...program, inverse: e.target.value === '1' })}
          >
            <option value={0}>Normal</option>
            <option value={1}>Inverse</option>
          </select>
        </label>
        <label>
          V{' '}
          <input
            type="number"
            min={0}
            max={255}
            key={'v' + program.defaultSpeed}
            defaultValue={program.defaultSpeed ?? 80}
            onBlur={(e) => {
              if (e.target.validity.valid && e.target.value)
                change({ ...program, defaultSpeed: e.target.valueAsNumber })
              else e.target.value = String(program.defaultSpeed ?? 80)
            }}
          />
        </label>
        {origin !== 'start' && (
          <label>
            {markers(track).find((m) => m.id === origin)?.name} · Run After{' '}
            <input
              type="number"
              min={0}
              max={149}
              key={origin + program.starts[origin]}
              defaultValue={Math.max(0, (program.starts[origin] ?? 1) - 1)}
              onBlur={(e) => {
                if (e.target.validity.valid && e.target.value)
                  change({ ...program, starts: { ...program.starts, [origin]: e.target.valueAsNumber + 1 } })
              }}
            />
          </label>
        )}
        <label>
          Run Control
          <select
            disabled={track.hardware.chios === 6}
            value={track.hardware.mode}
            onChange={(e) =>
              save({
                ...track,
                hardware: { ...track.hardware, mode: e.target.value === 'PID' ? 'PID' : 'LQR' },
              })
            }
          >
            <option>LQR</option>
            <option>PID</option>
          </select>
        </label>
      </div>

      <div className="index-heading">
        <strong>Data Index ({program.rows.length}/151)</strong> <span>— klik cell untuk mengedit</span>
      </div>
      <div className="column-jumps">
        <button onClick={() => scrollColumn(0)}>Trigger</button>
        <button onClick={() => scrollColumn(2)}>Action</button>
        <button onClick={() => scrollColumn(5)}>Motor</button>
        <button onClick={() => scrollColumn(9)}>Speed A</button>
        <button onClick={() => scrollColumn(11)}>Speed B</button>
      </div>
      <div ref={grid} className="overflow-auto plan-scroll relative" tabIndex={0} aria-label="Data indeks">
        <table className="index-grid">
          <colgroup>
            {[58, 152, 89, 72, 123, 40, 82, 74, 98, 90, 192, 94, 176, 90, 72, 60, 144].map((width, i) => (
              <col key={i} style={{ width: width / 16 + 'em' }} />
            ))}
          </colgroup>
          <thead>
            <tr>
              <th>Index</th>
              {keys.map((k) => (
                <th key={k}>{k === 'slot' ? track.hardware.mode : columns[k]}</th>
              ))}
              <th>Salin</th>
            </tr>
          </thead>
          <tbody>
            {program.rows.map((row, i) => (
              <tr key={i} data-active={i === index} onClick={() => setEdit(i)}>
                <td>
                  <button aria-label={'Edit indeks ' + i}>{i}</button>
                </td>
                {keys.map((k) => (
                  <td key={k}>
                    {field(i, k)}
                    {k === 'delay' && <> {cycle(i, 'delayUnit')}</>}
                    {k === 'timerA' && (
                      <>
                        {' '}
                        {cycle(i, 'unitA')} {cycle(i, 'follow')}
                      </>
                    )}
                    {k === 'timerB' && (
                      <>
                        {' '}
                        {cycle(i, 'unitB')} {cycle(i, 'modeB')}
                      </>
                    )}
                  </td>
                ))}
                <td onClick={(e) => e.stopPropagation()}>
                  <button onClick={() => copyRow(row)}>Salin</button> ·{' '}
                  <button disabled={!copy} onClick={() => copy && patch(i, copy)}>
                    Tempel
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {edit !== null && (
        <RowEditor
          row={program.rows[edit]}
          index={edit}
          close={() => setEdit(null)}
          save={(row) => patch(edit, row)}
        />
      )}
    </>
  )
}
