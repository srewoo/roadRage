<h1 align="center">roadRage</h1>

<p align="center">
  <strong>The open road awaits.</strong><br>
  A motorcycle racing Chrome extension through mountain passes, coastal roads, and the capital.
</p>

<p align="center">
  <a href="#courses">Courses</a>
  &nbsp;·&nbsp; <a href="#game-modes">Game modes</a>
  &nbsp;·&nbsp; <a href="#controls">Controls</a>
  &nbsp;·&nbsp; <a href="#privacy">Privacy</a>
</p>

![roadRage cockpit view on Sierra Pass, with mountain scenery, rear-view mirrors, and the race HUD](docs/images/race.webp)

<p align="center"><sub>Sierra Pass · Cockpit camera · The road ahead is yours.</sub></p>

## Find your line

Install **roadRage** from the Chrome Web Store, open it from your browser toolbar, and race instantly — no sign-in or external account required.

## Courses

Chase a personal best on Sierra Pass, or line up against three riders on Cape Meridian and A3 London.

| Course | Setting | Distance | Event |
| --- | --- | --- | --- |
| **Sierra Pass** | Sierra Nevada mountains | 4.00 km | Solo time trial |
| **Cape Meridian** | Pacific coast | 4.80 km | Road race |
| **A3 London** | A fictional, condensed closed course approaching London | 6.00 km | Road race |

## Game modes

- **Standard** — Solo time trial on Sierra Pass, or a four-bike road race on Cape Meridian and A3 London.
- **Knockout** — Last place is eliminated at each sector checkpoint until one rider remains.
- **Checkpoint** — Beat a tight countdown timer; each sector awards bonus seconds.
- **Clean Run** — Finish without crashing to earn a clean-run badge.
- **Sector** — Fast one-sector sprint for quick replayable runs.
- **Championship** — Chain all three courses (`Sierra Pass → Cape Meridian → A3 London`) with persistent series points.

## Features

- **Your motorcycle.** Choose the **Apex R600**, **RR1000**, or **ST900**, each with its own engine sound and handling. Customize paint, accents, wheels, livery, race number, and tuning setup (**Balanced**, **Top Speed**, or **Agile**).
- **Your conditions.** Ride in clear weather, rain, or **dynamic rain** (dry start transitioning into rain mid-course). Switch between cockpit and chase cameras, and choose automatic or manual gears with shift-light audio cues.
- **Race craft.** Adjust AI pace (**Rookie**, **Club**, **Pro**), slipstream behind close rivals to cut drag, and nail the **Perfect Start** launch boost as the countdown hits zero.
- **Ride data & telemetry.** Review speed traces, live sector deltas, top speed, maximum lean, and a top-5 run history per course, weather, and bike. Export or import your ride data as JSON anytime.

## A look inside

<table>
  <tr>
    <td width="50%">
      <a href="docs/images/home.webp"><img src="docs/images/home.webp" alt="Ride menu with Cape Meridian selected, showing the coastal course and selected motorcycle" width="100%"></a>
    </td>
    <td width="50%">
      <a href="docs/images/garage.webp"><img src="docs/images/garage.webp" alt="Garage with a cobalt Apex RR1000 and controls for paint, accents, wheels, livery, and race number" width="100%"></a>
    </td>
  </tr>
  <tr>
    <td><strong>Choose your ride</strong><br>Pick an event, mode, and head for the starting line.</td>
    <td><strong>Make it yours</strong><br>Customize your bike and tuning in the garage before heading out.</td>
  </tr>
</table>

## Controls

| Action | Keyboard |
| --- | --- |
| Accelerate | `W` or `↑` |
| Brake | `S` or `↓` |
| Steer | `A` / `D` or `←` / `→` |
| Shift down / up in manual mode | `Q` / `E` |
| Swing the bat (with **Takedowns** on) | `F` or `Space` |
| Change camera | `C` |
| Pause or resume | `P` or `Escape` |

<details>
<summary><strong>Game controller</strong></summary>

Use the left stick to steer, the right trigger to accelerate, and the left trigger to brake. In manual mode, use the left and right shoulder buttons to shift down and up. Steering sensitivity and deadzone can be adjusted in **Controls**.

</details>

<details>
<summary><strong>Touch screen</strong></summary>

Hold one finger on the game to accelerate and move it sideways to steer. Hold a second finger to brake; lift your fingers to coast. In manual mode, move the first finger quickly up or down to change gear.

</details>

Release the driving controls after a pause or crash recovery, then apply them again.

## Privacy

All personal bests, telemetry traces, run history, garage setups, and settings are stored locally in your browser. **roadRage** does not require an account or send your ride data to any server. See the full [privacy policy](web/privacypolicy.html).

## Development

You need **Node.js 22+**. The game itself has no runtime dependencies; ESLint is the only development package.

```sh
npm ci
npm run build:extension   # builds dist/ and packages dist-extension/
npm run check             # lint, build and tests, as CI runs them
```

To try the extension, open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked**, and select `dist-extension/`. To play in a plain browser tab, serve `dist/` with any static file server.

| Path | Contents |
| --- | --- |
| `src/` | Game modules, joined in load order by `build.mjs` |
| `web/` | Authored page, stylesheet, font and art |
| `extension/` | Chrome manifest and service worker |
| `tests/` | Simulation, input, menu and import tests |
| `native/tvos/` | Apple TV prototype sharing the same simulation |
| `dist/`, `dist-extension/` | Build output; never edited by hand and not committed |

---

Licensed under the [MIT License](LICENSE).  
Typography: **Barlow Condensed** — [font license](web/assets/OFL.txt).
