# Lag: brief

Your controls answer late, and the delay grows with your greed. That is both the difficulty and the score.

## The twist: commands are real things flying through space

You sit at an antenna and steer a distant probe by radio. Every command travels visibly as a small pulse from the antenna to the probe at a fixed speed, and takes effect only on arrival.
- Distance IS the delay. Close to the antenna the probe obeys almost at once; far out it takes a second or more. Pickups are worth more the further out they are.
- Pulses can be lost: asteroids drifting between antenna and probe swallow them. The probe then keeps doing the last thing it was told. You plan not only the route but also a clear line of sight.
- Relays can be collected or placed to route signals around obstacles, or to shorten the wait at a cost.
- The player always sees which commands are still under way, so a mistake is clearly their own old command and never feels like broken controls.

Use few, clear commands (for example turn left, turn right, or "head this way"), so that each pulse means something. Pick what plays best in a quick prototype.

## Two players

Two antennas, two probes, one space. Flying through the rival's signals steals them: your probe obeys their command, and theirs never gets it. Shadowing the rival's line of sight is a real tactic.

## Main risk

It must never feel like a slow or broken game. Start with almost no delay, show the delay as a readable value, respond to every input instantly at the antenna with sound and light, and do not draw the complete future path, which would turn it into line drawing.

## Requirements for every game in this series

**Languages.** German and English, complete: every menu, hint, result, button, aria-label, page title and copied result text. Pick the language from `navigator.language` (German for `de*`, otherwise English), with a visible DE/EN switch that is remembered. Keep all strings in one file with the same keys for both languages, and test that the keys match. German uses informal "du", real umlauts and natural phrasing, not word-for-word translation. German text is longer: check it fits on a phone.

**Devices.** Equally good on phone and desktop. Touch, mouse and keyboard all work. Test 360x640 and 390x844 portrait, 844x390 landscape and 1440x900. No sideways scrolling, no page scroll or zoom while playing, touch targets at least 44 px, respect safe areas.

**Two players.** On one shared device, no server and no accounts. It must work both with two people touching one phone or tablet and with one keyboard on desktop. Single player stays the main mode.

**Feel.** Rules clear within 10 seconds of playing, taught inside the first run rather than by a wall of text. Instant restart. When you lose, it is clear why. Hard to master: skill must beat luck. Best scores kept in localStorage, and the game still runs when storage is blocked.

**Tech.** Plain HTML, CSS and JavaScript modules, no build step and no runtime dependencies, no requests to other servers (no web fonts, no CDN, no tracking). Graphics drawn in code, sound synthesised with WebAudio, with a mute button. Rules live in their own module without DOM access, use a seeded random generator and a fixed time step, so play is identical at 60 and 144 Hz. Runs from any static server, including from a subfolder.

**Look.** Its own distinct art direction that fits this game. Not a generic neon-on-black look, and not a copy of the sister games.

**Accessibility.** Respect `prefers-reduced-motion`, no harsh flashing, never rely on colour alone.

**Tests.** `node --test` for the rules and the translations. Also write simple bots of different skill, and use them to tune: a beginner's run lasts about 30 to 90 seconds, a stronger bot clearly outscores a weaker one, and no bot survives forever with a dull safe strategy. Keep each simulation under about a minute.

## Publishing

The user asked for each game to be published on GitHub Pages by GitHub Actions. Pages is already enabled for this repository, and `.github/workflows/pages.yml` is in place: on a push to `main` it runs `npm test`, and only if that passes it publishes the folder `public/`.
- Everything the browser needs lives in `public/`, with `public/index.html` as the start page. Nothing else gets published, and the site is open to anyone with the link, so keep notes, bots and tests outside it.
- Tests live in `tests/`, and `package.json` has a `test` script running `node --test`.
- The game is served from the subfolder `/lag/`, so all paths are relative.
- The first push that contains `public/` starts the pipeline, so push only once the game is playable.
- Address: https://johannesrabauer.github.io/lag/

## Done means

- Playable start to finish in one-player and two-player mode, in both languages, checked in a real browser at the sizes above with no console errors
- Tests pass
- `README.md` in English with a German section: what it is, how to play, controls, how to run and test it
- The pipeline has run green and the published page loads and plays
- Committed in sensible steps and pushed to `main` of this repository

Not included unless the user asks: making the repository public (it stays private), a licence, accounts, online play, ads.

Local test server: use port 4173, since sister games are built at the same time on this computer.
