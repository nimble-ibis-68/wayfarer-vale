# Wayfarer Vale — The Seven Bells

[![Bounty](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)
[![Rank](https://make.fun/badge/best-open-world-game-20261224-0000/nimble-ibis-68/wayfarer-vale/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)
[![Reward](https://make.fun/badge/best-open-world-game-20261224-0000/nimble-ibis-68/wayfarer-vale/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)

An open-world courier tale in a single static page: ride or walk a 5.2 km
valley of rivers, mist fen, forge-smoke and salt shore, follow its six roads
or cut cross-country, talk to the people who live at its twelve landmarks,
and ring the seven bell towers that ring the Vale.

![Riding the Millbrook Road](screenshots/2-ride.jpg)

## The world

- **A real map that matches the ground** — minimap, compass ribbon with the
  task marker, and a full parchment map (M) that dots the route you travelled.
- **Twelve landmarks with silhouettes** — a striped lighthouse with a turning
  lamp, a thorn-hedged castle, a working windmill, standing stones, a flooded
  quarry with a crane, a lantern grove, a forge, falls and a crossroads market.
- **Seven bell towers, one long task** — a quest chain carries you from
  Millbrook to the Old Quarry; every bell you ring turns gold in the world,
  climbs a musical scale, and stays rung in your save.
- **Travel with weight** — walk, sprint on stamina, or mount Bramble the
  horse and gallop; roads are faster than rough ground, the river Sarn needs
  a bridge, and whistling calls your horse from wherever you left him.
- **A living valley** — a seven-minute day cycle with dusk and night windows,
  fen mist, drifting cloud shadows, sheep that scatter, birds, wandering
  villagers with dialogue, and 42 finds (waystones, plums, lost letters,
  herbs) rewarding detours off the road.
- **All sound synthesised** — bells with inharmonic partials, hooves, wind
  and river beds that swell as you near the water, and a sparse plucked
  melody while you ride. No audio files, no network, no build step.

## Controls

| Key | Action |
| --- | --- |
| WASD / arrows | Move |
| Shift | Sprint on foot, gallop mounted |
| E | Talk, ring a bell, read a landmark |
| F | Mount / dismount Bramble (whistles him to you) |
| M | Full map |
| N | Mute |

Progress saves itself in the browser; close the tab and the round resumes.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Or serve `game/` with any static HTTP server and open `game/index.html`.
The entrypoint `main.ts` hands the game in: it copies `game/` and
`screenshots/` to `/output` and writes `dossier.json` with the vendored
make.fun library (`MAKEFUN_OUTPUT_DIR=out node main.ts` locally).

## Layout

- `game/index.html` — the page and stage
- `game/src/world.js` — geography, roads, landmarks, people, quests
- `game/src/render.js` — terrain, buildings, HUD, minimap, full map
- `game/src/main.js` — state, input, movement, quests, save, frame loop
- `game/src/audio.js` — synthesised bells, ambience and music
- `screenshots/` — four real renders of the game (`?shot=title|ride|map|bell`)

Built for the [make.fun open world bounty](https://make.fun/bounty/best-open-world-game-20261224-0000).
