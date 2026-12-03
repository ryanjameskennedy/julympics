# Julympics

*Malva's Winter Games.* A winter games collection, starting with biathlon. Built with Phaser 4, TypeScript and Vite.

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:5173.

## Biathlon

- **Skiing:** press `A`/`←` and `D`/`→` alternately in time with the rhythm marker. Hold `Shift` to sprint (drains energy fast) and `S`/`↓` to tuck on downhills (recovers energy).
- **Shooting:** aim with the mouse. The sight moves with breathing, heartbeat and body sway. Hold `Space` or the right mouse button to hold your breath, and click to fire. Each miss costs a 150 m penalty loop.
- Formats: 7.5 km Sprint (interval start, prone + standing) and 12.5 km Mass Start (4 shootings).
- `Esc` pauses, `M` mutes.

## Tuning

- Rival strength lives in `src/data/athletes.ts`; difficulty multipliers in `src/race/race.ts`.
- Skiing physics constants are in `src/race/physics.ts`. `npm run calibrate` simulates laps with different play styles to check lap times and energy use.
- The name, subtitle and greeting are in `src/config.ts`.

## Deploy

Pushing to `master` builds and publishes to GitHub Pages via `.github/workflows/deploy.yml`. In the repository settings, set **Pages → Source** to **GitHub Actions** once.

### Christmas Eve release

`.github/workflows/go-public.yml` runs at 06:00 UTC (07:00 in Sweden) on 24 December. It makes the repository public, turns on Pages, runs the deploy and then disables itself.

It needs a fine-grained personal access token for this repository only, with these repository permissions:

- Administration: Read and write
- Pages: Read and write
- Actions: Read and write

Save it as the `RELEASE_TOKEN` repository secret:

```bash
gh secret set RELEASE_TOKEN --repo ryanjameskennedy/julympics
```

To test the token without changing anything, run the workflow from the Actions tab with **check_only** ticked. To release early, run it with **check_only** unticked.
