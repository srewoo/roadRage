(() => {
  'use strict';

  // Native hosts drive the same simulation explicitly; browser ownership remains
  // unchanged when this adapter is absent. No DOM shims or duplicate physics.
  const host = window.ApexHost;
  const storage = host?.storage || {
    getItem:key => localStorage.getItem(key),
    setItem:(key,value) => localStorage.setItem(key,value)
  };
  const now = () => host?.now ? host.now() : performance.now();
  const emit = (name, detail) => host ? host.emit?.(name, detail) :
    window.dispatchEvent(new CustomEvent(name, {detail}));
  // Storage and device failures never stop a ride, but they are reported once
  // so a lost save or a silent controller can be diagnosed.
  const report = window.ApexLog?.warn || ((scope, error) => {
    if (typeof console !== 'undefined') console.warn('[roadRage] ' + scope, error);
  });
  function save(key, value) {
    try { storage.setItem(key, value); } catch (error) { report('storage write ' + key, error); }
  }

  const LENGTHS = { coast: 4800, sierra: 4000, london: 6000 };
  const REDLINE = 14100;
  const SHIFT_INTERVAL = 0.42;
  const GRAVITY = 9.81;
  const MAX_LEAN = 51;
  const DEG = Math.PI / 180;
  const RECORD_KEYS = {
    sierra: { clear: 'roadRage.sierra-pass.4000m.v2', rain: 'roadRage.sierra-pass.4000m.rain.v3' },
    coast: { clear: 'roadRage.cape-meridian.4800m.clear.v1', rain: 'roadRage.cape-meridian.4800m.rain.v1' },
    london: { clear: 'roadRage.a3-london.6000m.clear.v1', rain: 'roadRage.a3-london.6000m.rain.v1' }
  };
  const COURSE_KEY = 'roadRage.course.v1';
  const WEATHER_KEYS = { sierra: 'roadRage.weather.v3', coast: 'roadRage.coast.weather.v1', london: 'roadRage.london.weather.v1' };
  const TRANSMISSION_KEY = 'roadRage.transmission.v3';
  const CAMERA_KEY = 'roadRage.camera.v1';
  const SOUND_KEY = 'roadRage.audio.v1';
  const MOTORCYCLE_KEY = 'roadRage.motorcycle.v1';
  const MODE_KEY = 'roadRage.mode.v1';
  const AI_KEY = 'roadRage.ai.v1';
  const TUNING_KEY = 'roadRage.tuning.v1';
  const DYNAMIC_WEATHER_KEY = 'roadRage.weather.dynamic.v1';
  const CONTROLS_KEY = 'roadRage.controls.v1';
  const CHAMPIONSHIP_KEY = 'roadRage.championship.v1';
  const TAKEDOWNS_KEY = 'roadRage.takedowns.v1';
  const TRAFFIC_KEY = 'roadRage.traffic.v1';
  const GAME_MODES = ['standard', 'knockout', 'checkpoint', 'clean', 'sector'];
  const AI_LEVELS = ['rookie', 'club', 'pro'];
  const TUNING_IDS = ['balanced', 'topSpeed', 'agile'];
  const DEFAULT_KEY_ACTIONS = {
    ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
    ArrowUp: 'throttle', KeyW: 'throttle', ArrowDown: 'brake', KeyS: 'brake'
  };
  const CHAMP_POINTS = [0, 10, 6, 4, 2];
  // Bat takedowns. Distances are metres from the player's bike: an arm and a
  // bat reach a rider alongside, not one a bike length up the road. `aim` is
  // the wider box used only to choose which side to swing.
  const BAT = {
    duration: 0.48, contact: 0.17, cooldown: 0.6, minSpeed: 25, inline: 0.45,
    reach: { ahead: 2.8, behind: 1.8, side: 2.4 },
    aim: { ahead: 7, behind: 3, side: 3.6 }
  };
  function migrateGet(k) {
    const val = storage.getItem(k);
    if (val != null) return val;
    if (k.startsWith('roadRage.')) {
      const legacy = storage.getItem('apex-run.' + k.slice('roadRage.'.length));
      if (legacy != null) {
        save(k, legacy);
        return legacy;
      }
    }
    return null;
  }
  const motionPreference=window.matchMedia?.('(prefers-reduced-motion: reduce)');
  let reducedMotion=motionPreference?.matches??false;
  motionPreference?.addEventListener('change',event=>{reducedMotion=event.matches;});
  // Road speed in km/h at redline and maximum wheel thrust in m/s² for each gear.
  const gearing = [97, 132, 162, 191, 222, 254];
  const wheelThrust = [10.5, 8.1, 7.0, 5.75, 4.95, 4.25];
  // Standalone engine fixtures can still ride the original R600 without the
  // optional garage catalogue. The released game loads motorcycles.js first.
  const baseProfile = window.ApexMotorcycles?.getModel('r600').physics || {
    redline:REDLINE,idleRpm:1300,launchRpm:3700,gearing,wheelThrust,
    upshiftRpm:13250,downshiftRpm:6600,brakingDownshiftRpm:7200,
    torqueBase:.56,torquePeak:.44,engineBraking:1,limiterRange:440,
    agility:1,stability:2.2,brakeForce:12.2,aeroDrag:.00072,
    loadTransfer:.375,springRate:185,springDamping:16,
    firing:[0,270,450,540],exhaustTone:1,intakeTone:1,exhaustGain:1,intakeGain:1
  };
  const legacyConfig = () => ({model:'r600',paint:'vermilion',accent:'ivory',wheels:'graphite',livery:'solid',number:27});
  const motorcycles = window.ApexMotorcycles || {
    models:[{id:'r600',physics:baseProfile}],defaultConfig:legacyConfig,
    normalize:legacyConfig,getModel:()=>({id:'r600',physics:baseProfile}),key:()=> 'r600'
  };
  const recordKey = (route,condition,model) => RECORD_KEYS[route][condition] + (model === 'r600' ? '' : '.' + model);
  const limit = (v, low, high) => Math.max(low, Math.min(high, v));
  const follow = (value, target, rate, dt) => value + (target - value) * (1 - Math.exp(-rate * dt));
  const keyActions = { ...DEFAULT_KEY_ACTIONS };
  const keyboard = new Set();
  const touch = new Set();
  const touchInput = { steer: 0, throttle: 0, brake: 0 };
  const blockedKeys = new Set();

  const records = Object.fromEntries(motorcycles.models.map(model => [model.id,
    Object.fromEntries(Object.keys(LENGTHS).map(route => [route,{clear:null,rain:null}]))]));
  const weatherByCourse = { sierra: 'rain', coast: 'clear', london: 'clear' };
  let course = 'coast', race = null, collisions = null;
  let sound = true;
  let camera = 'chase', gearbox = 'auto';
  let gameMode = 'standard', aiDifficulty = 'club', tuning = 'balanced', dynamicWeather = false, takedowns = false, trafficEnabled = false, traffic = null;
  let controlPrefs = { deadzone: 0.12, sensitivity: 1.0, shiftUp: 'KeyE', shiftDown: 'KeyQ', cameraKey: 'KeyC' };
  let championship = { active: false, stage: 0, points: 0, totalTime: 0, results: [] };
  let menuOpen = false;
  let motorcycle = motorcycles.defaultConfig();
  try { motorcycle = motorcycles.normalize(JSON.parse(migrateGet(MOTORCYCLE_KEY))); } catch (error) { report('saved motorcycle', error); }
  let profile = motorcycles.tunePhysics ? motorcycles.tunePhysics(motorcycles.getModel(motorcycle.model).physics, tuning) : motorcycles.getModel(motorcycle.model).physics;
  try {
    camera = migrateGet(CAMERA_KEY) === 'cockpit' ? 'cockpit' : 'chase';
    const savedCourse = migrateGet(COURSE_KEY);
    if (Object.hasOwn(LENGTHS,savedCourse)) course = savedCourse;
    for (const route of Object.keys(LENGTHS)) {
      const savedWeather = migrateGet(WEATHER_KEYS[route]);
      if (savedWeather === 'clear' || savedWeather === 'rain') weatherByCourse[route] = savedWeather;
    }
    gearbox = migrateGet(TRANSMISSION_KEY) === 'manual' ? 'manual' : 'auto';
    sound = migrateGet(SOUND_KEY) !== 'off';
    const savedMode = migrateGet(MODE_KEY);
    if (GAME_MODES.includes(savedMode)) gameMode = savedMode;
    const savedAi = migrateGet(AI_KEY);
    if (AI_LEVELS.includes(savedAi)) aiDifficulty = savedAi;
    const savedTuning = migrateGet(TUNING_KEY);
    if (TUNING_IDS.includes(savedTuning)) tuning = savedTuning;
    dynamicWeather = migrateGet(DYNAMIC_WEATHER_KEY) === 'on';
    takedowns = migrateGet(TAKEDOWNS_KEY) === 'on';
    trafficEnabled = migrateGet(TRAFFIC_KEY) === 'on';
    const savedControls = JSON.parse(migrateGet(CONTROLS_KEY) || 'null');
    if (savedControls && typeof savedControls === 'object') {
      if (Number.isFinite(savedControls.deadzone)) controlPrefs.deadzone = limit(savedControls.deadzone, 0.04, 0.35);
      if (Number.isFinite(savedControls.sensitivity)) controlPrefs.sensitivity = limit(savedControls.sensitivity, 0.6, 1.5);
      if (typeof savedControls.shiftUp === 'string' && savedControls.shiftUp) controlPrefs.shiftUp = savedControls.shiftUp;
      if (typeof savedControls.shiftDown === 'string' && savedControls.shiftDown) controlPrefs.shiftDown = savedControls.shiftDown;
      if (typeof savedControls.cameraKey === 'string' && savedControls.cameraKey) controlPrefs.cameraKey = savedControls.cameraKey;
    }
    const savedChamp = JSON.parse(migrateGet(CHAMPIONSHIP_KEY) || 'null');
    if (savedChamp && typeof savedChamp === 'object' && Array.isArray(savedChamp.results)) {
      championship = savedChamp;
    }
  } catch (error) {
    // Racing also works without browser storage.
    report('saved preferences', error);
  }
  let weather = weatherByCourse[course];
  window.ApexWorld?.selectCourse?.(course);
  for (const model of motorcycles.models) {
    for (const [route, keys] of Object.entries(RECORD_KEYS)) {
      for (const condition of Object.keys(keys)) {
        const key = recordKey(route,condition,model.id);
        try {
          const saved = JSON.parse(migrateGet(key));
          if (saved && Number.isFinite(saved.time) && saved.time > 0 &&
              Array.isArray(saved.splits) && saved.splits.length === 3 &&
              saved.splits.every(value => Number.isFinite(value) && value > 0)) {
            records[model.id][route][condition] = saved;
          }
        } catch (error) {
          // Other course records still load if one is unavailable.
          report('saved record ' + key, error);
        }
      }
    }
  }

  function newRun() {
    const base = motorcycles.getModel(motorcycle.model).physics;
    profile = motorcycles.tunePhysics ? motorcycles.tunePhysics(base, tuning) : base;
    const record = records[motorcycle.model][course][weather];
    const baseLength = LENGTHS[course];
    const length = gameMode === 'sector' ? Math.round(baseLength / 3) : baseLength;
    collisions=window.ApexCollision.create();
    race = course === 'coast' || course === 'london' ? window.ApexRace.create(length, collisions, aiDifficulty) : null;
    traffic = trafficEnabled && window.ApexTraffic ? window.ApexTraffic.create(length) : null;
    if (trafficEnabled) window.ApexTraffic?.requestArt?.();
    const initialCheckpoint = gameMode === 'checkpoint' ? (course === 'sierra' ? 36 : 40) : null;
    return {
      mode: 'ready', countdown: 3, speed: 0, gear: 1, distance: 0,
      impact:null, crash:null, crashCount:0, recovering:false,
      course, length, rivals: race?.rivals ?? [], racePosition: race ? 4 : null, time: 0, sector: 1, track: 0, splits: [null, null, null],
      best: gameMode === 'sector' ? null : (record?.time ?? null), bestSplits: record?.splits.slice() ?? [null, null, null],
      sound, camera, weather, weatherTime: 0, transmission: gearbox,
      gameMode, aiDifficulty, tuning, dynamicWeather,
      controls: { ...controlPrefs }, championship: { ...championship, results: championship.results.slice() },
      checkpointTime: initialCheckpoint, drafting: 0, perfectStart: false,
      takedowns, takedownCount: 0, takedownNotice: null, batSwing: null,
      trafficEnabled, traffic: traffic?.vehicles ?? [],
      eliminated: false, timedOut: false, eliminatedEvent: null, cleanSuccess: false, lastSplitDelta: null,
      motorcycle: {...motorcycle}, redline: profile.redline, idleRpm: profile.idleRpm,
      wetness: !dynamicWeather && weather === 'rain' ? (window.ApexWorld?.surfaceWetness?.(0, 0.40) ?? 0.5) : 0,
      shelter: 0, slip: 0, tcActive: false, absActive: false, frontLoad: 0.52, suspension: 0,
      offroad: false, barrierContact: false, lean: 0, lateral: 0.40, braking: false, isRecord: false,
      leanAngle: 0, rpm: profile.idleRpm, accel: 0, pitch: 0, heave: 0, shift: 0, clutch: 0, throttle: 0,
      brake: 0, lateralVelocity: 0, curvature: 0, grade: 0, gripUsage: 0
    };
  }

  let state = newRun();
  let pausedMode = null;
  let countdownRemaining = 3;
  let lastSplitTime = 0;
  let previousFrame = null;
  let scheduled = false;
  let lastUpdate = -Infinity;
  let canvas, ctx, width = 0, height = 0, pixelRatio = 1;
  let springVelocity = 0, blip = 0;
  let launchBonusTimer = 0, shiftLightGear = 0, batCooldown = 0;
  const pad = { id: '', armed: false, steer: 0, gas: 0, brake: 0, up: false, down: false };
  let rollRate = 0, shiftRemaining = 0, shiftDuration = 0.19, shiftLock = 0;

  function vibrate(pattern) {
    try { if (!host?.manual && typeof navigator?.vibrate === 'function') navigator.vibrate(pattern); } catch { /* Haptics are optional; a refusal changes nothing in the ride. */ }
  }

  function getState() {
    return { ...state, menuOpen, motorcycle: {...state.motorcycle}, splits: state.splits.slice(), bestSplits: state.bestSplits.slice(),
      controls: { ...controlPrefs }, championship: { ...championship, results: championship.results.slice() },
      impact:state.impact?{...state.impact}:null,crash:state.crash?{...state.crash}:null,
      rivals: state.rivals.map(rider => ({ ...rider,impact:rider.impact?{...rider.impact}:null,crash:rider.crash?{...rider.crash}:null })), classification: race?.classification(state) ?? [] };
  }

  function publish() {
    emit('apex:update', getState());
  }

  // Sound is a browser concern. Native hosts and bare fixtures run silent, so
  // the simulation reads nothing back from it.
  const silent = {unlock() {}, beep() {}, playImpact() {}, update() {}, reset() {}};
  const audio = (!host?.manual && window.ApexEngineAudio?.create({
    live: {get sound() { return sound; }, get state() { return state; }, get profile() { return profile; },
      get blip() { return blip; }, get model() { return motorcycle.model; }},
    motorcycles, baseProfile, gearing, redline: REDLINE, report
  })) || silent;
  const unlockAudio = () => audio.unlock(), updateMotor = () => audio.update();
  const beep = (pitch, duration) => audio.beep(pitch, duration);
  const playImpact = hit => audio.playImpact(hit);

  function active(action) {
    if (touch.has(action)) return true;
    for (const key of keyboard) if (keyActions[key] === action) return true;
    return false;
  }

  function resetTouchInput(reason) {
    touch.clear();
    Object.assign(touchInput, { steer: 0, throttle: 0, brake: 0 });
    emit('apex:input-reset', {reason});
  }

  function clearInputs(reason = 'reset') {
    keyboard.clear();
    resetTouchInput(reason);
    Object.assign(pad, { armed: false, steer: 0, gas: 0, brake: 0, up: false, down: false });
    state.braking = false;
  }

  function setMenuOpen(open) {
    const next = Boolean(open);
    if (next === menuOpen) return menuOpen;
    menuOpen = next;
    for (const key of keyboard) blockedKeys.add(key);
    clearInputs('menu');
    // UI owns menu visibility and simulation pause. Publishing here would
    // feed its visibility update back into itself.
    return menuOpen;
  }

  function queueFrame() {
    if (!host?.manual && !scheduled && canvas) {
      scheduled = true;
      requestAnimationFrame(frame);
    }
  }

  function resetRun() {
    clearInputs();
    state = newRun();
    rollRate = shiftRemaining = shiftLock = springVelocity = blip = launchBonusTimer = shiftLightGear = batCooldown = 0;
    audio.reset();
    blockedKeys.clear();
    countdownRemaining = 3;
    lastSplitTime = 0;
    pausedMode = null;
    previousFrame = now();
    lastUpdate = -Infinity;
  }

  function returnToGrid() {
    resetRun();
    updateMotor();
    publish();
    queueFrame();
    return true;
  }

  function setCourse(route) {
    if (!['ready', 'finished'].includes(state.mode) || !Object.hasOwn(LENGTHS, route)) return false;
    if (course === route) return true;
    course = route;
    weather = weatherByCourse[route];
    window.ApexWorld?.selectCourse?.(route);
    save(COURSE_KEY, route);
    return returnToGrid();
  }

  function setWeather(condition) {
    if (!['ready', 'finished'].includes(state.mode) || !['rain', 'clear'].includes(condition)) return false;
    if (weather === condition) return true;
    weather = condition;
    weatherByCourse[course] = condition;
    save(WEATHER_KEYS[course], condition);
    return returnToGrid();
  }

  function setTransmission(mode) {
    if (!['ready', 'finished'].includes(state.mode) || !['auto', 'manual'].includes(mode)) return false;
    if (gearbox === mode) return true;
    gearbox = mode;
    save(TRANSMISSION_KEY, mode);
    return returnToGrid();
  }

  function setMotorcycle(patch) {
    if (!['ready','finished'].includes(state.mode) || !patch || typeof patch !== 'object' || Array.isArray(patch)) return false;
    const next = motorcycles.normalize({...motorcycle,...patch});
    if (motorcycles.key(next) === motorcycles.key(motorcycle)) return true;
    motorcycle = next;
    save(MOTORCYCLE_KEY,JSON.stringify(motorcycle));
    return returnToGrid();
  }

  function setGameMode(nextMode) {
    if (!['ready', 'finished'].includes(state.mode) || !GAME_MODES.includes(nextMode)) return false;
    if (gameMode === nextMode) return true;
    gameMode = nextMode;
    save(MODE_KEY, gameMode);
    return returnToGrid();
  }

  function setAiDifficulty(level) {
    if (!['ready', 'finished'].includes(state.mode) || !AI_LEVELS.includes(level)) return false;
    if (aiDifficulty === level) return true;
    aiDifficulty = level;
    save(AI_KEY, aiDifficulty);
    return returnToGrid();
  }

  function setTuning(id) {
    if (!['ready', 'finished'].includes(state.mode) || !TUNING_IDS.includes(id)) return false;
    if (tuning === id) return true;
    tuning = id;
    save(TUNING_KEY, tuning);
    return returnToGrid();
  }

  function setDynamicWeather(enabled) {
    if (!['ready', 'finished'].includes(state.mode)) return false;
    const next = Boolean(enabled);
    if (dynamicWeather === next) return true;
    dynamicWeather = next;
    save(DYNAMIC_WEATHER_KEY, dynamicWeather ? 'on' : 'off');
    return returnToGrid();
  }

  function setTraffic(enabled) {
    if (!['ready', 'finished'].includes(state.mode)) return false;
    const next = Boolean(enabled);
    if (trafficEnabled === next) return true;
    trafficEnabled = next;
    save(TRAFFIC_KEY, trafficEnabled ? 'on' : 'off');
    return returnToGrid();
  }

  function setTakedowns(enabled) {
    if (!['ready', 'finished'].includes(state.mode)) return false;
    const next = Boolean(enabled);
    if (takedowns === next) return true;
    takedowns = next;
    save(TAKEDOWNS_KEY, takedowns ? 'on' : 'off');
    return returnToGrid();
  }

  // Nearest rival inside a box around the player, in metres. side 0 accepts
  // either flank; otherwise the rival must be on that flank or dead ahead.
  function batTarget(side, zone) {
    const halfWidth = window.ApexWorld?.roadHalf || 4.65;
    let target = null, bestRange = Infinity;
    for (const rival of state.rivals) {
      if (rival.eliminated || rival.finishTime != null || rival.crash) continue;
      const along = rival.distance - state.distance;
      const across = (rival.lateral - state.lateral) * halfWidth;
      if (along < -zone.behind || along > zone.ahead || Math.abs(across) > zone.side) continue;
      if (side && across * side < -BAT.inline) continue;
      const range = Math.hypot(along, across);
      if (range < bestRange) { bestRange = range; target = rival; }
    }
    return target;
  }

  // Pressing swing commits to a side and starts the wind-up. The blow lands
  // when the bat arrives, so the rider has to be alongside at that moment.
  function swingBat(preferredSide = 0) {
    if (!takedowns || !race || menuOpen || state.mode !== 'racing' || state.crash || batCooldown > 0) return false;
    if (state.speed < BAT.minSpeed) return false;
    batCooldown = BAT.cooldown;
    const aimed = batTarget(0, BAT.aim);
    const side = aimed ? (aimed.lateral >= state.lateral ? 1 : -1)
      : (preferredSide || (active('left') ? -1 : 1));
    state.batSwing = { side, age: 0, duration: BAT.duration, contact: BAT.contact, landed: false, hit: false };
    beep(310, 0.08);
    publish();
    queueFrame();
    return true;
  }

  function landBat() {
    const swing = state.batSwing;
    swing.landed = true;
    const target = state.crash ? null : batTarget(swing.side, BAT.reach);
    if (!target) return;
    swing.hit = true;
    const targetVz = Math.max(8, target.speed / 3.6 * 0.92);
    const knockVx = swing.side * 6.4;
    if (collisions?.knockout) {
      collisions.knockout(target, swing.side, knockVx, targetVz);
    } else {
      target.eliminated = true;
      target.crashCount = (target.crashCount || 0) + 1;
      target.crash = { phase: 'fall', age: 0, side: swing.side, roll: 0, progress: 0, recoveryLeft: 0 };
      target.lateralVelocity = knockVx;
    }
    state.takedownCount = (state.takedownCount || 0) + 1;
    state.takedownNotice = { name: target.name, until: state.time + 2.4 };
    playImpact({ type: 'rail', side: swing.side, severity: 1 });
    vibrate([30, 20, 90]);
    publish();
  }

  function setControls(patch) {
    if (!patch || typeof patch !== 'object') return false;
    if (Number.isFinite(patch.deadzone)) controlPrefs.deadzone = limit(patch.deadzone, 0.04, 0.35);
    if (Number.isFinite(patch.sensitivity)) controlPrefs.sensitivity = limit(patch.sensitivity, 0.6, 1.5);
    if (typeof patch.shiftUp === 'string' && patch.shiftUp) controlPrefs.shiftUp = patch.shiftUp;
    if (typeof patch.shiftDown === 'string' && patch.shiftDown) controlPrefs.shiftDown = patch.shiftDown;
    if (typeof patch.cameraKey === 'string' && patch.cameraKey) controlPrefs.cameraKey = patch.cameraKey;
    state.controls = { ...controlPrefs };
    save(CONTROLS_KEY, JSON.stringify(controlPrefs));
    publish();
    return true;
  }

  function saveChampionship() {
    save(CHAMPIONSHIP_KEY, JSON.stringify(championship));
  }

  function startChampionship() {
    if (!['ready', 'finished'].includes(state.mode)) return false;
    championship = { active: true, stage: 0, points: 0, totalTime: 0, results: [] };
    saveChampionship();
    course = 'sierra';
    weather = weatherByCourse[course];
    window.ApexWorld?.selectCourse?.(course);
    save(COURSE_KEY, course);
    return returnToGrid();
  }

  function resetChampionship() {
    championship = { active: false, stage: 0, points: 0, totalTime: 0, results: [] };
    saveChampionship();
    state.championship = { ...championship, results: [] };
    publish();
    return true;
  }

  function restart() {
    unlockAudio();
    resetRun();
    state.mode = 'countdown';
    updateMotor();
    beep(440);
    publish();
    queueFrame();
  }

  function start() {
    if (state.mode === 'ready' || state.mode === 'finished') restart();
    else if (state.mode === 'paused') togglePause();
  }

  function togglePause() {
    if (state.mode === 'paused') {
      unlockAudio();
      state.mode = pausedMode;
      pausedMode = null;
      previousFrame = now();
    } else if (state.mode === 'racing' || state.mode === 'countdown') {
      pausedMode = state.mode;
      state.mode = 'paused';
      clearInputs('pause');
    } else {
      return;
    }
    updateMotor();
    publish();
    queueFrame();
  }

  function toggleSound() {
    sound = !sound;
    state.sound = sound;
    save(SOUND_KEY, sound ? 'on' : 'off');
    if (sound) unlockAudio();
    updateMotor();
    if (sound) beep(660, 0.07);
    publish();
  }

  function cycleCamera() {
    camera = camera === 'chase' ? 'cockpit' : 'chase';
    state.camera = camera;
    save(CAMERA_KEY, camera);
    updateMotor();
    publish();
    queueFrame();
    return camera;
  }

  function setTouch(action, pressed) {
    if (!['throttle', 'brake', 'left', 'right'].includes(action)) return;
    if (pressed && !menuOpen && !state.crash && (state.mode === 'racing' || state.mode === 'countdown')) touch.add(action);
    else touch.delete(action);
  }

  function setTouchInput(input = {}) {
    const enabled = !menuOpen && !state.crash && (state.mode === 'racing' || state.mode === 'countdown');
    const amount = (key, low = 0) => enabled && Number.isFinite(input?.[key]) ? limit(input[key], low, 1) : 0;
    touchInput.steer = amount('steer', -1);
    touchInput.brake = amount('brake');
    touchInput.throttle = touchInput.brake > 0.05 ? 0 : amount('throttle');
    return enabled;
  }

  function finish(reason = null) {
    state.mode = 'finished';
    state.braking = false;
    state.eliminated = reason === 'eliminated';
    state.timedOut = reason === 'timeout';
    state.cleanSuccess = !state.eliminated && !state.timedOut && state.crashCount === 0;
    const model = state.motorcycle.model;
    const canRecord = !state.eliminated && !state.timedOut && gameMode !== 'sector' && state.distance >= state.length - 1;
    const previous = records[model][course][weather];
    state.isRecord = canRecord && (!previous || state.time < previous.time);
    if (state.isRecord) {
      const record = { time: state.time, splits: state.splits.slice() };
      records[model][course][weather] = record;
      state.best = record.time;
      state.bestSplits = record.splits.slice();
      save(recordKey(course,weather,model), JSON.stringify(record));
    }
    if (championship.active && !state.eliminated && !state.timedOut) {
      const order = ['sierra', 'coast', 'london'];
      const pos = race ? (state.racePosition || 4) : (state.cleanSuccess ? 1 : 2);
      const pts = CHAMP_POINTS[pos] || 2;
      championship.results.push({ course, position: pos, points: pts, time: +state.time.toFixed(3) });
      championship.points += pts;
      championship.totalTime = +(championship.totalTime + state.time).toFixed(3);
      if (championship.stage < order.length - 1) {
        championship.stage += 1;
      } else {
        championship.active = false;
      }
      saveChampionship();
      state.championship = { ...championship, results: championship.results.slice() };
    }
    clearInputs('finish');
    updateMotor();
    beep(state.eliminated || state.timedOut ? 260 : 1046, 0.32);
    publish();
  }

  function changeGear(direction) {
    const next = state.gear + direction;
    if (shiftLock > 0 || next < 1 || next > 6) return false;
    const nextRpm = state.speed / profile.gearing[next - 1] * profile.redline;
    if (direction < 0 && nextRpm > profile.redline * 0.97) return false;
    state.gear = next;
    shiftDuration = direction > 0 ? 0.16 : 0.22;
    shiftRemaining = shiftDuration;
    shiftLock = SHIFT_INTERVAL;
    state.shift = 1;
    if (direction < 0) blip = limit((nextRpm - state.rpm) / 2600, 0.22, 1);
    shiftLightGear = 0;
    vibrate(14);
    return true;
  }

  function shiftGear(direction) {
    if (menuOpen || state.mode !== 'racing' || state.crash || gearbox !== 'manual' || (direction !== 1 && direction !== -1)) return false;
    if (!changeGear(direction)) return false;
    publish();
    return true;
  }

  function transmission(dt) {
    shiftLock = Math.max(0, shiftLock - dt);
    shiftRemaining = Math.max(0, shiftRemaining - dt);
    blip = Math.max(0, blip - dt * 6);
    const wheelRpm = state.speed / profile.gearing[state.gear - 1] * profile.redline;
    if (gearbox === 'auto' && shiftLock === 0) {
      if (wheelRpm > profile.upshiftRpm) changeGear(1);
      else if (wheelRpm < (state.brake > 0.3 ? profile.brakingDownshiftRpm : profile.downshiftRpm)) changeGear(-1);
    }
    state.shift = shiftRemaining / shiftDuration;
    // The rider pulls, holds through the torque cut, then feeds the lever out.
    // The accepted shift's lockout doubles as its simulation-time clock.
    const shiftAge = SHIFT_INTERVAL - shiftLock;
    const releaseTime = SHIFT_INTERVAL - shiftDuration - 0.045;
    const pull = Math.min(1, shiftAge / 0.075, shiftLock / releaseTime);
    state.clutch = pull * pull * (3 - 2 * pull);
    const coupledRpm = state.speed / profile.gearing[state.gear - 1] * profile.redline;
    const clutchRpm = profile.idleRpm + state.throttle * profile.launchRpm;
    const target = Math.max(clutchRpm, coupledRpm + blip * 190);
    state.rpm = follow(state.rpm, limit(target, profile.idleRpm, profile.redline), blip > 0 ? 20 : 13, dt);
    if (gearbox === 'manual' && state.gear < 6 && state.rpm >= profile.upshiftRpm && shiftLightGear !== state.gear) {
      shiftLightGear = state.gear;
      beep(980, 0.045);
    }
  }

  function pollPad() {
    window.ApexGamepad?.poll(pad, controlPrefs, menuOpen, shiftGear);
  }

  function completeStep(start, dt, world) {
    const oldDistance=start.z;
    const wasDown=Boolean(state.crash);
    state.time+=dt;
    if(race) state.racePosition=race.advance(state,start,dt,world);
    else collisions.resolve([state],[start],dt,world,state.length);
    if(traffic) traffic.advance(state,dt,world,collisions);
    if(!wasDown && state.crash) { resetTouchInput('crash'); vibrate([40, 30, 80]); }
    state.offroad=Math.abs(state.lateral)>1;
    state.shelter=limit(world?.shelterAt?.(state.distance)??0,0,1);
    if (gameMode === 'checkpoint' && state.checkpointTime != null) {
      state.checkpointTime = Math.max(0, state.checkpointTime - dt);
      if (state.checkpointTime <= 0) {
        finish('timeout');
        return;
      }
    }
    const traveled=state.distance-oldDistance;
    const boundary=state.sector===3?state.length:state.sector*state.length/3;
    if(state.distance>=boundary && traveled>0) {
      const crossingTime=state.time-dt*(state.distance-boundary)/traveled;
      state.splits[state.sector-1]=crossingTime-lastSplitTime;
      lastSplitTime=crossingTime;
      if (state.bestSplits[state.sector - 1] != null) {
        state.lastSplitDelta = +(state.splits[state.sector - 1] - state.bestSplits[state.sector - 1]).toFixed(2);
      } else {
        state.lastSplitDelta = null;
      }
      if(state.sector===3) {
        state.time=crossingTime;
        state.distance=state.length;
        if(race){race.finishAt(crossingTime);state.racePosition=race.position(state);}
        finish();
      } else {
        if (gameMode === 'checkpoint' && state.checkpointTime != null) {
          state.checkpointTime += (course === 'sierra' ? 28 : 32);
        }
        if (gameMode === 'knockout' && race) {
          const out = race.eliminateLast(state);
          if (out) {
            state.eliminatedEvent = out.name;
            if (out.isPlayer) {
              finish('eliminated');
              return;
            }
          }
        }
        state.sector++;beep(740,.11);publish();
      }
    }
  }

  function ride(dt) {
    const world=window.ApexWorld;
    const start=collisions.capture(state,world);
    collisions.tick(state,dt);
    if(collisions.moveDown(state,dt,world)) {
      if(collisions.tookRecovery(state)){
        for(const key of keyboard)blockedKeys.add(key);
        clearInputs('recovery');
        state.throttle=state.brake=0;
        state.braking=false;
        rollRate=shiftRemaining=shiftLock=0;
      }
      completeStep(start,dt,world);
      return;
    }
    const brake = active('brake') ? 1 : Math.max(pad.brake, touchInput.brake);
    const throttle = active('throttle') ? 1 : Math.max(pad.gas, touchInput.throttle);
    state.throttle = follow(state.throttle, brake > 0.05 ? 0 : throttle, 12, dt);
    state.brake = follow(state.brake, brake, 11, dt);
    state.braking = state.brake > 0.15;
    transmission(dt);

    const v = state.speed / 3.6;
    const curve = world?.curvature ? world.curvature(state.distance) : (world?.roadCurve(state.distance) || 0) / 151;
    state.curvature = curve;
    const halfWidth = world?.roadHalf || 4.65;
    const offroad = Math.abs(state.lateral) > 1;
    const dynamicFactor = dynamicWeather ? limit((state.distance / state.length - 0.35) / 0.30, 0, 1) : 1;
    const rain = dynamicWeather ? dynamicFactor > 0.01 : weather === 'rain';
    state.wetness = rain ? limit((window.ApexWorld?.surfaceWetness?.(state.distance, state.lateral) ?? 0.5) * dynamicFactor, 0, 1) : 0;
    const patch = Math.max(0, (state.wetness - 0.67) / 0.33) * Math.min(1, v / 46);
    const roadGrip = rain ? 1.055 - 0.30 * state.wetness - 0.14 * patch : 1.26;
    const grip = GRAVITY * (offroad ? (rain ? 0.52 : 0.65) : roadGrip);
    const keySteer = Number(active('right')) - Number(active('left'));
    const steer = limit((keySteer || (Math.abs(touchInput.steer) > Math.abs(pad.steer) ? touchInput.steer : pad.steer)) * (keySteer ? 1 : controlPrefs.sensitivity), -1, 1);

    // Roll inertia slows direction changes at high speed. A brief opposite
    // contact-patch impulse initiates the bank, as countersteering does on a bike.
    const maxBank = Math.min(MAX_LEAN, 7 + v * 2.85);
    const rollTarget = steer * maxBank * (offroad ? 0.74 : 1);
    const agility = (6.6 - 1.75 * Math.min(1, v / 65)) * profile.agility;
    rollRate += ((rollTarget - state.leanAngle) * agility * agility - 1.84 * agility * rollRate) * dt;
    state.leanAngle = limit(state.leanAngle + rollRate * dt, -MAX_LEAN, MAX_LEAN);
    state.lean = state.leanAngle / MAX_LEAN;

    const rev = state.rpm / profile.redline;
    const torque = profile.torqueBase + profile.torquePeak * Math.sin(limit((rev - 0.09) / 1.18, 0, 1) * Math.PI);
    const engaged = state.shift > 0 ? 1 - Math.pow(Math.sin(Math.PI * state.shift), 0.45) : 1;
    const limiter = limit((profile.redline - state.rpm) / profile.limiterRange, 0, 1);
    const drive = profile.wheelThrust[state.gear - 1] * torque * state.throttle * engaged * limiter;
    const engineBrake = (0.36 + 2.1 * rev) * (1 - state.throttle) * engaged * Math.min(1, v / 3) * profile.engineBraking;
    const requestedForce = drive - engineBrake - state.brake * profile.brakeForce;
    // The rear tyre alone supplies drive. Weight transfer under acceleration
    // increases its contact load. ABS apportions braking across both tyres.
    const rearCapacity = grip * (1 - state.frontLoad);
    const longitudinalDemand = rain ? limit(requestedForce, -grip, rearCapacity) : requestedForce;
    const lateralDemand = GRAVITY * Math.tan(state.leanAngle * DEG) * Math.min(1, v / 4);
    // A shared tyre friction circle trades braking/drive for cornering reserve.
    const demand = Math.hypot(longitudinalDemand, lateralDemand);
    const traction = Math.min(1, grip / Math.max(0.001, demand));
    state.gripUsage = Math.min(1, demand / grip);
    const deliveredForce = longitudinalDemand * traction;
    const wheelSlip = Math.abs(requestedForce - deliveredForce) / Math.max(1, Math.abs(requestedForce));
    const lateralSlip = Math.abs(lateralDemand) * (1 - traction) / grip;
    state.slip = follow(state.slip, limit(Math.max(wheelSlip, lateralSlip), 0, 1), 14, dt);
    state.tcActive = state.throttle > 0.18 && requestedForce > 1 && wheelSlip > 0.085;
    state.absActive = state.brake > 0.18 && v > 1.6 && wheelSlip > 0.045;
    const cornerForce = lateralDemand * traction;
    // Slipstream / drafting behind a close rival ahead reduces aero drag up to 28%.
    let draft = 0;
    if (race && v > 15) {
      for (const rival of state.rivals) {
        if (rival.finishTime != null || rival.eliminated || rival.crash) continue;
        const gap = rival.distance - state.distance;
        const side = Math.abs(rival.lateral - state.lateral);
        if (gap > 3 && gap < 26 && side < 0.34) {
          draft = Math.max(draft, (1 - gap / 26) * (1 - side / 0.34));
        }
      }
    }
    state.drafting = draft;
    const aero = profile.aeroDrag * (1 - 0.28 * draft) * v * v;
    const gravelDrag = rain ? Math.min(1, v / 5) + 0.0065 * v * v : 2.15 + 0.0080 * v * v;
    const rolling = offroad ? gravelDrag : 0.19 + state.wetness * (0.07 + 0.00014 * v * v);
    state.grade = world?.grade ? world.grade(state.distance) : 0;
    const hill = GRAVITY * state.grade / Math.hypot(1, state.grade);
    const launchBoost = launchBonusTimer > 0 ? 1.8 * (launchBonusTimer / 1.4) : 0;
    if (launchBonusTimer > 0) launchBonusTimer = Math.max(0, launchBonusTimer - dt);
    const acceleration = deliveredForce + launchBoost - aero - rolling - hill;
    const newV = Math.max(0, v + acceleration * dt);
    const meters = (v + newV) * dt * 0.5;
    const traveled = meters;
    const movingTime = dt;

    // In the road frame, the bend moves sideways at v²/r. The relaxation term
    // models directional stability and makes a released steering key recoverable.
    const counter = limit(rollRate / 100, -1, 1) * Math.min(1, v / 10) * 1.05;
    const excess = cornerForce - v * v * curve - counter;
    const damping = offroad ? 2.8 : profile.stability;
    state.lateralVelocity = follow(state.lateralVelocity, excess / damping, damping, movingTime);
    state.lateralVelocity *= Math.min(1, newV / 1.4);
    const nextLine = state.lateral + state.lateralVelocity * movingTime / halfWidth;
    state.lateral=nextLine;
    state.speed=newV*3.6;
    state.accel=newV>0?acceleration:0;
    state.offroad = Math.abs(state.lateral) > 1;
    // 0.54 m centre-of-mass height over a 1.44 m wheelbase. A damped
    // fork spring delays chassis pitch while the tyre loads transfer.
    const targetLoad = limit(0.52 - profile.loadTransfer * state.accel / GRAVITY, 0.12, 0.94);
    state.frontLoad = follow(state.frontLoad, targetLoad, 13, movingTime);
    const compression = limit((state.frontLoad - 0.52) / 0.40, -1, 1);
    springVelocity += ((compression - state.suspension) * profile.springRate - profile.springDamping * springVelocity) * movingTime;
    state.suspension = limit(state.suspension + springVelocity * movingTime, -1, 1);
    state.pitch = -state.suspension;
    const roughness = state.offroad ? 0.72 : 0.075;
    const ripple = Math.sin(state.distance * 0.62) * 0.55 + Math.sin(state.distance * 1.91) * 0.45;
    const impactBounce=state.impact?Math.sin(state.impact.age*44)*state.impact.severity*Math.exp(-state.impact.age*7)*(reducedMotion?.15:1):0;
    state.heave = limit(ripple * roughness * Math.min(1, v / 18) + state.shift * 0.10 + impactBounce, -1, 1);

    state.distance += traveled;
    completeStep(start,dt,world);
  }

  function advance(dt) {
    if (state.mode === 'countdown') {
      const previous = state.countdown;
      const consumed = Math.min(dt, countdownRemaining);
      countdownRemaining -= consumed;
      dt -= consumed;
      state.countdown = Math.max(1, Math.ceil(countdownRemaining));
      if (countdownRemaining <= 0) {
        state.mode = 'racing';
        if (active('throttle') || pad.gas > 0.35 || touchInput.throttle > 0.35) {
          launchBonusTimer = 1.4;
          state.perfectStart = true;
          beep(1174, 0.18);
        } else {
          beep(880, 0.24);
        }
        publish();
      } else if (state.countdown !== previous) {
        beep(440);
        publish();
      }
    }
    // Small physics steps keep cornering and split times consistent across refresh rates.
    if (batCooldown > 0) batCooldown = Math.max(0, batCooldown - dt);
    if (state.batSwing) {
      state.batSwing.age += dt;
      if (!state.batSwing.landed && state.batSwing.age >= state.batSwing.contact) landBat();
      if (state.batSwing.age >= state.batSwing.duration) state.batSwing = null;
    }
    while (state.mode === 'racing' && dt > 0.0000001) {
      const step = Math.min(dt, 1 / 60);
      ride(step);
      dt -= step;
    }
  }

  function draw() {
    if (!ctx || !width || !height) return;
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    ctx.save();
    window.ApexWorld?.draw(ctx, width, height, state);
    ctx.restore();
    if (state.trafficEnabled) {
      ctx.save();
      window.ApexTraffic?.draw?.(ctx, width, height, state);
      ctx.restore();
    }
    ctx.save();
    window.ApexBike?.draw(ctx, width, height, state);
    ctx.restore();
    if (state.batSwing) window.ApexBatSwing?.draw(ctx, width, height, state);
    ctx.save();
    window.ApexTouch?.draw?.(ctx, width, height, state);
    ctx.restore();
  }

  function frame(now) {
    scheduled = false;
    const rainyGrid = state.mode === 'ready' && state.weather === 'rain' && !document.hidden;
    if (rainyGrid && previousFrame !== null && now - previousFrame < 1000 / 28) {
      queueFrame();
      return;
    }
    const dt = previousFrame === null ? 0 : Math.min(0.25, Math.max(0, (now - previousFrame) / 1000));
    if (state.mode !== 'paused' && state.mode !== 'finished') state.weatherTime += dt;
    previousFrame = now;
    if (state.mode === 'countdown' || state.mode === 'racing') pollPad();
    advance(dt);
    draw();
    if (!rainyGrid && now - lastUpdate >= 50) {
      updateMotor();
      publish();
      lastUpdate = now;
    }
    if (rainyGrid || state.mode === 'countdown' || state.mode === 'racing') queueFrame();
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    width = rect.width;
    height = rect.height;
    pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.round(width * pixelRatio);
    const pixelHeight = Math.round(height * pixelRatio);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    queueFrame();
  }

  function onFocusLoss() {
    clearInputs('focus');
    if (state.mode === 'racing' || state.mode === 'countdown') togglePause();
  }

  function init() {
    canvas = document.getElementById('race-canvas');
    if (!canvas) return;
    ctx = canvas.getContext('2d', { alpha: false });
    if ('ResizeObserver' in window) new ResizeObserver(resize).observe(canvas);
    window.addEventListener('resize', resize);
    window.addEventListener('apex:asset', queueFrame);
    window.addEventListener('blur', onFocusLoss);
    document.addEventListener('visibilitychange', () => { if (document.hidden) onFocusLoss(); else queueFrame(); });
    window.addEventListener('keydown', event => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const editing = event.target?.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target?.tagName);
      if (!event.repeat && (event.code === 'Escape' || event.code === 'KeyP' && !editing)) {
        const nativeEscape = event.code === 'Escape' && (document.fullscreenElement || document.webkitFullscreenElement);
        if (!nativeEscape) event.preventDefault();
        const request = new CustomEvent('apex:menu-toggle', { cancelable: true, detail: { key: event.code } });
        window.dispatchEvent(request);
        if (!request.defaultPrevented && state.mode !== 'ready' && state.mode !== 'finished') togglePause();
        return;
      }
      if (menuOpen) {
        if (event.code in keyActions) blockedKeys.add(event.code);
        return;
      }
      if (editing) return;
      if (event.code in keyActions) {
        if(state.crash){blockedKeys.add(event.code);event.preventDefault();return;}
        if(blockedKeys.has(event.code))return;
        if(event.repeat && !keyboard.has(event.code))return;
        if (state.mode === 'racing' || state.mode === 'countdown') {
          event.preventDefault();
          keyboard.add(event.code);
        }
      } else if (!event.repeat && state.mode === 'racing' && gearbox === 'manual' &&
                 (event.code === controlPrefs.shiftUp || event.code === controlPrefs.shiftDown)) {
        event.preventDefault();
        shiftGear(event.code === controlPrefs.shiftUp ? 1 : -1);
      } else if (!event.repeat && state.mode === 'racing' && takedowns &&
                 (event.code === 'KeyF' || event.code === 'Space')) {
        event.preventDefault();
        swingBat();
      } else if (!event.repeat && event.code === controlPrefs.cameraKey) {
        event.preventDefault();
        cycleCamera();
      } else if (!event.repeat && event.code === 'Enter' &&
                 !event.target?.closest?.('button, a, [role="button"]')) {
        if (['ready', 'finished', 'paused'].includes(state.mode)) {
          event.preventDefault();
          start();
        }
      }
    });
    window.addEventListener('keyup', event => {keyboard.delete(event.code);blockedKeys.delete(event.code);});
    resize();
    publish();
  }

  // A native host supplies seconds and normalized input, just as the browser
  // frame/pointer adapters do. Clamp stalled frames identically on both hosts.
  function advanceForHost(dt, input = {}) {
    if (!host?.manual) throw new Error('Explicit stepping requires a manual host');
    const elapsed = Number.isFinite(dt) ? Math.min(.25, Math.max(0, dt)) : 0;
    setTouchInput(input);
    if (state.mode !== 'paused' && state.mode !== 'finished') state.weatherTime += elapsed;
    advance(elapsed);
    return getState();
  }

  window.ApexGame = { advance:advanceForHost, start, restart, togglePause, toggleSound, cycleCamera, setCourse, setWeather, setTransmission, setMotorcycle, setGameMode, setAiDifficulty, setTuning, setDynamicWeather, setTakedowns, setTraffic, swingBat, setControls, startChampionship, resetChampionship, shiftGear, returnToGrid, setTouch, setTouchInput, setMenuOpen, getState };
  if (!host?.manual) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
    else init();
  }
})();
