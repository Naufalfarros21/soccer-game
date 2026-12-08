// The soccer rules and state, with no drawing and no browser in it.
// 5v5, two original teams, a ball with real momentum, passing, shooting,
// pressing and tackling, stamina, throw-ins, corners and goal kicks, and a
// three-minute match clock that ends the game. step() advances one fixed step
// and returns what happened as bit flags, so the caller can react (sounds,
// banners) without the world knowing about screens or sound.

import { BALL, CHARGE, FORMATION, GOAL, MATCH_SECONDS, PASS, PITCH, PLAYER, SHOOT, TEAMS } from './config.js';
import { difficultyById } from './difficulty.js';

export const EVENT_GOAL_HOME = 1;
export const EVENT_GOAL_AWAY = 2;
export const EVENT_KICK = 4;
export const EVENT_PASS = 8;
export const EVENT_TACKLE = 16;
export const EVENT_WHISTLE = 32;
export const EVENT_FULLTIME = 64;
export const EVENT_OUT = 128;

const PHASE_KICKOFF = 'kickoff';
const PHASE_PLAY = 'play';
const PHASE_GOAL = 'goal';
const PHASE_OVER = 'over';

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function createWorld(random, difficultyId) {
  let diff = difficultyById(difficultyId);

  /** Retune the AI live (the title screen's difficulty buttons use this). */
  function setDifficulty(id) {
    diff = difficultyById(id);
    return diff;
  }
  const players = [];
  for (let team = 0; team < 2; team += 1) {
    for (let i = 0; i < 5; i += 1) {
      players.push({
        team,
        index: i,
        name: TEAMS[team].players[i].name,
        num: TEAMS[team].players[i].num,
        role: TEAMS[team].players[i].role,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        face: team === 0 ? 1 : -1,
        stamina: PLAYER.staminaMax,
        sprinting: false,
        tackleTimer: 0,
        pressTimer: 0,
        shootTimer: 0,
        passTimer: 0,
        diveY: null,
      });
    }
  }

  const ball = { x: 0, y: 0, vx: 0, vy: 0, owner: null, lastTouch: 0, looseTimer: 0 };
  let prevOwner = null;
  const state = {
    players,
    ball,
    score: [0, 0],
    clock: MATCH_SECONDS,
    phase: PHASE_KICKOFF,
    phaseTimer: 0,
    kickoffTeam: 0,
    controlled: 3,
    goalScorer: null,
    goalTeam: -1,
    /** A charged shot being wound up: {power, aimX, aimY} or null. The
     * renderer draws its power bar and aim line from this. */
    charge: null,
    stats: {
      shots: [0, 0],
      passes: [0, 0],
      tackles: [0, 0],
      possession: [0, 0],
    },
    message: '',
  };

  function formationSpot(player, attackDir) {
    const spot = FORMATION[player.index];
    const w = PITCH.right - PITCH.left;
    const h = PITCH.bottom - PITCH.top;
    const fx = attackDir === 1 ? spot.x : 1 - spot.x;
    return { x: PITCH.left + fx * w, y: PITCH.top + spot.y * h };
  }

  function placeForKickoff(team) {
    for (const p of players) {
      const spot = formationSpot(p, p.team === 0 ? 1 : -1);
      p.x = spot.x;
      p.y = spot.y;
      p.vx = 0;
      p.vy = 0;
      p.stamina = PLAYER.staminaMax;
    }
    ball.x = (PITCH.left + PITCH.right) / 2;
    ball.y = (PITCH.top + PITCH.bottom) / 2;
    ball.vx = 0;
    ball.vy = 0;
    // Kickoff is taken by the midfielder, not the forward: the forward
    // starts 350 pixels from goal, which would be a shot in under a second.
    ball.owner = players[team * 5 + 2];
    ball.lastTouch = team;
    ball.looseTimer = 0;
    state.controlled = team === 0 ? team * 5 + 2 : 3;
    state.phase = PHASE_KICKOFF;
    state.phaseTimer = 0.9;
  }

  function reset() {
    state.score = [0, 0];
    state.clock = MATCH_SECONDS;
    state.kickoffTeam = 0;
    state.goalScorer = null;
    state.goalTeam = -1;
    state.stats = { shots: [0, 0], passes: [0, 0], tackles: [0, 0], possession: [0, 0] };
    state.message = '';
    state.charge = null;
    placeForKickoff(0);
  }

  function goalCentreX(team) {
    return team === 0 ? PITCH.right : PITCH.left;
  }

  function attackDir(team) {
    return team === 0 ? 1 : -1;
  }

  function nearestTeammate(player, exclude) {
    let best = null;
    let bestD = Infinity;
    for (const p of players) {
      if (p.team !== player.team || p === player || p === exclude) continue;
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  function nearestToBall(team) {
    let best = null;
    let bestD = Infinity;
    for (const p of players) {
      if (team !== undefined && p.team !== team) continue;
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  function shootBall(player, aimX, aimY, power) {
    const gx = goalCentreX(player.team);
    const gy = (PITCH.top + PITCH.bottom) / 2;
    const goalDist = dist(player.x, player.y, gx, gy);
    let tx = gx;
    let ty = gy;
    if (aimX !== undefined && aimY !== undefined) {
      // Mouse aim: shoot toward the aim point, clamped to the goal mouth.
      tx = gx;
      ty = clamp(aimY, gy - GOAL.half + 12, gy + GOAL.half - 12);
    } else {
      // Aim at the far post from the keeper, with a little seeded wobble.
      // Long shots sometimes drift wide: a 400-pixel hit is not a tap-in.
      const keeper = players[(1 - player.team) * 5];
      const wide = goalDist > 280 && random() < 0.25;
      ty = gy + (keeper.y > gy ? -1 : 1) * (GOAL.half - 26) + (random() - 0.5) * 30 * diff.shotError;
      if (wide) ty = gy + (keeper.y > gy ? -1 : 1) * (GOAL.half + 26);
    }
    const d = dist(player.x, player.y, tx, ty);
    // A charged shot (power 0..1) is genuinely faster: a held strike flies
    // up to CHARGE.maxSpeedBoost times the tap-shot speed for its range.
    const base = clamp(SHOOT.minSpeed + d * 0.55, SHOOT.minSpeed, SHOOT.maxSpeed);
    const charged = power === undefined ? 1 : CHARGE.minPower + (1 - CHARGE.minPower) * power;
    const speed = clamp(base * charged, SHOOT.minSpeed, SHOOT.maxSpeed * CHARGE.maxSpeedBoost);
    ball.vx = ((tx - player.x) / d) * speed;
    ball.vy = ((ty - player.y) / d) * speed;
    ball.owner = null;
    ball.lastTouch = player.team;
    ball.looseTimer = 0.15;
    state.stats.shots[player.team] += 1;
    return EVENT_KICK;
  }

  /**
   * A charged shot: hold to build power, release to strike. This is the
   * game's signature mechanic — the power bar the renderer draws is this
   * value, and the shot it fires is faster the longer it was held.
   */
  function chargedShot(player, aimX, aimY, power) {
    return shootBall(player, aimX, aimY, power === undefined ? 0 : power);
  }

  function passBall(player) {
    // Pass to the teammate furthest upfield who is not marked tight.
    let best = null;
    let bestScore = -Infinity;
    for (const p of players) {
      if (p.team !== player.team || p === player) continue;
      const forward = (p.x - player.x) * attackDir(player.team);
      const d = dist(p.x, p.y, player.x, player.y);
      if (d < 30) continue;
      const score = forward * 1.4 - d * 0.4 + random() * 20;
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }
    if (best === null) return 0;
    const tx = best.x + best.vx * PASS.lead;
    const ty = best.y + best.vy * PASS.lead;
    const d = dist(player.x, player.y, tx, ty);
    ball.vx = ((tx - player.x) / d) * PASS.speed;
    ball.vy = ((ty - player.y) / d) * PASS.speed;
    ball.owner = null;
    ball.lastTouch = player.team;
    ball.looseTimer = Math.min(0.8, d / PASS.speed + 0.15);
    state.stats.passes[player.team] += 1;
    return EVENT_PASS;
  }

  function movePlayer(player, tx, ty, sprint, dt, isAI) {
    const dx = tx - player.x;
    const dy = ty - player.y;
    const d = Math.hypot(dx, dy);
    if (d < 4) {
      player.vx *= 0.8;
      player.vy *= 0.8;
      return;
    }
    const tired = player.stamina < PLAYER.staminaLow ? 0.78 : 1;
    // The difficulty level retunes AI speed: Santai is slower, Sengit faster.
    const aiFactor = isAI ? diff.aiSpeed : 1;
    const speed = (sprint && player.stamina > 0 ? PLAYER.sprintSpeed : PLAYER.baseSpeed) * tired * aiFactor;
    const hasBall = ball.owner === player;
    const sp = hasBall ? speed * PLAYER.dribbleFactor : speed;
    player.vx = (dx / d) * sp;
    player.vy = (dy / d) * sp;
    player.face = dx === 0 ? player.face : Math.sign(dx);
    player.sprinting = sprint && player.stamina > 0 && d > 20;
    if (player.sprinting) player.stamina = Math.max(0, player.stamina - PLAYER.staminaDrain * dt);
    else player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.staminaRegen * dt);
  }

  function aiTarget(player, dt) {
    const owner = ball.owner;
    const myGoalX = goalCentreX(1 - player.team);
    const oppGoalX = goalCentreX(player.team);
    const midY = (PITCH.top + PITCH.bottom) / 2;

    if (player.role === 'GK') {
      // A keeper with the ball distributes it instead of standing on his
      // line with it (the ball sticks out in front of him, past the line).
      if (owner === player) return { pass: true };
      const gx = player.team === 0 ? PITCH.left + 18 : PITCH.right - 18;
      const gy = clamp(ball.y, midY - GOAL.half + 10, midY + GOAL.half - 10);
      const chase = ball.owner === null && dist(ball.x, ball.y, gx, gy) < 120 && Math.abs(ball.vx) < 200;
      if (chase) return { x: ball.x, y: ball.y, sprint: false };
      // Dive: when a loose ball is flying at the goal, commit to where it
      // will cross the line and hold that spot. A keeper who re-aims every
      // step tracks the ball perfectly and saves everything; committing
      // once, with a little error, is what makes close shots score.
      if (ball.owner === null && Math.abs(ball.vx) > 300) {
        const headingHome = player.team === 0 ? ball.vx < 0 : ball.vx > 0;
        if (headingHome) {
          if (player.diveY === null) {
            // Friction-aware prediction: the ball slows as it flies, so the
            // crossing point is ball.y + (vy/vx) * (distance to the line),
            // not a straight-line extrapolation at the current speed.
            player.diveY = clamp(ball.y + (ball.vy / ball.vx) * (gx - ball.x) + (random() - 0.5) * 70 * diff.keeperError, midY - GOAL.half, midY + GOAL.half);
          }
          return { x: gx + (player.team === 0 ? 6 : -6), y: player.diveY, sprint: false };
        }
      }
      player.diveY = null;
      return { x: gx + (player.team === 0 ? 6 : -6), y: gy, sprint: false };
    }

    if (owner === player) {
      // A keeper with the ball distributes it, he does not dribble upfield.
      if (player.role === 'GK') return { pass: true };
      // Dribble upfield, pass if a defender is breathing down your neck.
      // Shooting needs a beat to set up, and a decent range, or the keeper
      // saves every long shot.
      const nearestFoe = nearestToBall(1 - player.team);
      const foeD = nearestFoe ? dist(nearestFoe.x, nearestFoe.y, player.x, player.y) : 999;
      const goalD = dist(player.x, player.y, oppGoalX, midY);
      if (player.shootTimer > 0) player.shootTimer -= dt;
      if (player.passTimer > 0) player.passTimer -= dt;
      if (goalD < 300 && player.shootTimer <= 0) return { shoot: true };
      if (foeD < 38 && player.passTimer <= 0 && random() < 0.05) return { pass: true };
      const ty = midY + (player.index % 2 === 0 ? -70 : 70) * (random() < 0.5 ? 1 : -1) * 0.4;
      return { x: player.x + attackDir(player.team) * 220, y: clamp(ty, PITCH.top + 30, PITCH.bottom - 30), sprint: goalD < 300 };
    }

    if (owner !== null && owner.team === player.team) {
      // Support run: push upfield into space, away from the ball.
      const spot = formationSpot(player, attackDir(player.team));
      const push = owner.x * 0.25 + spot.x * 0.75;
      return { x: push, y: spot.y + (ball.y - midY) * 0.25, sprint: false };
    }

    // Defending: the two nearest outfielders press the carrier, cutting
    // across his path, while the rest hold their shape.
    const foes = players
      .filter((p) => p.team === player.team && p.role !== 'GK')
      .map((p) => ({ p, d: dist(p.x, p.y, ball.x, ball.y) }))
      .sort((a, b) => a.d - b.d);
    const pressing = foes.slice(0, 2).some((entry) => entry.p === player);
    if (pressing) {
      const target = owner !== null ? owner : ball;
      const leadX = owner !== null ? owner.vx * 0.3 : 0;
      const leadY = owner !== null ? owner.vy * 0.3 : 0;
      return { x: target.x + leadX, y: target.y + leadY, sprint: true };
    }
    const spot = formationSpot(player, attackDir(player.team));
    return {
      x: spot.x * 0.65 + ball.x * 0.35,
      y: spot.y * 0.65 + ball.y * 0.35,
      sprint: false,
    };
  }

  function doGoal(team) {
    state.score[team] += 1;
    state.goalTeam = team;
    state.goalScorer = ball.lastTouch === team ? null : null;
    state.phase = PHASE_GOAL;
    state.phaseTimer = 2.0;
    state.message = team === 0 ? 'Garuda Senja mencetak gol!' : 'Pelita Malam mencetak gol!';
    return team === 0 ? EVENT_GOAL_HOME : EVENT_GOAL_AWAY;
  }

  function restartAfterOut(kind) {
    // kind: 'throw' | 'corner' | 'goalkick'. Ball is placed, the right team
    // takes it, and play resumes from a short kickoff-style freeze.
    const conceding = ball.lastTouch;
    const taker = 1 - conceding;
    let bx = ball.x;
    let by = ball.y;
    if (kind === 'throw') {
      bx = clamp(ball.x, PITCH.left + 40, PITCH.right - 40);
      by = ball.y <= PITCH.top ? PITCH.top + 24 : PITCH.bottom - 24;
    } else if (kind === 'corner') {
      bx = ball.x <= (PITCH.left + PITCH.right) / 2 ? PITCH.left + 30 : PITCH.right - 30;
      by = ball.y <= (PITCH.top + PITCH.bottom) / 2 ? PITCH.top + 30 : PITCH.bottom - 30;
    } else {
      bx = taker === 0 ? PITCH.left + 170 : PITCH.right - 170;
      by = (PITCH.top + PITCH.bottom) / 2;
    }
    for (const p of players) {
      const spot = formationSpot(p, attackDir(p.team));
      p.x = spot.x * 0.7 + bx * 0.3;
      p.y = spot.y * 0.7 + by * 0.3;
      p.vx = 0;
      p.vy = 0;
    }
    const takerPlayer = nearestTeammate(players[taker * 5 + 2], null) || players[taker * 5 + 2];
    takerPlayer.x = clamp(bx - attackDir(taker) * 24, PITCH.left + 20, PITCH.right - 20);
    takerPlayer.y = clamp(by, PITCH.top + 20, PITCH.bottom - 20);
    ball.x = bx;
    ball.y = by;
    ball.vx = 0;
    ball.vy = 0;
    ball.owner = takerPlayer;
    ball.lastTouch = taker;
    ball.looseTimer = 0;
    state.phase = PHASE_KICKOFF;
    state.phaseTimer = 0.7;
    state.message = kind === 'throw' ? 'Lemparan ke dalam' : kind === 'corner' ? 'Tendangan sudut!' : 'Tendangan gawang';
    return EVENT_OUT;
  }

  function stepBall(dt) {
    let events = 0;
    if (ball.owner !== null) {
      const o = ball.owner;
      ball.x = o.x + o.face * (PLAYER.radius + BALL.radius - 2);
      ball.y = o.y + 6;
      ball.vx = 0;
      ball.vy = 0;
      // A carrier who walks the ball out of the pitch stops play: a throw-in
      // over the touchline, or a corner / goal kick behind the goal line.
      // (Carrying the ball over the line is not a goal.)
      if (ball.x < PITCH.left - 4 || ball.x > PITCH.right + 4) {
        const behindLeft = ball.x < PITCH.left - 4;
        const attackingGoal = (o.team === 0 && !behindLeft) || (o.team === 1 && behindLeft);
        return restartAfterOut(attackingGoal ? 'goalkick' : 'corner');
      }
      if (ball.y < PITCH.top - 4 || ball.y > PITCH.bottom + 4) {
        return restartAfterOut('throw');
      }
      return events;
    }
    // Friction and movement.
    const damp = Math.max(0, 1 - BALL.friction * dt);
    ball.vx *= damp;
    ball.vy *= damp;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    if (ball.looseTimer > 0) ball.looseTimer -= dt;

    const midY = (PITCH.top + PITCH.bottom) / 2;
    const inMouth = Math.abs(ball.y - midY) < GOAL.half;

    // Blocking first, before the goal check: a hard shot or pass that runs
    // into a player is deflected, not passed through him. A keeper on his
    // line can smother a slow ball (the capture below); a fast one he can
    // only parry. This must run before the goal check, or a ball that
    // crosses the line in one step scores even when the keeper is on it.
    if (ball.looseTimer <= 0) {
      const speedNow = Math.hypot(ball.vx, ball.vy);
      for (const p of players) {
        const reach = PLAYER.radius + BALL.radius + (p.role === 'GK' ? 2 : 2);
        const d = dist(p.x, p.y, ball.x, ball.y);
        if (d < reach && speedNow > 170) {
          const nx = d === 0 ? 1 : (ball.x - p.x) / d;
          const ny = d === 0 ? 0 : (ball.y - p.y) / d;
          const deflect = (random() - 0.5) * 220;
          ball.vx = nx * speedNow * 0.45 - ny * deflect * 0.4;
          ball.vy = ny * speedNow * 0.45 + nx * deflect * 0.4;
          ball.lastTouch = p.team;
          ball.looseTimer = 0.35;
          break;
        }
      }
    }

    // Goal posts: bounce off the post edges.
    if (inMouth) {
      // Crossing the goal line inside the mouth is a goal, whatever the speed.
      if (ball.x < PITCH.left) {
        events |= doGoal(1);
        return events;
      }
      if (ball.x > PITCH.right) {
        events |= doGoal(0);
        return events;
      }
    } else {
      // Wide of the goal: the ball leaves the pitch for a corner or goal kick.
      if (ball.x < PITCH.left - 12) {
        // Behind the left goal line: defender's goal. Attacker touched last
        // means a goal kick; defender touched last means a corner.
        return restartAfterOut(ball.lastTouch === 1 ? 'goalkick' : 'corner');
      }
      if (ball.x > PITCH.right + 12) {
        return restartAfterOut(ball.lastTouch === 0 ? 'goalkick' : 'corner');
      }
    }
    // Over the touchline: a throw-in.
    if (ball.y < PITCH.top - 16 || ball.y > PITCH.bottom + 16) {
      return restartAfterOut('throw');
    }
    if (ball.y < PITCH.top) {
      ball.y = PITCH.top;
      ball.vy = Math.abs(ball.vy) * 0.55;
    } else if (ball.y > PITCH.bottom) {
      ball.y = PITCH.bottom;
      ball.vy = -Math.abs(ball.vy) * 0.55;
    }

    // Out of bounds (only once the ball has slowed / left the mouth area).
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed < 60) {
      if (ball.y <= PITCH.top + 1 || ball.y >= PITCH.bottom - 1) {
        return restartAfterOut('throw');
      }
      if ((ball.x <= PITCH.left + 1 || ball.x >= PITCH.right - 1) && !inMouth) {
        // Behind the goal line but outside the mouth: corner or goal kick.
        const attacking = ball.lastTouch === 0 ? 0 : 1;
        const wentBehindLeft = ball.x <= PITCH.left + 1;
        const defence = wentBehindLeft ? 0 : 1;
        return restartAfterOut(attacking === defence ? 'corner' : 'goalkick');
      }
    }

    // Capture: a player takes a slow loose ball. A keeper on his line does
    // not smother a hard shot: his capture speed is lower than an outfielder's.
    if (ball.looseTimer <= 0 && speed < BALL.captureSpeed) {
      for (const p of players) {
        const capture = p.role === 'GK' ? 170 : BALL.captureSpeed;
        if (speed < capture && dist(p.x, p.y, ball.x, ball.y) < PLAYER.radius + BALL.radius + 4) {
          ball.owner = p;
          ball.lastTouch = p.team;
          if (p.team === 0) state.controlled = players.indexOf(p);
          break;
        }
      }
    }
    return events;
  }

  function stepPlayers(dt, input) {
    let events = 0;
    const controlledPlayer = players[state.controlled];
    for (let i = 0; i < players.length; i += 1) {
      const p = players[i];
      if (p.tackleTimer > 0) p.tackleTimer -= dt;
      let order = null;
      if (i === state.controlled && input && !input.auto) {
        order = { x: p.x + input.mx * 120, y: p.y + input.my * 120, sprint: input.sprint };
      } else {
        order = aiTarget(p, dt);
      }
      if (order.shoot) {
        if (ball.owner === p) {
          events |= shootBall(p, input && input.aimX !== undefined ? input.aimX : undefined, input && input.aimY !== undefined ? input.aimY : undefined);
        }
        continue;
      }
      if (order.pass) {
        if (ball.owner === p) events |= passBall(p);
        continue;
      }
      movePlayer(p, order.x, order.y, order.sprint, dt, !(i === state.controlled && input && !input.auto));
      p.x = clamp(p.x + p.vx * dt, PITCH.left - 10, PITCH.right + 10);
      p.y = clamp(p.y + p.vy * dt, PITCH.top - 10, PITCH.bottom + 10);
    }

    // Controlled-player actions (keyboard / mouse). A shot is a charged shot:
    // the power comes from how long the button was held.
    if (input && !input.auto && controlledPlayer && ball.owner === controlledPlayer) {
      if (input.shoot) events |= chargedShot(controlledPlayer, input.aimX, input.aimY, input.chargePower);
      else if (input.pass) events |= passBall(controlledPlayer);
    }
    if (input && input.switchPlayer) {
      const next = nearestToBall(0);
      if (next && next.team === 0) state.controlled = players.indexOf(next);
    }

    // Tackles: a defender who stays tight to the carrier for a moment wins
    // the ball (with a cooldown, so one duel does not flip-flop forever).
    if (ball.owner !== null) {
      const carrier = ball.owner;
      for (const p of players) {
        if (p.team === carrier.team || p.tackleTimer > 0) continue;
        if (dist(p.x, p.y, carrier.x, carrier.y) < PLAYER.radius * 2 + 6) {
          p.pressTimer += dt;
          if (p.pressTimer > 0.25 && random() < 0.55) {
            p.pressTimer = 0;
            p.tackleTimer = 1.4;
            ball.owner = p;
            ball.lastTouch = p.team;
            ball.x = p.x + p.face * (PLAYER.radius + BALL.radius - 2);
            ball.y = p.y + 6;
            state.stats.tackles[p.team] += 1;
            events |= EVENT_TACKLE;
            if (p.team === 0) state.controlled = players.indexOf(p);
            break;
          }
        } else {
          p.pressTimer = Math.max(0, p.pressTimer - dt * 2);
        }
      }
    }
    return events;
  }

  /**
   * One fixed step. `input` is the controlled player's orders for this step
   * ({mx, my, sprint, shoot, pass, switchPlayer, aimX, aimY, auto}), or null
   * for a frozen scene. Returns EVENT_* bit flags.
   */
  function step(dt, input) {
    let events = 0;
    if (state.phase === PHASE_OVER) return 0;
    if (state.phase === PHASE_GOAL) {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) {
        state.kickoffTeam = 1 - state.goalTeam;
        placeForKickoff(state.kickoffTeam);
        events |= EVENT_WHISTLE;
      }
      return events;
    }
    if (state.phase === PHASE_KICKOFF) {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) {
        state.phase = PHASE_PLAY;
        state.message = '';
      }
      return events;
    }

    state.clock -= dt;
    if (ball.owner !== null) state.stats.possession[ball.owner.team] += dt;

    events |= stepPlayers(dt, input);
    // The charged shot being wound up, for the renderer's power bar: only
    // while the controlled player holds the ball and the button.
    state.charge = input && input.charge > 0 && ball.owner === players[state.controlled]
      ? { power: input.charge, aimX: input.aimX, aimY: input.aimY }
      : null;
    if (state.phase !== PHASE_PLAY) return events;
    events |= stepBall(dt);
    // A player who has just won the ball needs a beat before shooting, so
    // the defence gets a chance to press.
    if (ball.owner !== null && ball.owner !== prevOwner) {
      ball.owner.shootTimer = 1.6;
      ball.owner.passTimer = 0.8;
    }
    prevOwner = ball.owner;

    // Auto-switch the controlled player to the home player nearest the ball
    // when the other team has it, so the player is never stranded.
    if (ball.owner === null || ball.owner.team === 1) {
      const next = nearestToBall(0);
      if (next && players[state.controlled] !== next && (ball.owner === null || dist(next.x, next.y, ball.x, ball.y) < 260)) {
        state.controlled = players.indexOf(next);
      }
    } else if (ball.owner.team === 0) {
      state.controlled = players.indexOf(ball.owner);
    }

    if (state.clock <= 0) {
      state.clock = 0;
      state.phase = PHASE_OVER;
      state.message = state.score[0] > state.score[1] ? 'Garuda Senja menang!' : state.score[1] > state.score[0] ? 'Pelita Malam menang!' : 'Seri!';
      events |= EVENT_FULLTIME | EVENT_WHISTLE;
    }
    return events;
  }

  reset();
  return { state, reset, step, aiTarget, chargedShot, setDifficulty, PHASE_KICKOFF, PHASE_PLAY, PHASE_GOAL, PHASE_OVER };
}
