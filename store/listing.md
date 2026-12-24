# Chrome Web Store listing: RoadRage 1.1.0

Upload `roadrage-1.1.0.zip` (17 MB). Everything below is ready to paste into the developer dashboard.

## Store listing

**Name** (max 75): RoadRage

**Summary** (max 132, taken from the manifest):
Helmet-camera motorcycle road racing. Change lanes, kick rivals and race a coastal road by day or at dusk.

**Category**: Games

**Language**: English

**Description**:

Race three riders from a helmet camera on a 1.87 km road course that runs from a stone village out along the cliffs.

HOW IT PLAYS
- Arcade handling: the road has three lanes. Left and right move you one lane over. Hold the throttle, pick your gap and kick a rider who gets alongside.
- Simulation handling: full speed, with steering, braking and every line left to you.
- Single race, a three-round championship, a three-lap race or a free ride with nobody else on the road.
- Three bikes, three difficulty levels, six paint colours and four camera views.

DAY OR DUSK
- Switch the light to Dusk and the sun sets: windows glow behind their blinds, street lanterns light the road and fireflies rise over the verges.
- Chimney smoke, sea spray on the rocks and waterfalls on the cliffs.

CONTROLS
- Keyboard: W throttle, S brake, A and D change lane or steer, Space kick, O options.
- Gamepad and touch controls are built in.

PRIVATE BY DESIGN
- No account, no ads, no tracking and no network requests. The game, its textures and its sounds are all inside the extension.
- Options and best times stay in the extension's own storage on your device.

Click the toolbar icon to open the game in a tab. It needs a browser with hardware-accelerated WebGL 2.

## Graphics

| Asset | File | Size |
| --- | --- | --- |
| Store icon | `icon-128.png` | 128x128, 96 px artwork with 16 px padding |
| Screenshot 1 | `screenshots/01-start.png` | 1280x800 |
| Screenshot 2 | `screenshots/02-village-lanes.png` | 1280x800 |
| Screenshot 3 | `screenshots/03-coast.png` | 1280x800 |
| Screenshot 4 | `screenshots/04-dusk.png` | 1280x800 |
| Screenshot 5 | `screenshots/05-options.png` | 1280x800 |
| Small promo tile | `promo-small-440x280.png` | 440x280 |
| Marquee promo tile | `promo-marquee-1400x560.png` | 1400x560 |

The promo video in `brag-output/brag.mp4` can be uploaded to YouTube and linked from the listing. It shows the simulation pace, recorded before Arcade handling became the default.

## Privacy practices tab

**Single purpose**: A motorcycle road racing game that opens in a browser tab.

**Permission justification**: The extension requests no permissions and no host permissions.

**Remote code**: No. All code is packaged in the extension. The content security policy is `script-src 'self'; object-src 'self'`.

**Data usage**: Does not collect or use any user data. Tick none of the data categories, and certify all three disclosures (no sale of data, no unrelated use, no creditworthiness use).

**Privacy policy URL**: `privacy-policy.html` ships with the website build (`dist/privacy-policy.html`) and inside the extension. Deploy the site and paste `https://<your-site>/privacy-policy.html`. The store requires a public URL, not a file.

## Still needed from you

- The deployed address of `privacy-policy.html`.
- A support email or site for the listing.
- The developer account's one-time registration, if not done already.
