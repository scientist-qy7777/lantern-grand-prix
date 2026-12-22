# Lantern Grand Prix · 灯笼大奖赛

![make.fun competition](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)
![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/scientist-qy7777/lantern-grand-prix/rank.svg)
![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/scientist-qy7777/lantern-grand-prix/reward.svg)

A complete, original kart racer that runs offline in a desktop browser from
its own static files. Five laps, eight karts, two festival circuits, item
boxes, drifting mini-turbos and a grandstand full of very loud dots.

Built for the make.fun bounty **"Make the best kart racer game"**
([best-kart-racer-game-20261222-1600](https://make.fun/bounty/best-kart-racer-game-20261222-1600)).
No libraries, no network requests, no build step: every pixel is hand-drawn
canvas, every sound is procedural WebAudio.

## Play

Open `game/index.html` in desktop Chrome (or serve the folder: `node serve.ts`,
then visit the printed local address).

- **← → / A D** steer · **↑ ↓ / W S** accelerate, brake and reverse
- **SPACE** drift — hold it through a corner, release for a mini-turbo
- **E / SHIFT** use the item you are holding
- **R** back on track · **P** pause · **M** mute · **L** English / 中文
- **1 / 2** on the title screen pick the circuit; touch controls work too

## The race

- **Lantern Bay Circuit** — wide sweepers around the festival pond.
- **Pine Ridge Circuit** — a tight ridge road: hairpins and a chicane.
- Seven rivals with their own pace, nerve and line: Momo, Captain Bram,
  Juniper, Vex, Old Chen, Pico and Madame Luz. They brake for corners,
  defend their line, grab item boxes and use what they find.
- Item boxes hide a **TURBO** boost, a **BANANA** peel, a **SHIELD** bubble
  and **STAR** power. The further back you run, the better the box.
- Grass is slow, kerbs are honest, tyre walls scrub you along, and the
  countdown lights do not care about your feelings. Best lap and full
  results are shown at the finish.

## Layout

- `game/` — the playable game (`index.html` + ES modules in `game/src/`, one
  job each: `config`, `track`, `sim`, `render`, `audio`, `main`)
- `screenshots/` — 4 real renders of the game's own code
  (`?shot=race|grid|start|finish` scenes, see `tools/render-shots.mjs`)
- `main.ts` + `vendor/makefun-game.ts` — hands the entry in, writes `dossier.json`
- `tests/kart.test.mjs` — simulation tests (`node tests/kart.test.mjs`)

## License

MIT — see `LICENSE`.
