/* Speed traces use equal distance intervals, so two rides line up in a corner. */
window.ApexTelemetry = (() => {
  'use strict';
  const segmentMeters = 20;
  let course, length, intervals, dx;
  const $ = id => document.getElementById(id);
  const key = (stage, condition, model) => 'roadRage.telemetry.' + (stage === 'sierra' ? '' : stage + '.') + condition + '.v1' + (model === 'r600' ? '' : '.' + model);
  const historyKey = (stage, condition, model) => 'roadRage.history.' + stage + '.' + condition + '.' + model;
  let motorcycleModel, weather, mode, reference, samples, last, maxSpeed, maxLean, paved, lastBestTime;
  const report = (scope, error) => window.ApexLog?.warn(scope, error);
  // Imported files are untrusted. Only keys this game writes are accepted, and
  // every value is bounded; readers below re-validate what they load.
  const IMPORT_LIMIT = 2 * 1024 * 1024, IMPORT_KEYS = 600, IMPORT_VALUE = 200000;
  const IMPORT_KEY = /^roadRage\.[A-Za-z0-9.-]{1,80}$/;
  const within = (value, low, high) => Number.isFinite(value) && value >= low && value <= high;
  const validRun = run => Boolean(run) && typeof run === 'object' && within(run.time, 0, 86400) &&
    within(run.topSpeed, 0, 1000) && (run.crashes === undefined || within(run.crashes, 0, 9999));

  function tracePath(points) {
    return points.map(([speed], i) => (i ? 'L' : 'M') + (i * dx) + ' ' + (69 - Math.min(270, speed) * 65 / 270).toFixed(2)).join('');
  }
  function selectStage(s) {
    course = s.course;
    length = s.length;
    intervals = length / segmentMeters;
    dx = 600 / intervals;
    $('axis-middle').textContent = (length / 2000) + ' KM';
    $('axis-end').textContent = (length / 1000) + ' KM';
    $('ride-plot').setAttribute('aria-label', 'Speed and route elevation plotted against distance from zero to ' + (length / 1000) + ' kilometres');

    const world = window.ApexWorld;
    const heights = Array.from({length: intervals + 1}, (_, i) => world.elevation(i * segmentMeters));
    const band = $('shed-band');
    let first = null, end = 0, label = '';
    if (course === 'coast' && window.ApexCoast) {
      first = window.ApexCoast.bridgeStart;
      end = window.ApexCoast.bridgeEnd;
      label = 'Inlet bridge';
    } else if (course === 'sierra' && world.shelterAt) {
      for (let d = 0; d <= length; d += 4) {
        if (world.shelterAt(d) > 0) {
          if (first === null) first = Math.max(0, d - 4);
          end = Math.min(length, d + 4);
        }
      }
      label = 'Snow shed';
    }
    band.setAttribute('x', 600 * (first ?? 0) / length);
    band.setAttribute('width', first === null ? 0 : 600 * (end - first) / length);
    band.querySelector('title').textContent = first === null ? '' : label + ' · ' + (first / 1000) + '–' + (end / 1000) + ' km';
    const low = Math.min(...heights), high = Math.max(...heights);
    const ridge = heights.map((h, i) => 'L' + i * dx + ' ' + (58 - 26 * (h - low) / Math.max(1, high - low)).toFixed(2));
    $('profile-path').setAttribute('d', 'M0 70' + ridge.join('') + 'L600 70Z');
  }
  function loadReference(s) {
    reference = null;
    try {
      const value = JSON.parse(localStorage.getItem(key(s.course, s.weather, s.motorcycle?.model || 'r600')));
      if (value && value.time === s.best && Array.isArray(value.points) && value.points.length === intervals + 1 &&
          value.points.every(p => Array.isArray(p) && (p.length === 2 || p.length === 4) && p.every((n, idx) => Number.isFinite(n) && (idx >= 2 || n >= 0)))) {
        reference = value.points;
      }
    } catch (error) {
      // Private browsing can disable local storage.
      report('telemetry read', error);
    }
    $('best-trace').setAttribute('d', reference ? tracePath(reference) : '');
    $('trace-pb-key').hidden = !reference;
    lastBestTime = s.best;
  }
  function saveHistoryEntry(stage, condition, model, entry) {
    try {
      const k = historyKey(stage, condition, model);
      const list = JSON.parse(localStorage.getItem(k) || '[]');
      const next = Array.isArray(list) ? list.filter(validRun) : [];
      next.push(entry);
      next.sort((a, b) => a.time - b.time);
      localStorage.setItem(k, JSON.stringify(next.slice(0, 5)));
    } catch (error) { report('history write', error); }
  }
  function getHistory(stage, condition, model = 'r600') {
    try {
      const list = JSON.parse(localStorage.getItem(historyKey(stage, condition, model)) || '[]');
      return Array.isArray(list) ? list.filter(validRun) : [];
    } catch (error) { report('history read', error); return []; }
  }
  function exportData() {
    const data = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && (k.startsWith('roadRage.') || k.startsWith('apex-run.'))) {
          data[k] = localStorage.getItem(k);
        }
      }
    } catch (error) { report('export read', error); }
    return JSON.stringify({ app: 'roadRage', version: 1, exportedAt: new Date().toISOString(), data }, null, 2);
  }
  function importData(raw) {
    if (typeof raw !== 'string' || raw.length > IMPORT_LIMIT) throw new Error('Ride data file is too large.');
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.app !== 'roadRage' || !parsed.data || typeof parsed.data !== 'object' || Array.isArray(parsed.data)) {
      throw new Error('Not a roadRage ride data file.');
    }
    const entries = Object.entries(parsed.data);
    if (entries.length > IMPORT_KEYS) throw new Error('Ride data file has too many entries.');
    // Saved values are plain tokens or JSON; markup never belongs in either.
    const accepted = entries.filter(([k, v]) => IMPORT_KEY.test(k) && typeof v === 'string' &&
      v.length <= IMPORT_VALUE && !/[<>]/.test(v));
    for (const [k, v] of accepted) localStorage.setItem(k, v);
    return accepted.length;
  }
  function reset(s) {
    samples = [[0,0]];
    last = {distance:0,time:0,speed:0,offroad:false,lateral:0.4,leanAngle:0};
    maxSpeed = 0;
    maxLean = 0;
    paved = 0;
    $('speed-trace').setAttribute('d','');
    $('trace-position').setAttribute('x1',0);
    $('trace-position').setAttribute('x2',0);
    $('top-speed').textContent = $('max-lean').textContent = '—';
    $('finish-speed').textContent = $('finish-lean').textContent = $('finish-clean').textContent = '—';
    loadReference(s);
  }
  function update(s) {
    const model = s.motorcycle?.model || 'r600';
    const modelChanged = motorcycleModel !== model;
    const stageChanged = course !== s.course || length !== s.length;
    if (stageChanged) selectStage(s);
    if (modelChanged || stageChanged || weather !== s.weather || !samples || (s.mode === 'ready' && mode !== 'ready') ||
        (s.mode === 'countdown' && mode !== 'countdown')) reset(s);
    if (s.mode === 'ready' && lastBestTime !== s.best) loadReference(s);
    const firstFinish = s.mode === 'finished' && mode !== 'finished';
    motorcycleModel = model;
    weather = s.weather;
    mode = s.mode;
    const delta = $('pace-delta');
    if (s.mode !== 'racing' && !firstFinish) {
      if (s.mode !== 'paused') delta.hidden = true;
      return;
    }
    maxSpeed = Math.max(maxSpeed, s.speed);
    if (!s.crash) maxLean = Math.max(maxLean, Math.abs(s.leanAngle));
    const travel = Math.max(0,s.distance - last.distance);
    paved += travel * (Number(!last.offroad) + Number(!s.offroad)) * .5;
    let added = false;
    while (samples.length <= intervals && samples.length * segmentMeters <= s.distance && travel > 0) {
      const t = (samples.length * segmentMeters - last.distance) / travel;
      samples.push([Math.round(last.speed + (s.speed-last.speed)*t), +(last.time + (s.time-last.time)*t).toFixed(3)]);
      added = true;
    }
    if (added) $('speed-trace').setAttribute('d', tracePath(samples));
    const cursor = (600 * s.distance / length).toFixed(2);
    $('trace-position').setAttribute('x1',cursor);
    $('trace-position').setAttribute('x2',cursor);
    $('top-speed').textContent = Math.round(maxSpeed);
    $('max-lean').textContent = Math.round(maxLean);
    delta.hidden = !(reference && s.distance > 2 && !firstFinish);
    if (!delta.hidden) {
      const i = Math.min(intervals-1,Math.floor(s.distance/segmentMeters));
      const f = s.distance/segmentMeters-i;
      const diff = s.time - (reference[i][1] + (reference[i+1][1]-reference[i][1])*f);
      delta.textContent = (diff < 0 ? '−' : '+') + Math.abs(diff).toFixed(2) + '  vs PB';
      delta.classList.toggle('ahead',diff<0);
    }
    if (firstFinish && !s.eliminated && !s.timedOut) {
      const cleanPct = Math.min(100, paved / length * 100);
      $('finish-speed').textContent = Math.round(maxSpeed) + ' km/h';
      $('finish-lean').textContent = Math.round(maxLean) + '°';
      $('finish-clean').textContent = cleanPct.toFixed(1) + '%';
      if (s.distance >= s.length - 1) {
        saveHistoryEntry(course, weather, motorcycleModel, {
          time: +s.time.toFixed(3),
          topSpeed: Math.round(maxSpeed),
          maxLean: Math.round(maxLean),
          clean: +cleanPct.toFixed(1),
          crashes: s.crashCount || 0,
          date: new Date().toISOString().slice(0, 10)
        });
      }
      if (s.isRecord && samples.length === intervals + 1) {
        try { localStorage.setItem(key(course, weather, motorcycleModel), JSON.stringify({time:s.time,points:samples})); } catch (error) { report('telemetry write', error); }
      }
    }
    last = {distance:s.distance,time:s.time,speed:s.speed,offroad:s.offroad,lateral:s.lateral,leanAngle:s.leanAngle};
  }
  return {update, getHistory, exportData, importData};
})();
