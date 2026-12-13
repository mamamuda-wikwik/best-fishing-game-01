[![Competition](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![Rank](https://make.fun/badge/best-fishing-game-20261213-1200/mamamuda-wikwik/best-fishing-game-01/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![Reward](https://make.fun/badge/best-fishing-game-20261213-1200/mamamuda-wikwik/best-fishing-game-01/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

# TIDEGLASS — One Day on the Pier

A complete, original fishing game in vanilla JavaScript and canvas. One day on
a wooden pier over glass-clear water: aim your cast, watch ten species circle
the hook at their own depths, strike when the bobber plunges, then reel against
the pull while keeping line tension in the green. Every catch is counted,
weighed and priced in the logbook, and the coins buy glow bait, a better rod,
silk line and pier coffee before dusk ends the day.

![Title screen](screenshots/1-title.jpg)
![A Coral Snapper circling the hook](screenshots/2-cast.jpg)
![Catch #7 counted — Golden Koi](screenshots/3-catch.jpg)
![Logbook and bait shop](screenshots/4-log.jpg)

## What's in the water

- **10 species** from Silver Sardine to the legendary Glass Marlin and
  glowing Moonfish, each with its own rarity, weight range, price per kilo,
  preferred depth and fight strength.
- **Three spots** — Old Pier, Coral Reef, The Deep — with different palettes
  and species mixes.
- **A full day**: the sun arcs from 09:00 to dusk, the sky warms, and the
  end-of-day summary weighs the bucket against your best day (saved locally).
- **Logbook & bait shop**: every catch listed with weight and value, the day's
  total worth, and four upgrades to spend coins on.
- Hand-drawn canvas art (pier, fisher, lighthouse, god rays, seaweed, gulls)
  and a WebAudio synth for cast whoosh, splashes, bite plips, reel clicks and
  the catch jingle. No libraries, no assets, no network requests.

## How to play

| Input | Action |
| --- | --- |
| Mouse / ← → | Aim the cast |
| Hold & release Space or mouse | Charge the power meter, then cast |
| Space / click on **!** | Strike the bite |
| Hold / release | Reel in — keep tension in the green, ease off in the red |
| 1 · 2 · 3 | Old Pier · Coral Reef · The Deep |
| L / B | Logbook · bait shop |
| P / M / R | Pause · mute · restart the day |

Touch works too: press and hold to charge and reel, tap to strike.

## Run it

```sh
node serve.ts            # http://localhost:8080
node serve.ts --port 3000
```

Or open `game/index.html` through any static file server. Staged scenes for
the screenshots live at `?shot=title|cast|catch|log&seed=7` (see
`shots.json`).

## Layout

- `game/index.html` — page shell, HUD, panels
- `game/src/main.js` — game state, rendering, input
- `game/src/data.js` — species, spots, shop stock, pricing
- `game/src/audio.js` — WebAudio synth sound effects
- `main.ts` — entry point: copies `game/` + `screenshots/` to the output
  directory and writes `dossier.json`
- `serve.ts` — tiny static server for local play
