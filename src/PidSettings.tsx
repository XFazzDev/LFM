import { useState } from 'react'
import { factoryProfiles, type Profile } from './hardware'
import { useLibrary, type Track } from './model'
import { useRobot } from './runtime'
import { Button } from './ui'

const fields = [
  ['kp', 'Kp', 0, 255],
  ['ki', 'Ki', -99, 99],
  ['kd', 'Kd', 0, 255],
  ['pidDt', 'dT (ms)', 1, 1000],
  ['pidMax', 'Max Speed', 0, 255],
  ['pidMin', 'Min Speed', -255, 0],
] as const

export function PidSettings({ track }: { track: Track }) {
  const [slot, select] = useState(2)
  const save = useLibrary((s) => s.save)
  const running = useRobot((s) => s.sim.running)
  const h = track.hardware
  const current = h.profiles[slot]
  function patch(values: Partial<Profile>) {
    const profiles = h.profiles.map((p, i) => (i === slot ? { ...p, ...values } : p))
    save({ ...track, hardware: { ...h, profiles } })
  }
  return (
    <fieldset disabled={running} className="idx-settings flex flex-wrap items-end gap-2 p-3">
      <legend className="px-1 font-bold">PID Setting · Chios {h.chios === 6 ? '6.4.7' : '8.5.2'}</legend>
      <label>
        PID NUM
        <select className="block" value={slot} onChange={(e) => select(Number(e.target.value))}>
          {h.profiles.map((_, i) => (
            <option key={i} value={i}>
              {i + 1}
            </option>
          ))}
        </select>
      </label>
      {fields.map(([key, label, min, max]) => (
        <label key={key}>
          {label}
          <input
            className="block"
            type="number"
            key={slot + '-' + current[key]}
            defaultValue={current[key]}
            min={min}
            max={max}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
              if (e.key === 'Escape') {
                e.currentTarget.value = String(current[key])
                e.currentTarget.blur()
              }
            }}
            onBlur={(e) => {
              const input = e.target
              if (!input.value || !input.validity.valid) input.value = String(current[key])
              else if (input.valueAsNumber !== current[key]) patch({ [key]: input.valueAsNumber })
            }}
          />
        </label>
      ))}
      <Button
        size="sm"
        variant="outline"
        onClick={() => {
          const factory = factoryProfiles(h.chios)[slot]
          patch(Object.fromEntries(fields.map(([k]) => [k, factory[k]])))
        }}
      >
        Reset slot {slot + 1}
      </Button>
      <span className="muted basis-full">
        Pilih nomor PID per indeks di kolom PID. Setelan berlaku untuk seluruh plan di lintasan ini.
      </span>
    </fieldset>
  )
}
