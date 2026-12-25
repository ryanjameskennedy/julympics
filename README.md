# Julympics

*Malva's Winter Games.* A winter games collection, starting with biathlon. Built with Phaser 4, TypeScript and Vite.

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:5173.

## Biathlon

Type the athlete's name on the menu (it defaults to Malva Bark Kennedy), pick a competition and the rivals' strength, then start. The menu works with the mouse or with the arrow keys and `Enter`.

- **Competitions:** 7.5 km Sprint (prone + standing, 150 m penalty loop per miss), 12.5 km Short Individual (4 shootings, +45 s per miss), 12.5 km Mass Start (4 shootings, everyone starts together) and 2.5 km Time Trial (skiing only).
- **Rivals:** Training, World Cup or Olympics. Norway is the team to beat at every level.
- **Skiing:** press `A`/`←` and `D`/`→` alternately in time with the rhythm marker. Hold `Shift` to sprint (drains energy fast) and `S`/`↓` to tuck on downhills (recovers energy).
- **Shooting:** aim with the mouse. The sight moves with breathing, heartbeat and body sway. Hold `Space` or the right mouse button to hold your breath, and click to fire. Holding too long makes the sight shake.
- **Shooting practice:** endless prone or standing rounds from the menu. `T` switches stance between rounds.
- **Pause:** `Esc` or `P` opens the pause menu (resume, restart the race, quit to the menu). It also opens when the window loses focus. `M` mutes.
- **Records:** every finished race, personal bests, medals and practice accuracy are saved in the browser's local storage and shown on the Records screen.

## On a phone

Open the same web address in the phone's browser and turn the phone sideways. Every event shows its own touch buttons, and the round **II** button pauses. Turning the phone upright pauses too. There is nothing to install.

- **Skiing:** tap `L` and `R` in time with the marker. `SPRINT` switches on and off, `TUCK` is held.
- **Shooting:** drag on the picture to aim, `BREATH` holds your breath (tap again to breathe), `FIRE` shoots.

The buttons live in `src/ui/touch.ts`. They send the same key presses as a keyboard, so each event has one set of controls to maintain.

## Shared leaderboard

Players see each other's names, results and medals on the Leaderboard screen. After their first finished event the game asks whether they want to share and under which name. Nothing is sent before they say yes, and **Remove my results** on the Leaderboard screen deletes their results for everyone.

The service is a small Cloudflare Worker with a D1 database, in `leaderboard/`. It turns away impossible scores and limits how fast results can be sent, but a determined cheat can still send a believable one.

To try it locally, run these in two terminals:

```bash
npm --prefix leaderboard install
npm --prefix leaderboard run dev
```

```bash
npm run dev
```

### Set it up online

The service is online at the address in `.env.production`. These steps are only needed to set it up again in another Cloudflare account; with an empty address the game hides the leaderboard. After changing the code in `leaderboard/`, only step 3 is needed.

1. Create a free account at https://dash.cloudflare.com/sign-up and confirm your email address. Remove `database_id` from `leaderboard/wrangler.jsonc`.
2. In your own terminal, sign in from the `leaderboard` folder with `npx wrangler login`.
3. Run `npm --prefix leaderboard run release`. The first time it creates the database, writes its `database_id` into `leaderboard/wrangler.jsonc`, and asks you to choose a `workers.dev` name, which will be public.
4. Put the `https://….workers.dev` address it prints in `.env.production` as `VITE_LEADERBOARD_URL`.
5. Commit and push to publish the game.

To remove somebody's results yourself, run this in the `leaderboard` folder with their name (Julympics medals are in the `championships` table):

```bash
npx wrangler d1 execute julympics --remote --command "DELETE FROM results WHERE name = 'Name'"
```

## Tuning

- Rival strength lives in `src/data/athletes.ts`; difficulty multipliers in `src/race/race.ts`.
- Skiing physics constants are in `src/race/physics.ts`. `npm run calibrate` simulates laps with different play styles to check lap times and energy use.
- The name, subtitle and greeting are in `src/config.ts`.

## Deploy

Pushing to `master` builds and publishes to GitHub Pages via `.github/workflows/deploy.yml`. In the repository settings, set **Pages → Source** to **GitHub Actions** once.

### Christmas Eve release

`.github/workflows/go-public.yml` runs on 24 December at 06:13 UTC (07:13 in Sweden), with backup runs at 07:47 and 10:29 UTC in case GitHub delays or drops a scheduled run. Each run:

1. Checks that the token can do every step and has not expired, before it changes anything.
2. Makes the repository public and turns on Pages.
3. Builds and deploys the game.
4. Waits until the game loads at its Pages address.
5. Disables itself, so the backup runs do nothing.

If a step fails, the workflow stays enabled and the next backup run tries again. Every step is safe to repeat.

It needs a fine-grained personal access token. Create one at GitHub → Settings → Developer settings → Fine-grained tokens, with an expiry after 24 December, access to this repository only, and these repository permissions:

- Administration: Read and write
- Pages: Read and write
- Actions: Read and write

Save it as the `JULYMPICS_RELEASE_TOKEN` repository secret. The command prompts for the token, so paste it when asked:

```bash
gh secret set JULYMPICS_RELEASE_TOKEN --repo ryanjameskennedy/julympics
```

To test the token without changing anything, run the workflow from the Actions tab with **check_only** ticked. It reports the token's expiry date and fails if any permission is missing. To release early, run it with **check_only** unticked.
