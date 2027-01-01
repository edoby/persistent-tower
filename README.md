# Persistent Tower

Casual, calculation-only auto-battler. A tower of items fights other players' ghost builds. Builds and collections persist across sessions.

The combat core follows Oaken Tower (Steam app 3400960, Bocary Studios): a 3×2 tower of six item slots, cooldown combat with a 1.0s floor and 10 triggers per second, 100% crit cap, poison that ignores shields, burn/shock/bleed blocked by shields, combat HP that resets each fight, and asynchronous ghost opponents. Persistent Tower keeps the vault, loadout, journal, and mastery instead of wiping them each run.

## Play

```bash
npm install
node scripts/generate-daily.mjs
npm test
npm run dev
```

Production build:

```bash
npm run build
npm run preview
```

Hosted web build: [https://edoby.github.io/persistent-tower/](https://edoby.github.io/persistent-tower/)

## How updates flow

### Web (GitHub Pages)

Every push to `main` runs `.github/workflows/pages.yml`. The workflow tests, writes daily JSON, builds the Vite app with base `/persistent-tower/`, writes `version.json`, and deploys `dist/` to Pages.

If Pages is not enabled yet, open the repo **Settings → Pages** and set **Source** to **GitHub Actions**. The workflow also tries `enablement: true`; if the token cannot flip that setting, that one dropdown is the manual step.

### Android shell

The Capacitor APK **bundles** the web build inside the app, so a fresh install plays offline.

On launch the game:

1. Plays the bundled web build (or a previously cached newer bundle).
2. Fetches `https://edoby.github.io/persistent-tower/version.json`.
3. If that version is newer, downloads the listed files into the WebView cache.
4. Uses the cached bundle on the **next** launch.

Native shell changes (Capacitor, plugins, package id) still need a new APK. Day-to-day game updates do not.

`.github/workflows/android.yml` builds a debug APK on pushes, pull requests, and tags, uploads it as a workflow artifact, and attaches APKs to a GitHub Release when a `v*` tag is pushed.

Optional signing secrets:

- `ANDROID_KEYSTORE_BASE64`
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`

Without those secrets, CI still produces a debug APK.

## Install the APK

1. Download `app-debug.apk` from the latest Android workflow artifact or GitHub Release.
2. On the phone, allow installs from the browser or Files app if Android asks.
3. Open the APK and install **Persistent Tower**.
4. Launch once online so it can cache a newer Pages bundle if one exists. Later launches can stay offline.

Debug APKs are for sideloading. They are not Play Store builds.

## Offline-first loop

At start the game fetches a small daily bundle: today's challenges, ghost opponents, and guild news. After that, fights, loadouts, journal, and guild screens run locally. Results, builds, invites, and discoveries queue for upload.

Sync is a clean interface with a local mock (`src/sync/mock.ts`). A future small server only needs to:

- `GET /daily/YYYY-MM-DD.json`
- `POST /uploads` with the queued records
- Re-run `simulateCombat` from `src/sim/combat.ts` with the recorded seed and builds

No paid infrastructure is required for this MVP.

## Save data

Player state lives in IndexedDB (`persistent-tower` / `saves`) with a localStorage fallback. Saves carry `schemaVersion` and migrate through `src/game/schema.ts`.

## Scripts

- `npm test` — deterministic combat sim tests
- `npm run build` — typecheck, Vite build, `version.json`
- `npm run cap:sync` — build and copy web assets into the Android project
