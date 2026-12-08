// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, steered
// by a simple autopilot for the controlled player (chase the ball, dribble
// upfield, shoot in range, pass when pressed), so the frame is what a real
// game looks like and the same seed always gives the same frame.

import { FIELD, PITCH, STEP } from './config.js';
import { EVENT_FULLTIME, EVENT_GOAL_AWAY, EVENT_GOAL_HOME } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 52;
const END_LIMIT_SECONDS = 600;

// The autopilot plays the controlled player by exactly the same rules as
// the AI (world.aiTarget): dribble upfield, shoot in range, pass when
// pressed, press when defending. That keeps auto-played matches even, so
// the screenshot scenes and the end-of-match stats look like a real game
// instead of one superhuman side running up the score.
export function autopilotInput(world) {
  const state = world.state;
  const controlled = state.players[state.controlled];
  const order = world.aiTarget(controlled, STEP);
  const input = { mx: 0, my: 0, sprint: false, shoot: false, pass: false, switchPlayer: false, auto: false };
  if (order.shoot) {
    input.shoot = true;
    return input;
  }
  if (order.pass) {
    input.pass = true;
    return input;
  }
  const dx = order.x - controlled.x;
  const dy = order.y - controlled.y;
  const d = Math.hypot(dx, dy);
  if (d > 6) {
    input.mx = dx / d;
    input.my = dy / d;
  }
  input.sprint = !!order.sprint;
  return input;
}

function simulate(world, seconds, capSeconds) {
  const limit = Math.min(seconds, capSeconds === undefined ? seconds : capSeconds) / STEP;
  let events = 0;
  for (let i = 0; i < limit; i += 1) {
    events = world.step(STEP, autopilotInput(world));
    if (world.state.phase === 'over') break;
    if (events & (EVENT_GOAL_HOME | EVENT_GOAL_AWAY)) return events;
  }
  return events;
}

/**
 * Set `world` to the named scene (start, play, goal or end) and return the
 * screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'goal' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) world.step(STEP, null);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    // Play 52 seconds of open play. A goal in that window does not stop
    // the scene: the goal freeze and kickoff pass, and the frame is taken
    // from live play afterwards, so this shot is not a second goal shot.
    let playSteps = 0;
    const target = PLAY_SECONDS / STEP;
    for (let i = 0; i < END_LIMIT_SECONDS / STEP && playSteps < target; i += 1) {
      world.step(STEP, autopilotInput(world));
      if (world.state.phase === 'play') playSteps += 1;
      if (world.state.phase === 'over') break;
    }
    // If the window ended on a goal or a restart, play on until the ball
    // is live again.
    for (let i = 0; i < 600 && world.state.phase !== 'play' && world.state.phase !== 'over'; i += 1) {
      world.step(STEP, autopilotInput(world));
    }
    return { screen: SCREEN_PLAY, best: world.state.score[0] };
  }
  if (name === 'goal') {
    // Play until somebody scores; if nobody does in ten minutes of sim,
    // script a tap-in: put the home forward in front of goal and shoot.
    let events = 0;
    for (let i = 0; i < END_LIMIT_SECONDS / STEP; i += 1) {
      events = world.step(STEP, autopilotInput(world));
      if (events & (EVENT_GOAL_HOME | EVENT_GOAL_AWAY)) break;
      if (world.state.phase === 'over') break;
    }
    if (world.state.phase !== 'goal') {
      const forward = world.state.players[3];
      forward.x = PITCH.right - 190;
      forward.y = (PITCH.top + PITCH.bottom) / 2 - 20;
      world.state.ball.owner = forward;
      world.state.ball.lastTouch = 0;
      world.state.controlled = 3;
      world.state.phase = 'play';
      world.state.clock = Math.max(world.state.clock, 60);
      world.step(STEP, { mx: 0, my: 0, sprint: false, shoot: true, pass: false, switchPlayer: false, aimX: PITCH.right, aimY: (PITCH.top + PITCH.bottom) / 2 + 40, auto: false });
      // Let the shot travel.
      for (let i = 0; i < 90 && world.state.phase !== 'goal'; i += 1) world.step(STEP, null);
    }
    return { screen: SCREEN_PLAY, best: world.state.score[0], goal: true };
  }
  // end: play the whole match out.
  for (let i = 0; i < END_LIMIT_SECONDS / STEP; i += 1) {
    const events = world.step(STEP, autopilotInput(world));
    if (events & EVENT_FULLTIME) break;
    if (world.state.phase === 'over') break;
  }
  return { screen: SCREEN_OVER, best: world.state.score[0] };
}

export { FIELD };
