# IBONARIUM — Cosmos Intelligence Hub (Static Build)

A single-page, fully static site that embeds **NASA Eyes** at the center and surrounds it with a real-time space-weather dashboard (NOAA SWPC, NASA DONKI, NASA NeoWS, NASA APOD, Launch Library 2).

No build step. No dependencies. No server. Drop the three files into any GitHub repo and enable Pages — done.

## Files

```
ibonarium-github/
├── index.html       # Page structure (top bar + 3-panel grid + status bar)
├── styles.css       # IBONARIUM dark theme (gold + neon-green accents)
├── app.js           # Live data fetching + NASA Eyes iframe switcher
├── .nojekyll        # Bypasses Jekyll so all files are served as-is
└── README.md        # This file
```

## Features

### Center — NASA Eyes (full embed)
An iframe runs the official NASA Eyes visualization. Switch between five Eyes apps from the top of the center panel:
- **SOLAR SYSTEM** — Eyes on the Solar System (default)
- **EARTH** — Eyes on the Earth
- **MARS** — Eyes on Mars
- **ASTEROIDS** — Eyes on Asteroids
- **DSN** — Deep Space Network live tracking

The top-nav tabs (COSMOS / EARTH / MARS / ASTEROIDS / DSN / EVENTS) switch Eyes apps in sync.

### Left panel — Solar Intelligence (real-time NOAA SWPC)
- Kp Index, Solar Wind speed, IMF Bz (live from ACE/DSCOVR)
- GOES X-Ray Flux (with M/X class detection)
- F10.7, Proton Flux, Active Regions, Sunspots
- CME Detector, Solar Flares (24h), Aurora Forecast
- DST / AE geomagnetic indices

Each metric has a status pill + 24-sample sparkline.

### Right panel — Events & News
- **NASA DONKI** — solar flares, CMEs, coronal holes, magnetic events
- **NASA NeoWS** — near-Earth objects approaching in next 7 days (with PHA flag)
- **NASA APOD** — Astronomy Picture of the Day
- **Launch Library 2** — upcoming orbital launches worldwide

### Top bar
- IBONARIUM logo + COSMOS INTELLIGENCE HUB tagline
- LIVE indicator + live UTC clock (per-second)
- Quick links to NOAA SWPC and NASA Eyes (opens in new tab)

### Status bar
- System status, metric/event counts, current Eyes app, refresh interval

## Deployment to GitHub Pages

### Method 1: Drag-and-drop (fastest)

1. Create a new GitHub repository (e.g. `ibonarium`)
2. Upload all four files (`index.html`, `styles.css`, `app.js`, `.nojekyll`) to the repo root
3. Go to **Settings → Pages**
4. Under **Build and deployment → Source**, choose **Deploy from a branch**
5. Select branch `main` and folder `/ (root)`
6. Click **Save**
7. Wait 1–2 minutes — your site will be live at `https://<your-username>.github.io/<repo-name>/`

### Method 2: Git clone + push

```bash
git clone https://github.com/<your-username>/ibonarium.git
cd ibonarium
# Copy the four files from ibonarium-github/ into this folder
git add .
git commit -m "Initial IBONARIUM deployment"
git push origin main
```
Then enable Pages as in step 3–6 above.

### Method 3: Use as user/organization root site

If you want the site at `https://<your-username>.github.io/` (no `/repo-name/` suffix):

1. Create a repo named exactly `<your-username>.github.io` (must match your GitHub username)
2. Upload the four files to the repo root
3. Pages will be auto-enabled at the root URL

## Optional: Add your own NASA API key

Without a key, the app uses `DEMO_KEY` which is rate-limited:
- 30 requests per hour per IP
- 50 requests per day per IP

This is usually fine for personal use. If you hit the limit:

1. Get a free key at https://api.nasa.gov/ (sign-up takes 1 minute)
2. Edit `app.js` line 11:
   ```js
   const NASA_KEY = window.IBONARIUM_NASA_KEY || "DEMO_KEY";
   ```
   Change to:
   ```js
   const NASA_KEY = "your_key_here";
   ```
   Or inject at runtime by adding this snippet to `index.html` before `<script src="app.js">`:
   ```html
   <script>window.IBONARIUM_NASA_KEY = "your_key_here";</script>
   ```

## Data Sources

| Source | Endpoint | Data | Auth |
|---|---|---|---|
| NASA Eyes | `eyes.nasa.gov/apps/*` | 3D solar system / Earth / Mars / asteroids / DSN | None |
| NOAA SWPC | `services.swpc.noaa.gov/products/*.json` | Kp, solar wind, Bz, plasma | None (public, CORS-enabled) |
| NASA DONKI | `api.nasa.gov/DONKI/notifications` | Solar events | DEMO_KEY or personal |
| NASA NeoWS | `api.nasa.gov/neo/rest/v1/feed` | Near-Earth objects | DEMO_KEY or personal |
| NASA APOD | `api.nasa.gov/planetary/apod` | Astronomy picture of the day | DEMO_KEY or personal |
| Launch Library 2 | `ll.thespacedevs.com/2.2.0/launch/upcoming` | Upcoming launches | None (public, CORS-enabled) |

All APIs are free. The app gracefully falls back to realistic mock data if any API is unreachable.

## Customization

- **Brand color**: edit `--ib-gold` in `styles.css`
- **Refresh interval**: change `REFRESH_MS` in `app.js` (default 60000 ms)
- **Add/remove tabs**: edit the `<nav class="tabs">` block in `index.html` and `EYES_APPS` in `app.js`
- **Add a new Eyes app**: add an entry to `EYES_APPS` in `app.js` and a corresponding `<button>` in `index.html`

## Browser Support

- Modern browsers with WebGL 2.0 (Chrome 90+, Firefox 88+, Safari 14+, Edge 90+)
- Mobile responsive (panels stack on screens < 1024px)

## License

MIT — data belongs to NASA, NOAA, and Launch Library 2.

## Credits

- Visualization: NASA Eyes on the Solar System (eyes.nasa.gov)
- Data: NASA Open APIs, NOAA Space Weather Prediction Center, Launch Library 2
- Built as a static single-page app — no framework, no build, no dependencies
