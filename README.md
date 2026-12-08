# Lapangan Senja — Sepak Bola 5 lawan 5

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/Naufalfarros21/soccer-game/rank.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/Naufalfarros21/soccer-game/reward.svg)](https://make.fun/c/best-soccer-game-20261207-1600)

A complete, original 5v5 soccer game that runs in a desktop browser from
static files, with no network request, no build step and no external assets.
Made for the make.fun "Make the best soccer game" bounty
(<https://make.fun/c/best-soccer-game-20261207-1600>).

**Garuda Senja** (orange) vs **Pelita Malam** (teal) under the floodlights —
three minutes on the clock, most goals wins.

## How to play

Open `game/index.html` from any static HTTP server (for example, from this
directory run `node serve.ts` and open <http://localhost:8080>), then press
Space or click to start.

| Control | Action |
| --- | --- |
| WASD / arrow keys | Move the controlled player (white ring) |
| Space / J (hold), or mouse button (hold) | Charged shot — hold to build power (the bar under the shooter), release to strike, toward the goal or the mouse aim |
| K / X | Pass to the teammate furthest upfield |
| Shift | Sprint (drains stamina; it recovers when you stop) |
| Q | Switch to another player |
| 1 / 2 / 3 | Difficulty on the title screen: Santai / Seru / Sengit |
| P / Esc | Pause |
| M | Mute / unmute sound |
| Enter | Start / restart |

The controlled player switches automatically to the home player nearest the
ball when the other team has it. The goalkeeper positions himself on the
goal line and comes out for loose balls near the goal.

## Features

- **Full match:** 3:00 clock, scoreboard, kickoff after every goal, full-time
  screen with shots, passes, tackles and possession stats.
- **Real football:** passing with a lead, charged shots (hold to build
  power, release to strike — a full-power shot flies faster), shooting with
  aim at the far post, pressing and tackling (a defender close to the carrier
  for a while wins the ball), stamina that slows tired players, throw-ins,
  corners and goal kicks.
- **AI and difficulty:** teammates make support runs, opponents press the
  carrier and hold their shape, the goalkeeper tracks the ball, dives with
  a committed prediction and distributes, and the away team dribbles,
  passes under pressure and shoots in range. Three difficulty levels
  (Santai / Seru / Sengit, keys 1/2/3 on the title screen) retune the AI's
  speed and the keeper's dive error for real.
- **Feel:** a shot that travels with a trail, a ball that bounces off the
  posts' line, confetti and a crowd that jumps and cheers on a goal,
  synthesised WebAudio sounds (kick, pass, whistle, goal cheer, crowd) —
  all generated in code, no audio files.
- **Look:** a live-TV broadcast camera — the pitch is a trapezoid with the
  far touchline narrower than the near one, floodlit night pitch with
  striped grass, marked penalty boxes, centre circle, corner arcs, goals
  with nets, stands full of crowd dots, and players drawn as standing
  figures in readable kits with shirt numbers (goalkeepers in their own
  colours), the ball with a shadow and a speed trail.

## Files

- `game/index.html` — the page; loads `game/src/main.js` as a module.
- `game/src/config.js` — pitch, teams, tuning numbers and colours.
- `game/src/world.js` — the rules and simulation (players, ball, goals,
  restarts, clock, stats, chargedShot). No drawing, no browser in it.
- `game/src/difficulty.js` — the three difficulty levels and how they
  retune the AI.
- `game/src/render.js` — drawing only: the broadcast camera (perspective
  trapezoid pitch), humanoid players, ball, scoreboard and panels.
- `game/src/input.js` — keyboard and mouse input.
- `game/src/audio.js` — synthesised sounds (WebAudio, no files).
- `game/src/shots.js` — the screenshot scenes behind `?shot=start|play|goal|end`.
- `game/src/random.js` — seeded random numbers, so a seed replays the same game.
- `game/src/main.js` — boot, the fixed-step loop and the screens.
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` with `vendor/makefun-game.ts`.
- `serve.ts` — a tiny static server for local play (`node serve.ts`).
- `screenshots/` — 3–4 real renders of this game's own code.

## Screenshots

Take them with the shot scenes, for example with the starter's `shots.json`:

- `?shot=play&seed=7` — mid-match, a charged shot in flight (also the cover).
- `?shot=goal&seed=7` — the goal celebration, confetti and crowd.
- `?shot=start&seed=7` — title screen over the lined-up teams.
- `?shot=end&seed=7` — full time, with the match stats.

## License

MIT — see `LICENSE`.
