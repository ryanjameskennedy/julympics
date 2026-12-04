# Julympics

*Malva's Winter Games.* A winter games collection, starting with biathlon. Built with Phaser 4, TypeScript and Vite.

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:5173.

## Biathlon

Type the athlete's name on the menu (it defaults to Malva Bark Kennedy), pick a competition and the rivals' strength, then start.

- **Competitions:** 7.5 km Sprint (prone + standing, 150 m penalty loop per miss), 12.5 km Short Individual (4 shootings, +45 s per miss), 12.5 km Mass Start (4 shootings, everyone starts together) and 2.5 km Time Trial (skiing only).
- **Rivals:** Training, World Cup or Olympics. Norway is the team to beat at every level.
- **Skiing:** press `A`/`←` and `D`/`→` alternately in time with the rhythm marker. Hold `Shift` to sprint (drains energy fast) and `S`/`↓` to tuck on downhills (recovers energy).
- **Shooting:** aim with the mouse. The sight moves with breathing, heartbeat and body sway. Hold `Space` or the right mouse button to hold your breath, and click to fire. Holding too long makes the sight shake.
- **Shooting practice:** endless prone or standing rounds from the menu. `T` switches stance between rounds.
- **Pause:** `Esc` or `P` opens the pause menu (resume, restart the race, quit to the menu). It also opens when the window loses focus. `M` mutes.
- **Records:** every finished race, personal bests, medals and practice accuracy are saved in the browser's local storage and shown on the Records screen.

## Tuning

- Rival strength lives in `src/data/athletes.ts`; difficulty multipliers in `src/race/race.ts`.
- Skiing physics constants are in `src/race/physics.ts`. `npm run calibrate` simulates laps with different play styles to check lap times and energy use.
- The name, subtitle and greeting are in `src/config.ts`.

## Deploy

Pushing to `master` builds and publishes to GitHub Pages via `.github/workflows/deploy.yml`. In the repository settings, set **Pages → Source** to **GitHub Actions** once.

### Christmas Eve release

`.github/workflows/go-public.yml` runs at 06:00 UTC (07:00 in Sweden) on 24 December. It makes the repository public, turns on Pages, runs the deploy and then disables itself.

It needs a fine-grained personal access token. Create one at GitHub → Settings → Developer settings → Fine-grained tokens, with an expiry after 24 December, access to this repository only, and these repository permissions:

- Administration: Read and write
- Pages: Read and write
- Actions: Read and write

Save it as the `JULYMPICS_RELEASE_TOKEN` repository secret. The command prompts for the token, so paste it when asked:

```bash
gh secret set JULYMPICS_RELEASE_TOKEN --repo ryanjameskennedy/julympics
```

To test the token without changing anything, run the workflow from the Actions tab with **check_only** ticked. To release early, run it with **check_only** unticked.
