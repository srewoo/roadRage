# RoadRage

·[MIT license](LICENSE)

Race No. 27, No. 8 and No. 64 from a helmet camera on an original 1.87 km road course inspired by the Isle of Man TT. The rolling start puts you in the village at 223 km/h. A competitive run takes about 32 seconds.

By default the game rides in **Arcade** handling: three lanes, a top speed of about 170 km/h and a sprint of about 42 seconds. Switch Handling to Simulation in the options for the full-speed physics the rest of this page describes.

## Run locally

Use Node.js 22.20 or a compatible later release and a browser with hardware-accelerated WebGL 2. From the repository root, run

```sh
npm ci
npm run dev
```

Open [the local game](http://127.0.0.1:5188/). The game loads its assets locally and synthesizes the audio in your browser.

## Controls

| Keyboard | Action |
| --- | --- |
| Enter or Space | Start or resume |
| W or ↑ | Start and hold the throttle |
| S or ↓ | Brake |
| A / D or ← / → | Arcade: move one lane left or right, hold to keep going. Simulation: steer |
| Q / E | Simulation only: small left or right corrections at 30% steering input |
| Space or K | Kick a rider alongside |
| B | Practice the bend from the menu or retry it during practice |
| H | Show or hide the race HUD |
| Escape or P | Pause or resume |
| R | Return to the rolling start |
| C | Change the camera view |
| O | Open the options from the menu, pause or result screen |

**Gamepad** — Use the left stick or D-pad to steer, RT for throttle and LT for braking. Press B to kick, A to start, X to practice, Y to reset, Menu to pause or resume, and View to toggle the HUD. Disconnecting the active gamepad pauses the race.

**Touch** — Tap Kick, hold Gas or Brake and steer with the arrows. Slide your thumb between them for smaller corrections. Landscape orientation gives the widest view. With the HUD off, the controls still respond in the same places, including pause at the upper right.

The HUD shows your position, elapsed time and gap to the rider ahead. When you lead, it shows the gap to second place. Side chevrons warn you when another rider draws level. The browser remembers your HUD setting.

## The coast corners

After the bend the road runs through five corners. Rivals judge their speed from the road's curvature and feed the power in as the bike stands up.

| Corner | Where | What it asks |
| --- | --- | --- |
| Right kink | 1190 m | Flat out |
| Left | 1290 m | A lift, about 235 km/h |
| Right | 1430 m | Brake to about 180 km/h. The tightest of the five |
| Left | 1570 m | About 215 km/h |
| Right | 1730 m | Brake to about 190 km/h, then drive to the line |

Hold steering pressure through each one as you do in the bend, and be upright before you open the throttle fully. Boards on the seaward verge count down 100 and 50 m to the two braking corners, followed by chevrons.

## Laps

The road runs from the village to the coast and does not close. In a three-lap race, crossing the line cuts back to the village with the whole field: every gap, speed and place carries over, and the clock keeps running. A three-lap race takes about 97 seconds.

## Crashes and the live delta

In a race you can fall three times. Each fall puts you back on the road a few metres behind, barely rolling; getting back up to speed costs close to three seconds. A fourth fall ends the run, and bend practice still ends on the first. Once you have finished a race, the HUD shows how far ahead or behind your best run you are, updated every 10 m. Each bike class keeps its own best run.

## Kicking

Draw level with a rider, within a leg's reach, and kick. Both bikes move apart and lose speed, and the rider you hit rolls off the throttle for a moment. A kick at nothing costs you drive, and there is a 1.4 s pause before the next one. A rider you have kicked will shove you back once, the next time they are alongside and you have road to move into.

## Options

Press **O** on the start, pause or result screen. Choices are stored in the browser.

| Option | Choices |
| --- | --- |
| Handling | Arcade (default): three lanes, left and right change lane, a calmer pace, and the bike slows itself for corners. Simulation: full speed, and you steer, brake and hold every line yourself. Each keeps its own best times |
| Event | Single race, a three-round Championship (two sprints, then a three-lap feature) scored 25/20/16/13 in which the field gets faster each round and a retirement scores nothing, or Free ride: the whole course with no rivals, any number of falls and its own best time |
| Distance | Sprint, or 3 laps. The Championship sets its own |
| Difficulty | Easy, Normal (the tuned field, you brake for the corners) or Hard (rivals brake later and corner faster). On Easy your bike is limited to about 210 km/h and slows itself for every corner, so the throttle can stay open; the steering follows the road with less input, and the rivals are restricted a little more than you are |
| Bike | Superbike 1000, Supersport 600 (less power, quicker to turn, more grip) or Open 1100 (more power, slower to turn). Each class keeps its own best time |
| Stability | Assisted trims the throttle and brakes as the bike leans, calms the steering and eases you off the verge. Raw has no rider aids |
| Colour | Six paint finishes for your machine |
| Camera | Helmet, Helmet wide, Level horizon or Behind the screen |
| Graphics | Fast (default) draws three quarters of the pixels each way, skips the close-range fairing probes and redraws the sun shadows on alternate frames. Balanced is full sharpness with reflection probes on alternate frames and fairing probes within 22 m. Cinematic renders every probe on every frame |
| Light | Day, or Dusk: the sun has set, the sky lights the course, windows and street lanterns are lit and fireflies rise over the verges |
| Sound | On or off |

Bike, rival and event changes apply from the next grid. The rest apply at once.

## Getting through the coastal bend

Stay in the slipstream through the village. After the crest, roll off and brake just before the **100** boards. Aim for roughly 160 km/h at the first chevron. Release the brake, lean right and pick up the throttle as the bend opens. Allow space for No. 27 on the exit.

Press **B** from the start screen to practice just this section. You start at speed on the approach to the crest, with coaching cues in place of the standings.

## Simulation and rendering

- The simulation runs at 180 Hz and interpolates the bikes between physics steps for display. Each rival chooses a line, braking point and passing side. A light brush can cost speed, while a hard impact can end the race.
- The motorcycle model combines automatic shifting, drag, tyre grip, suspension travel and a ballistic jump. Steering assistance follows shallow curves and fades as lateral acceleration rises. The rider and helmet camera respond to lean, acceleration, braking and landing.
- Three.js r188 renders the course with WebGL 2, two shadow cascades, HDR lighting and custom road, water and wheel shaders. The camera pass meters exposure and separates the bikes from the scenery’s motion blur.
- Chimney smoke, spray on the sea stacks and the mist under six cliff waterfalls are camera-facing puffs whose paths depend only on the race clock, so they look the same at any frame rate. They drift on the same breeze as the flags. A few cottage rooms have a lamp on.
- Dusk removes the direct sun from every shader through one switch, cools and dims the frame with a camera grade, and raises self-lit surfaces by the inverse so lamps keep their colour. Lantern light scales the skylight already on the road. The lanterns do not light the bikes or the house fronts.
- Web Audio synthesizes four engine sounds, wind and mechanical noise.

## Chrome extension

```sh
npm run build:extension   # unpacked build in dist-extension/
npm run zip:extension     # the same build, zipped to store/roadrage-<version>.zip
```

This writes a Manifest V3 extension to `dist-extension/`. To install it, open `chrome://extensions`, turn on Developer mode, choose **Load unpacked** and select that folder. Click the RoadRage toolbar icon to open the game in a tab.

The extension requests no permissions and makes no network requests; the game, textures and sounds are all inside it. Options and best times are kept in the extension's own storage, separate from the website's. The manifest, icon and privacy statement are in `extension/`.

The version lives in both `package.json` and `extension/manifest.json`; the zip command refuses to run if they differ. The privacy policy is `public/privacy-policy.html`, which is published with the site and packaged in the extension. Store listing material is in `store/`: screenshots (1280x800), the 128 px listing icon, both promo tiles and the listing text. The textures in `public/textures/` are re-encoded copies; the originals are in `assets-source/textures/` and are not shipped.

## Development

- `npm test` runs the simulation, controls, HUD and rendering tests.
- `npm run build` creates the production site in `dist/`. Use `npm run preview` to serve it locally.
- [Frame inspection](http://127.0.0.1:5188/?test=0) is available only on the development server. Set `test` to a distance in metres. Keys 0–9 select checkpoints, [ and ] step along the route, G drives a reference run, F freezes it, H toggles measurements and Shift+H toggles the race HUD.

## License

Released under the [MIT License](LICENSE). Built with [Three.js](https://threejs.org/), using CC0 textures and HDR maps from [Poly Haven](https://polyhaven.com/).
