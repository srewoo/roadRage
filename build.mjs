// Builds the playable game into dist/. Everything in dist/ is generated:
//   web/    authored page, stylesheet and art  -> copied
//   src/    game modules, in load order        -> checked and joined as game.js
// Run: node build.mjs
import {cp, mkdir, readFile, rm, writeFile} from 'node:fs/promises';
import {Script} from 'node:vm';
import {createHash} from 'node:crypto';

// Load order matters: each module reads the globals of those before it.
export const modules = [
  'diagnostics', 'motorcycles', 'coast', 'london', 'world-model', 'environment',
  'scenery-shaders', 'scenery-textures', 'scenery-track', 'scenery-camera', 'scenery-gl', 'scenery-fallback', 'scenery',
  'rider-weather', 'collision-fx', 'rivals', 'traffic', 'bike-garage', 'mirrors', 'bike',
  'collision', 'race', 'engine-audio', 'bat-swing', 'gamepad', 'engine',
  'motion', 'touch', 'telemetry', 'ui'
];

const root = new URL('./', import.meta.url);
const web = new URL('web/', root), out = new URL('dist/', root);

const parts = await Promise.all(modules.map(async name => {
  const source = await readFile(new URL('src/' + name + '.js', root), 'utf8');
  new Script(source, {filename: name + '.js'}); // syntax check; nothing is run
  return '/* ' + name + '.js */\n' + source;
}));
const bundle = parts.join('\n;\n');
new Script(bundle, {filename: 'game.js'});

await rm(out, {recursive: true, force: true});
await mkdir(out, {recursive: true});
await cp(web, out, {recursive: true, filter: path => !path.endsWith('.DS_Store')});
await writeFile(new URL('game.js', out), bundle);

// A normal refresh must fetch the current gameplay code and interface styles.
const stamp = text => createHash('sha256').update(text).digest('hex').slice(0, 12);
const css = await readFile(new URL('style.css', web), 'utf8');
const source = await readFile(new URL('index.html', web), 'utf8');
const page = source
  .replace(/src="game\.js(?:\?v=[^"]*)?"/, 'src="game.js?v=' + stamp(bundle) + '"')
  .replace(/href="style\.css(?:\?v=[^"]*)?"/, 'href="style.css?v=' + stamp(css) + '"');
if (page === source) throw new Error('web/index.html must reference game.js and style.css.');
await writeFile(new URL('index.html', out), page);
console.log('Built dist/ from ' + modules.length + ' modules (' + Math.round(bundle.length / 1024) + ' KB).');
