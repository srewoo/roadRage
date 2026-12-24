'use strict';

// The simulation fixtures run silent, so nothing else executes the sound code.
// This drives the audio module against a recording Web Audio stand-in: every
// path a ride takes (unlock, beeps, impacts, the per-frame mix) must run
// without throwing, because an exception here would stop the frame loop.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = name => fs.readFileSync(path.join(__dirname, '..', 'src', name + '.js'), 'utf8');

function setup({sound = true} = {}) {
  const made = {oscillators: [], started: 0, reports: []};
  const param = () => ({value: 0, setTargetAtTime(v) { this.value = v; }, setValueAtTime(v) { this.value = v; },
    exponentialRampToValueAtTime(v) { this.value = v; }, linearRampToValueAtTime(v) { this.value = v; }, cancelScheduledValues() {}});
  const node = () => ({gain: param(), frequency: param(), Q: param(), pan: param(), delayTime: param(),
    connect() {}, disconnect() {}, start() { made.started++; }, stop() {}});
  const window = {
    AudioContext: class {
      constructor() { this.currentTime = 0; this.state = 'running'; this.sampleRate = 1000; this.destination = {}; }
      createGain() { return node(); } createBiquadFilter() { return node(); } createBufferSource() { return node(); }
      createDelay() { return node(); } createStereoPanner() { return node(); }
      createBuffer(channels, length) { const data = new Float32Array(length); return {getChannelData: () => data}; }
      createOscillator() { const n = node(); n.setPeriodicWave = wave => { n.wave = wave; }; made.oscillators.push(n); return n; }
      createPeriodicWave(real, imag) { return {real: Array.from(real), imag: Array.from(imag)}; }
    }
  };
  const context = vm.createContext({window});
  for (const name of ['motorcycles', 'engine-audio']) vm.runInContext(source(name), context, {filename: name + '.js'});
  const motorcycles = window.ApexMotorcycles, base = motorcycles.getModel('r600').physics;
  const live = {sound, model: 'r600', profile: base, blip: 0, state: {
    mode: 'racing', motorcycle: {model: 'r600'}, rpm: 9000, speed: 140, time: 12, throttle: .8, shift: 0, shelter: 0,
    camera: 'chase', weather: 'clear', wetness: 0, gripUsage: .4, lateral: .1, distance: 500, rivals: [
      {distance: 520, lateral: -.3, speed: 150, braking: false}, {distance: 470, lateral: .4, speed: 130, braking: true}],
    impact: null, crash: null, barrierContact: false, offroad: false, braking: false, tcActive: false}};
  const audio = window.ApexEngineAudio.create({live, motorcycles, baseProfile: base,
    gearing: base.gearing, redline: base.redline, report: (scope, error) => made.reports.push([scope, error])});
  return {audio, live, made};
}

let passed = 0;
function test(name, fn) { fn(); passed++; console.log('PASS ' + name); }

test('nothing sounds or throws before the rider unlocks audio', () => {
  const {audio, made} = setup();
  audio.beep(440); audio.playImpact({type: 'rail', side: 1, severity: 1}); audio.update();
  assert.equal(made.oscillators.length, 0);
});

test('unlock builds the engine voices once and a beep adds one short tone', () => {
  const {audio, made} = setup();
  audio.unlock();
  const voices = made.oscillators.length;
  assert.equal(voices, 5, 'exhaust, intake and three rival voices');
  audio.unlock();
  assert.equal(made.oscillators.length, voices);
  audio.beep(880, .2);
  assert.equal(made.oscillators.length, voices + 1);
  assert.equal(made.oscillators.at(-1).frequency.value, 880);
});

test('a direct impact (bat takedown) plays for rail and rider hits on both sides', () => {
  const {audio, made} = setup();
  audio.unlock();
  const before = made.oscillators.length;
  for (const type of ['rail', 'rider']) for (const side of [-1, 1]) audio.playImpact({type, side, severity: .7});
  assert.equal(made.oscillators.length, before + 4);
  assert.deepEqual(made.reports, []);
});

test('the per-frame mix plays each new collision impact exactly once', () => {
  const {audio, live, made} = setup();
  audio.unlock();
  const before = made.oscillators.length;
  audio.update();
  assert.equal(made.oscillators.length, before, 'no impact, no impact tone');
  live.state.impact = {id: 3, age: .05, type: 'rail', side: -1, severity: .9};
  live.state.barrierContact = true;
  audio.update(); audio.update();
  assert.equal(made.oscillators.length, before + 1);
  live.state.impact = {id: 4, age: .4, type: 'rider', side: 1, severity: .5};
  audio.update();
  assert.equal(made.oscillators.length, before + 1, 'an impact first heard late is not replayed');
  audio.reset();
  live.state.impact = {id: 4, age: .1, type: 'rider', side: 1, severity: .5};
  audio.update();
  assert.equal(made.oscillators.length, before + 2, 'a new run can reuse impact ids');
});

test('crash, rain, pause and a different motorcycle all mix without error', () => {
  const {audio, live, made} = setup();
  audio.unlock();
  const exhaust = made.oscillators[0], original = exhaust.wave;
  Object.assign(live.state, {crash: {phase: 'slide'}, weather: 'rain', wetness: .8, camera: 'cockpit', offroad: true});
  audio.update();
  live.state.crash = {phase: 'recover'};
  audio.update();
  live.state.mode = 'paused';
  audio.update();
  live.state.mode = 'racing'; live.state.crash = null; live.state.motorcycle = {model: 'st900'};
  audio.update();
  assert.notEqual(exhaust.wave, original, 'the exhaust voice follows the selected motorcycle');
});

test('with sound off nothing is built or played', () => {
  const {audio, made} = setup({sound: false});
  audio.unlock(); audio.beep(440); audio.playImpact({type: 'rail', side: 1, severity: 1}); audio.update();
  assert.equal(made.oscillators.length, 0);
});

console.log(`\n${passed} engine audio checks passed.`);
