'use strict';

// Bat takedowns on the real engine, race and collision code. A rival is pinned
// at a chosen offset from the player so each check states its geometry in
// metres: along the road (+ ahead) and across it (+ right).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = name => fs.readFileSync(path.join(__dirname, '..', 'src', name + '.js'), 'utf8');
const ROAD_HALF = 4.65, FRAME = 1 / 60;

function setup({takedowns = true} = {}) {
  let time = 0, callback = null, race = null;
  const window = new EventTarget(), document = new EventTarget();
  const store = new Map(Object.entries({
    'roadRage.course.v1': 'coast', 'roadRage.coast.weather.v1': 'clear',
    'roadRage.takedowns.v1': takedowns ? 'on' : 'off'
  }));
  const canvas = {getContext: () => new Proxy({}, {get: () => () => ({addColorStop() {}})}),
    getBoundingClientRect: () => ({width: 1280, height: 720})};
  Object.assign(window, {navigator: {getGamepads: () => []}});
  Object.assign(document, {readyState: 'complete', hidden: false, getElementById: () => canvas});
  class DetailEvent extends Event { constructor(name, options = {}) { super(name, options); this.detail = options.detail; } }
  const context = vm.createContext({window, document, CustomEvent: DetailEvent,
    performance: {now: () => time}, requestAnimationFrame: fn => { callback = fn; },
    localStorage: {getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, String(value))}});
  for (const name of ['motorcycles', 'coast', 'london', 'world-model', 'collision', 'race']) vm.runInContext(source(name), context, {filename: name + '.js'});
  window.ApexWorld = window.ApexWorldModel.create('coast');
  window.ApexWorld.draw = () => {};
  // Keep a handle on the live race so a rival can be placed precisely.
  const create = window.ApexRace.create;
  window.ApexRace.create = (...args) => (race = create(...args));
  vm.runInContext(source('engine'), context, {filename: 'engine.js'});
  const game = window.ApexGame;
  let pin = null;
  function place() {
    if (!pin) return;
    const s = game.getState(), rival = race.rivals[0];
    rival.distance = s.distance + pin.along;
    rival.lateral = s.lateral + pin.across / ROAD_HALF;
    rival.speed = s.speed;
  }
  function step(frames = 1, throttle = 1) {
    for (let i = 0; i < frames; i++) {
      place();
      game.setTouchInput({throttle});
      time += FRAME * 1000;
      const frame = callback; callback = null; frame?.(time);
    }
    return game.getState();
  }
  return {
    game, step,
    rival: () => race.rivals[0],
    pinRival(along, across) { pin = {along, across}; place(); },
    releaseRival() { pin = null; },
    // The other two riders are parked far up the road, out of every check.
    clearField() { race.rivals[1].distance += 900; race.rivals[2].distance += 1200; },
    press(code) {
      window.dispatchEvent(Object.assign(new Event('keydown', {cancelable: true}), {code}));
      window.dispatchEvent(Object.assign(new Event('keyup'), {code}));
    },
    rideUntil(predicate, seconds = 12) {
      for (let i = 0; i < seconds * 60; i++) if (predicate(step())) return game.getState();
      throw new Error('Ride never reached the expected state');
    }
  };
}

// A race under way at speed with one rival alongside at the given offset.
function riding(along, across, options) {
  const h = setup(options);
  h.game.start();
  h.clearField();
  h.pinRival(60, 0);
  h.rideUntil(s => s.mode === 'racing' && s.speed > 80);
  h.pinRival(along, across);
  h.step();
  return h;
}

let passed = 0;
function test(name, fn) { fn(); passed++; console.log('PASS ' + name); }

test('a rider alongside is knocked down when the bat arrives, not when the key is pressed', () => {
  const h = riding(0.8, 1.6);
  h.press('KeyF');
  let s = h.game.getState();
  assert.equal(s.batSwing.side, 1);
  assert.equal(s.batSwing.hit, false, 'the wind-up has not connected yet');
  assert.equal(s.takedownCount, 0);
  assert.equal(h.rival().crash, null);
  s = h.step(6);
  assert.equal(s.takedownCount, 0, '0.10 s in, the bat is still travelling');
  s = h.step(6);
  assert.equal(s.takedownCount, 1, 'contact lands 0.17 s after the press');
  assert.equal(s.batSwing.hit, true);
  assert.equal(h.rival().eliminated, true);
  assert.ok(h.rival().crash, 'the rival is down');
  assert.equal(s.takedownNotice.name, h.rival().name);
});

test('the swing follows the rival to the left', () => {
  const h = riding(-0.5, -1.7);
  h.press('KeyF');
  assert.equal(h.game.getState().batSwing.side, -1);
  assert.equal(h.step(12).takedownCount, 1);
});

test('Space swings as well as F', () => {
  const h = riding(1, 1.5);
  h.press('Space');
  assert.equal(h.step(12).takedownCount, 1);
});

test('a rival up the road or across the lane is out of reach', () => {
  for (const [along, across, why] of [[5.4, 3.7, 'the old long-range hit'], [4.5, 1.5, 'a bike length ahead'],
    [0.5, 3.2, 'two lanes over'], [-3, 1.5, 'well behind']]) {
    const h = riding(along, across);
    h.press('KeyF');
    const s = h.step(14);
    assert.equal(s.takedownCount, 0, why);
    assert.equal(h.rival().crash, null, why);
    assert.equal(s.batSwing.hit, false, why);
  }
});

test('a rival who pulls clear during the wind-up is missed', () => {
  const h = riding(0.8, 1.6);
  h.press('KeyF');
  h.step(3);
  h.pinRival(9, 1.6);
  assert.equal(h.step(12).takedownCount, 0);
  assert.equal(h.rival().crash, null);
});

test('a rival who arrives alongside during the wind-up is hit', () => {
  const h = riding(5, 1.6);
  h.press('KeyF');
  assert.equal(h.game.getState().batSwing.side, 1, 'the swing is aimed at the approaching rider');
  h.step(3);
  h.pinRival(1.5, 1.6);
  assert.equal(h.step(12).takedownCount, 1);
});

test('the bat cannot be swung on the grid, in the countdown or at walking pace', () => {
  const h = setup();
  h.press('KeyF');
  assert.equal(h.game.getState().batSwing, null, 'ready on the grid');
  h.game.start();
  h.press('KeyF');
  assert.equal(h.game.getState().batSwing, null, 'countdown');
  h.clearField();
  h.pinRival(0.8, 1.6);
  h.rideUntil(s => s.mode === 'racing', 5);
  h.step(2, 0);
  h.press('KeyF');
  const s = h.game.getState();
  assert.ok(s.speed < 25, 'still at walking pace');
  assert.equal(s.batSwing, null);
  assert.equal(h.rival().crash, null);
});

test('one swing at a time: a second press inside the cooldown is ignored', () => {
  const h = riding(0.8, 5);
  h.press('KeyF');
  h.step(20);
  h.pinRival(0.8, 1.6);
  h.press('KeyF');
  const early = h.step(14);
  assert.equal(early.takedownCount, 0, 'the first swing missed and the second was refused');
  h.step(10);
  h.press('KeyF');
  assert.equal(h.step(14).takedownCount, 1, 'after the cooldown the bat swings again');
});

test('with takedowns off the keys do nothing', () => {
  const h = riding(0.8, 1.6, {takedowns: false});
  h.press('KeyF');
  const s = h.step(14);
  assert.equal(s.batSwing, null);
  assert.equal(s.takedownCount, 0);
  assert.equal(h.rival().crash, null);
});

test('a swing with nobody near still animates and expires as a miss', () => {
  const h = riding(60, 0);
  h.press('KeyF');
  assert.ok(h.game.getState().batSwing);
  const s = h.step(30);
  assert.equal(s.batSwing, null, 'the swing ends after 0.48 s');
  assert.equal(s.takedownCount, 0);
});

console.log(`\n${passed} bat takedown checks passed.`);
