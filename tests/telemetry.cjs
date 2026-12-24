'use strict';

// Ride-data import is the one place the game reads a file it did not write.
// These checks hold the boundary: only this game's keys, bounded sizes, no
// markup, and run history that stays numeric however it reached storage.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = name => fs.readFileSync(path.join(__dirname, '..', 'src', name + '.js'), 'utf8');

function setup(initial = {}) {
  const store = new Map(Object.entries(initial));
  const warnings = [];
  const window = {};
  const localStorage = {
    get length() { return store.size; },
    key: index => [...store.keys()][index] ?? null,
    getItem: key => store.get(key) ?? null,
    setItem: (key, value) => { store.set(key, String(value)); }
  };
  const context = vm.createContext({window, localStorage, document: {getElementById: () => null},
    console: {warn: (...args) => warnings.push(args)}});
  for (const name of ['diagnostics', 'telemetry']) vm.runInContext(source(name), context, {filename: name + '.js'});
  return {telemetry: window.ApexTelemetry, store, warnings};
}
const file = data => JSON.stringify({app: 'roadRage', version: 1, data});
const HISTORY = 'roadRage.history.coast.clear.r600';

let passed = 0;
function test(name, fn) { fn(); passed++; console.log('PASS ' + name); }

test('an exported file imports back unchanged', () => {
  const saved = {'roadRage.course.v1': 'london', [HISTORY]: JSON.stringify([{time: 91.2, topSpeed: 212, crashes: 0}])};
  const exported = setup(saved).telemetry.exportData();
  const target = setup();
  assert.equal(target.telemetry.importData(exported), 2);
  assert.deepEqual(Object.fromEntries(target.store), saved);
});

test('keys outside the game namespace and non-string values are ignored', () => {
  const {telemetry, store} = setup();
  const count = telemetry.importData(file({
    'roadRage.course.v1': 'coast', 'other.app.token': 'secret', 'roadRage.bad key': 'x',
    ['roadRage.' + 'k'.repeat(120)]: 'x', 'roadRage.number.v1': 42, 'roadRage.object.v1': {a: 1}
  }));
  assert.equal(count, 1);
  assert.deepEqual([...store.keys()], ['roadRage.course.v1']);
});

test('markup never reaches storage', () => {
  const {telemetry, store} = setup();
  const hostile = JSON.stringify([{time: 80, topSpeed: '<img src=x onerror=alert(1)>', crashes: 0}]);
  assert.equal(telemetry.importData(file({[HISTORY]: hostile, 'roadRage.mode.v1': '<script>1</script>'})), 0);
  assert.equal(store.size, 0);
});

test('files that are not roadRage ride data are rejected whole', () => {
  const {telemetry, store} = setup();
  // The error is raised inside the sandbox, so match it by name, not by class.
  assert.throws(() => telemetry.importData('{not json'), {name: 'SyntaxError'});
  assert.throws(() => telemetry.importData(JSON.stringify({data: {'roadRage.course.v1': 'coast'}})), /Not a roadRage/);
  assert.throws(() => telemetry.importData(JSON.stringify({app: 'roadRage', data: ['roadRage.course.v1']})), /Not a roadRage/);
  assert.throws(() => telemetry.importData(JSON.stringify({app: 'roadRage', data: null})), /Not a roadRage/);
  assert.equal(store.size, 0);
});

test('oversized files, values and entry counts are bounded', () => {
  const {telemetry, store} = setup();
  assert.throws(() => telemetry.importData(' '.repeat(2 * 1024 * 1024 + 1)), /too large/);
  const many = Object.fromEntries(Array.from({length: 601}, (_, i) => ['roadRage.k' + i, 'v']));
  assert.throws(() => telemetry.importData(file(many)), /too many/);
  assert.equal(telemetry.importData(file({'roadRage.big.v1': 'a'.repeat(200001), 'roadRage.ok.v1': 'a'.repeat(200000)})), 1);
  assert.deepEqual([...store.keys()], ['roadRage.ok.v1']);
});

test('history read from storage keeps only well-formed numeric runs', () => {
  const stored = [
    {time: 92.5, topSpeed: 208, crashes: 1},
    {time: 88.1, topSpeed: '<b>fast</b>', crashes: 0},
    {time: 'soon', topSpeed: 200},
    {time: 90, topSpeed: 201, crashes: '<i>'},
    {time: -4, topSpeed: 190},
    null, 'run', 7,
    {time: 95.75, topSpeed: 199}
  ];
  const {telemetry} = setup({[HISTORY]: JSON.stringify(stored)});
  assert.deepEqual(JSON.parse(JSON.stringify(telemetry.getHistory('coast', 'clear', 'r600'))),
    [{time: 92.5, topSpeed: 208, crashes: 1}, {time: 95.75, topSpeed: 199}]);
});

test('unreadable history yields no runs and is reported once, not thrown', () => {
  const {telemetry, warnings} = setup({[HISTORY]: '{broken'});
  assert.deepEqual(JSON.parse(JSON.stringify(telemetry.getHistory('coast', 'clear', 'r600'))), []);
  telemetry.getHistory('coast', 'clear', 'r600');
  assert.equal(warnings.length, 1);
  assert.match(warnings[0][0], /history read/);
  assert.deepEqual(JSON.parse(JSON.stringify(setup({[HISTORY]: '{"a":1}'}).telemetry.getHistory('coast', 'clear', 'r600'))), []);
});

console.log(`\n${passed} ride-data import and history checks passed.`);
