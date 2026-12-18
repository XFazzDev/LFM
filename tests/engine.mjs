// Run from the local Vite development server via tests/engine.py.
;async () => {
  const { initial, surfaceFor, advance, decodeImage } = await import('/src/engine.ts')
  const { useLibrary } = await import('/src/model.ts')
  const { matchesMask, newProgram, instruction } = await import('/src/program.ts')
  const { runIndex } = await import('/src/indexed.ts')
  const { freshMotion, odometry, gains } = await import('/src/hardware.ts')
  const get = (id) => structuredClone(useLibrary.getState().tracks.find((t) => t.id === id))
  const t = get('techcup-red')
  t.selectedPlan = 2
  const surface = surfaceFor(t, await decodeImage(t.imageDataUrl))
  const program = (t.plans[2].program = newProgram(35))
  const signals = Array(14).fill(false)
  const tick = (s, count = 1) => {
    while (count-- && s.phase !== 'Stop') runIndex(s, t, signals, surface)
  }
  let checks = 0
  function check(condition, name) {
    if (!condition) throw Error(name)
    checks++
  }
  const mask = instruction.parse({ mask: 8193, logic: 'XOR' })
  signals[0] = true
  check(!matchesMask(mask, signals), 'XR one side')
  signals[13] = true
  check(matchesMask(mask, signals), 'XR both sides')
  signals[6] = true
  check(!matchesMask({ ...mask, logic: 'EQUAL' }, signals), 'EQ extra sensor')
  signals.fill(false)
  const h = t.hardware
  const calibration = freshMotion()
  odometry(calibration, h, Math.PI * 38, Math.PI * 38)
  check(Math.round(calibration.encL) === 192 && Math.abs(calibration.odo - 119.38) < 0.01, 'PPR')
  const gains3 = gains(h.profiles[2])
  check(gains3.k === 7 && gains3.d === 27, 'LQR 3')
  program.stopPhase = 'Action'
  program.rows[0] = instruction.parse({ trigger: 'If Line Sensor', mask: 8193, brake: 5, delay: 400 })
  let s = initial(t)
  tick(s, 405)
  check(
    s.status === 'Selesai' && Math.round(s.elapsed * 1000) === 405,
    'direct i000 + Brake + Action without lost line',
  )
  program.rows[0] = instruction.parse({
    action: 'Turn LEFT',
    left: -150,
    right: 150,
    delayUnit: 'degree',
    delay: 90,
  })
  s = initial(t)
  tick(s, 1000)
  check(s.status === 'Selesai' && Math.abs(s.angle + 90) < 1, '90 degree')
  program.stopPhase = 'Speed A'
  program.rows[0] = instruction.parse({ timerA: 500 })
  s = initial(t)
  tick(s, 300)
  check(s.status === 'LOST LINE', 'lost line')
  signals[6] = signals[7] = true
  program.stop = 1
  program.rows[0] = instruction.parse({ timerA: 10, timerB: 40, modeB: 'FREE' })
  program.rows[1] = instruction.parse({ trigger: 'If Line Sensor', timerA: 10 })
  s = initial(t)
  tick(s, 150)
  check(Math.round(s.elapsed * 1000) === 42, 'FREE + debounce')
  program.rows[0].modeB = 'LOCK'
  s = initial(t)
  tick(s, 150)
  check(Math.round(s.elapsed * 1000) === 122, 'LOCK + debounce')
  program.rows[0] = instruction.parse({ line: 'WHITE', cal: 3, timerA: 10 })
  program.rows[1].mask = 192
  s = initial(t)
  tick(s, 45)
  check(s.phase === 'Trigger' && s.inverted && s.cal === 3, 'retain color and CAL')
  program.rows[0] = instruction.parse({ action: 'JUMP TO' })
  s = initial(t)
  tick(s)
  check(s.status === 'Loop JUMP', 'cyclic JUMP TO')
  program.rows[0].jumpPlan = 4
  s = initial(t)
  tick(s)
  check(s.activePlan === 3 && s.phase === 'Speed A', 'cross-plan JUMP TO')
  program.starts.cp1 = 1
  program.cpActions.cp1 = instruction.parse({ delay: 50, timerA: 0 })
  s = initial(t, 'cp1')
  tick(s, 49)
  check(s.pendingCP === 'cp1', 'CP action')
  tick(s, 30)
  check(s.index === 1 && s.status === 'Selesai' && Math.round(s.elapsed * 1000) === 72, 'CP Run After')
  const report = []
  for (const [id, num, mode] of [
    ['zone', 4, 'LQR'],
    ['zone', 4, 'PID'],
    ['technowars', 4, 'LQR'],
    ...['techcup-red', 'techcup-blue'].flatMap((id) => [4, 5].map((n) => [id, n, 'LQR'])),
  ]) {
    const track = get(id)
    track.selectedPlan = track.plans.findIndex((p) => p.number === num)
    track.hardware.mode = mode
    const surf = surfaceFor(track, track.lane ? surface.preview : null)
    let state = initial(track, 'start', surf)
    state.running = true
    for (let i = 0; i < 8000 && state.running; i++) state = advance(state, surf, track, 0.001)
    if (id === 'zone')
      check(
        state.status === 'Selesai' &&
          Math.abs(state.elapsed - 4.86) < 0.06 &&
          Math.abs(state.pose.x - 487) < 10,
        'Zone ' + mode,
      )
    if (track.lane)
      check(
        state.status === 'Selesai' &&
          (num === 4 ? Math.abs(state.odo - 100) < 1 : state.checkpoint === 'cp1'),
        id + ' P' + num,
      )
    report.push(
      [id, num, mode, state.status, state.elapsed.toFixed(3), state.checkpoint, state.odo.toFixed(2)].join(
        ' ',
      ),
    )
  }
  return [checks + ' checks passed', ...report].join('\n')
}
