// Run from the local Vite development server via tests/engine.py.
;async () => {
  const { initial, surfaceFor, advance, decodeImage } = await import('/src/engine.ts')
  const { useLibrary, selectPlan } = await import('/src/model.ts')
  const { matchesMask, newProgram, instruction, mirror, pattern, patternIndex, blankIndex } =
    await import('/src/program.ts')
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
  const bits = (v) => Array.from({ length: 14 }, (_, i) => Boolean(v & (1 << (13 - i))))
  check(matchesMask(pattern(0), bits(0x3333)) && !matchesMask(pattern(0), bits(1560)), 'preset 0')
  check(matchesMask(pattern(10), bits(33)), 'XR groups across center')
  check(matchesMask(pattern(13), bits(4096)), 'preset 13')
  const { seesLine } = await import('/src/indexed.ts')
  const turn = { left: 50, right: 150 }
  check(seesLine(turn, bits(4096), false) && !seesLine(turn, bits(2), false), 'directional search')
  const { pidTick } = await import('/src/pid.ts')
  const motion = freshMotion()
  const update = (hits) => {
    for (let j = 0; j < 3; j++) pidTick(motion, h.profiles[2], hits, 'LEFT', 80)
  }
  update([-6.5])
  check(motion.maskShift === 11, 'left branch mask')
  update([0.5])
  check(motion.error === 13, 'ignore opposite branch')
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
  program.rows[0] = instruction.parse({ left: 100, right: 100, delay: 100, delayUnit: 'encR' })
  s = initial(t)
  tick(s, 1000)
  check(s.status === 'Selesai' && Math.abs(s.odo - 100) < 1, 'encoder delay in millimeters')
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
  const sample = instruction.parse({ trigger: 'A15 >', unitA: 'encR', delayUnit: 'encL' })
  const flip = mirror(sample)
  check(flip.trigger === 'A0 >' && flip.unitA === 'encL' && flip.delayUnit === 'encR', 'mirror inputs')
  check(
    Array.from({ length: 37 }, (_, i) => patternIndex(pattern(i)) === i).every(Boolean),
    'pattern identity',
  )
  check(
    blankIndex().logic === 'EQUAL' && blankIndex().delay === 100 && blankIndex().speedB === 10,
    'unused row',
  )
  const { hardwareSchema } = await import('/src/hardware.ts')
  const hw = hardwareSchema.parse({})
  hw.profiles[2].ki = -99
  hw.profiles[2].pidDt = 1000
  check(hardwareSchema.safeParse(hw).success && hw.profiles[2].dt === 2, 'PID independent settings')
  const { drive } = await import('/src/indexed.ts')
  const local = get('zone')
  local.hardware.profiles[2].pidMax = 15
  const limited = initial(local),
    regular = initial(local)
  local.hardware.mode = 'PID'
  for (let i = 0; i < 3; i++) drive(limited, local, signals, 80, 3)
  check(limited.pidLeft === 15 && limited.pidRight === 15, 'PID clamp')
  const probe = initial(local)
  local.hardware.profiles[2].pidMax = 255
  local.hardware.throttle = 'Off'
  for (const [bits, l, r] of [
    [192, 80, 80],
    [128, -170, 255],
    [128, 66, 88],
    [256, -170, 255],
    [256, 38, 104],
    [192, 255, -170],
    [192, 80, 80],
  ]) {
    const values = Array.from({ length: 14 }, (_, j) => Boolean(bits & (1 << (13 - j))))
    const last = probe.pidLeft
    for (let i = 0; i < 2; i++) drive(probe, local, values, 80, 3)
    check(probe.pidLeft === last, 'PID holds command for dT')
    drive(probe, local, values, 80, 3)
    check(probe.pidLeft === l && probe.pidRight === r, 'PID 3 motor trace ' + bits)
  }
  check(probe.integral === 0, 'center resets integral')
  const { priorPidProgram } = await import('/src/techcupPlan.ts')
  check(priorPidProgram('red').stop === 22, 'legacy red PID preset')
  local.hardware.mode = 'LQR'
  drive(regular, local, signals, 80, 3)
  check(limited.wheelL < regular.wheelL, 'PID independent wheel limit')
  const { encode, decode } = await import('/src/backup.ts')
  for (const track of useLibrary.getState().tracks) {
    const p = track.plans.find((p) => p.number === 1).program
    check(
      p.rows.length === 151 && p.stop === 4 && p.stopPhase === 'Speed B' && p.selectedCp === 1,
      'P1 settings ' + track.id,
    )
    check(encode(p.rows[1]).join() === '1,8,0,80,30,1,110,-80,0,0,90,10,50,0,0,0,0,0,1,2,0', 'P1 index 1')
    check(
      p.rows.every((row) => encode(decode(encode(row))).join() === encode(row).join()),
      'P1 numeric conversion',
    )
  }
  const { switchChios } = await import('/src/hardware.ts')
  const { lineError } = await import('/src/pid.ts')
  const v8 = hardwareSchema.parse({})
  v8.profiles[2].ki = 17
  const v6 = switchChios(v8, 6)
  check(v6.mode === 'PID' && v6.profiles.map((p) => p.kd).join() === '20,10,10,15,20', 'Chios 6 profiles')
  check(v6.profiles[2].ki === 20 && v6.profiles[2].pidMin === -250, 'Chios 6 slot 3')
  v6.profiles[2].ki = 24
  const restored = switchChios(hardwareSchema.parse(JSON.parse(JSON.stringify(v6))), 8)
  check(
    restored.mode === 'LQR' &&
      restored.profiles[2].ki === 17 &&
      switchChios(restored, 6).profiles[2].ki === 24,
    'independent profile banks',
  )
  check(
    Array.from({ length: 14 }, (_, i) => lineError([i - 6.5], 'CENTER', 0, true)).join() ===
      '11,8,6,4,3,2,1,-1,-2,-3,-4,-6,-8,-11',
    'Chios 6 sensor map',
  )
  check(seesLine(turn, bits(8192), false, true) && !seesLine(turn, bits(8192), false), 'Chios 6 search S14')
  check(seesLine({ left: 150, right: 50 }, bits(1), false, true), 'Chios 6 search S1')
  const report = []
  for (const [id, num, mode] of [
    ['zone', 4, 'LQR'],
    ['zone', 4, 'PID'],
    ['technowars', 4, 'LQR'],
    ['technowars', 4, 'PID'],
    ...['techcup-red', 'techcup-blue'].flatMap((id) =>
      [4, 5, 6, 7, 9].map((n) => [id, n, n >= 7 ? 'PID' : 'LQR']),
    ),
  ]) {
    const original = get(id)
    const track = selectPlan(
      original,
      original.plans.findIndex((p) => p.number === num),
    )
    if (num === 9) check(track.hardware.chios === 6, 'Chios 6 race selected')
    if (num >= 6) check(track.hardware.mode === mode, 'preset controller')
    track.hardware.mode = mode
    const surf = surfaceFor(track, track.lane ? surface.preview : null)
    let state = initial(track, 'start', surf)
    state.running = true
    for (let i = 0; i < 30000 && state.running; i++) state = advance(state, surf, track, 0.001)
    if (id === 'zone')
      check(
        state.status === 'Selesai' &&
          Math.abs(state.elapsed - (mode === 'PID' ? 4.951 : 4.933)) < 0.02 &&
          Math.abs(state.pose.x - (mode === 'PID' ? 380 : 518)) < 10,
        'Zone ' + mode,
      )
    if (id === 'technowars') {
      const pg = track.plans[track.selectedPlan].program
      check(pg.stop === 8 && pg.rows[1].left === 150 && pg.rows[1].right === -180, 'P4 backup')
      check(
        mode === 'PID'
          ? state.status === 'Selesai' && state.index === 8
          : state.status === 'LOST LINE' && state.index === 4,
        'P4 backup trace ' + mode,
      )
    }
    if (num >= 6) {
      check(
        state.routeOffset === null &&
          state.status === 'Selesai' &&
          state.visited.join(',') === 'start,cp1,cp2,cp3,cp4,cp5,cp6,finish',
        id + ' ' + mode + ' race order',
      )
      check(
        Math.hypot(state.pose.x - track.finish.x, state.pose.y - track.finish.y) < 2,
        id + ' finish distance',
      )
      const pg = track.plans[track.selectedPlan].program
      pg.rows[0] = instruction.parse({ action: 'JUMP TO', jump: pg.stop })
      pg.rows[pg.stop] = instruction.parse({ timerA: 5 })
      let failed = initial(track, 'start', surf)
      failed.running = true
      for (let i = 0; i < 50 && failed.running; i++) failed = advance(failed, surf, track, 0.001)
      check(failed.status === 'Finis belum tercapai', 'exhaustion is not finish')
    } else if (track.lane)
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
