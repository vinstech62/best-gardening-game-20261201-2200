# Sunnypatch Garden

[![Best Gardening Game](https://make.fun/badge/best-gardening-game-20261201-2200.svg)](https://make.fun/c/best-gardening-game-20261201-2200)
[![Rank](https://make.fun/badge/best-gardening-game-20261201-2200/vinstech62/best-gardening-game-20261201-2200/rank.svg)](https://make.fun/c/best-gardening-game-20261201-2200)
[![Reward](https://make.fun/badge/best-gardening-game-20261201-2200/vinstech62/best-gardening-game-20261201-2200/reward.svg)](https://make.fun/c/best-gardening-game-20261201-2200)

A complete, original 2D gardening game for the make.fun bounty
**best-gardening-game-20261201-2200** ("Make the best gardening game").
It runs offline in a desktop browser from static files — no build step, no
network requests, no external assets. All art is drawn with canvas shapes and
all sounds are synthesized with WebAudio.

## How to play

Plant seeds in sixteen plots across four garden beds, water them with the
can in your hand, and harvest each crop at the perfect moment. A day lasts
18 seconds; at the end of the day the garden grows overnight. Four seasons
of seven days make one year, and the year ends at the Harvest Festival,
which grades your harvest.

- **Click a plot** to plant the selected seed, water a growing crop, harvest
  a ready one, or pull a weed.
- **Keys 1–4** pick a seed; **B** buys one of the selected seed;
  **N** ends the day early; **P** pauses; **M** mutes; **Space** starts.
- **Seasons matter:** Lettuce loves Spring, Tomatoes love Summer, Pumpkins
  love Autumn, Frost Berries love Winter. Each crop can only be planted in
  certain seasons, and grows half again as fast in its favourite one.
- **Water carries between days:** moist soil grows crops at full speed, dry
  soil barely grows them. Rain waters every bed for free; weeds slow the
  crop they share a plot with.

## Crops

| Crop | Seed | Sells for | Grows in | Plant in | Loves |
| --- | --- | --- | --- | --- | --- |
| Lettuce | 5 | 12 | 2 days | Spring–Autumn | Spring |
| Tomato | 8 | 22 | 3 days | Spring–Summer | Summer |
| Pumpkin | 12 | 35 | 4 days | Summer–Autumn | Autumn |
| Frost Berry | 10 | 28 | 3 days | Autumn–Winter–Spring | Winter |

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

## Hand it in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output directory and
writes `dossier.json` with the vendored make.fun library.

## Layout

- `game/index.html` — the page, one canvas
- `game/src/config.js` — tuning, crops, seasons, palette, bed layout
- `game/src/random.js` — seeded random (mulberry32)
- `game/src/world.js` — the rules: planting, watering, harvest, seasons, weeds, rain
- `game/src/render.js` — all canvas drawing: beds, crops at five growth stages, HUD, season calendar, watering-can cursor
- `game/src/input.js` — keyboard and pointer input
- `game/src/sound.js` — synthesized WebAudio sounds
- `game/src/shots.js` — deterministic screenshot scenes (`?shot=start|play|end`)
- `game/src/main.js` — boot, the fixed-step loop, screens
- `main.ts` — the entry program (Node 22, standard library only)
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
- `screenshots/` — real renders of the game (first by name is the cover)
