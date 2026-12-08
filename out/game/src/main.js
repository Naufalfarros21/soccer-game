// Boot and the one loop for Lapangan Senja: input is read every frame, the
// world advances in fixed 1/60 s steps (several in a slow frame, none in a
// fast one), and the renderer paints what is there. The game moves between
// four screens: title, play, paused and full time.
//
// ?seed=N fixes the random pattern. ?shot=start|play|goal|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, FIELD, STEP } from './config.js';
import { DIFFICULTY_KEY, difficultyById } from './difficulty.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_FULLTIME, EVENT_GOAL_AWAY, EVENT_GOAL_HOME, EVENT_KICK, EVENT_PASS, EVENT_TACKLE, EVENT_WHISTLE } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PASS, ACTION_PAUSE, ACTION_SHOOT, ACTION_SWITCH, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');

function readDifficulty() {
  try {
    return difficultyById(window.localStorage.getItem(DIFFICULTY_KEY) ?? 'seru').id;
  } catch {
    return 'seru';
  }
}

function saveDifficulty(id) {
  try {
    window.localStorage.setItem(DIFFICULTY_KEY, id);
  } catch {
    // Storage can be off: the difficulty then lasts this visit only.
  }
}

const world = createWorld(createRandom(seed), readDifficulty());
// Debug hook for automated checks (state only; no credentials, no network).
window.__world = world;
const renderer = createRenderer(canvas);
const audio = createAudio();

/** Convert a client (mouse) point to playfield coordinates. */
function toField(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(rect.width / FIELD.width, rect.height / FIELD.height);
  const ox = (rect.width - FIELD.width * scale) / 2;
  const oy = (rect.height - FIELD.height * scale) / 2;
  return { x: (clientX - rect.left - ox) / scale, y: (clientY - rect.top - oy) / scale };
}

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  if (scene.goal) renderer.spawnConfetti();
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, { best: scene.best, excite: scene.goal ? 1 : 0, muted: false, difficulty: readDifficulty() });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, toField);
  // Debug hook for automated checks (input only; no credentials, no network).
  window.__input = input;
  let screen = SCREEN_TITLE;
  let best = readBest();
  let difficulty = readDifficulty();
  let accumulator = 0;
  let last = performance.now();
  let excite = 0;

  // Screen readers (and anyone watching the page's text) hear screen changes and goals.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    audio.startCrowd();
    audio.click();
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    excite = 0;
    announce('Bermain. Garuda Senja melawan Pelita Malam, tiga menit.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.score[0] > best) {
      best = world.state.score[0];
      saveBest(best);
    }
    announce(`Peluit panjang. Skor akhir ${world.state.score[0]} lawan ${world.state.score[1]}.`);
  }

  function handleEvents(events) {
    if (events & EVENT_KICK) audio.kick();
    if (events & EVENT_PASS) audio.pass();
    if (events & EVENT_TACKLE) audio.kick();
    if (events & (EVENT_GOAL_HOME | EVENT_GOAL_AWAY)) {
      audio.goalCheer();
      audio.cheerBurst();
      renderer.spawnConfetti();
      excite = 1;
      announce(world.state.message);
    }
    if (events & EVENT_WHISTLE) audio.whistle(false);
    if (events & EVENT_FULLTIME) {
      audio.whistle(true);
      endGame();
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    let stepActions = actions;
    if (actions & ACTION_MUTE) {
      audio.setMuted(!audio.isMuted());
    }
    const picked = input.takeDifficulty();
    if (picked && screen === SCREEN_TITLE) {
      difficulty = picked;
      world.setDifficulty(picked);
      saveDifficulty(picked);
      announce(`Tingkat kesulitan: ${difficultyById(picked).label}.`);
    }
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startGame();
      else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Lanjut bermain.');
      }
    } else if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Jeda.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Lanjut bermain.');
      }
    }
    if (actions & ACTION_SHOOT && screen === SCREEN_TITLE) {
      // A click / Space on the title screen starts the match — and the shot
      // itself is spent on starting, so nobody scores straight from kickoff.
      audio.unlock();
      startGame();
      stepActions &= ~ACTION_SHOOT;
    }
    return stepActions;
  }

  function step(actions) {
    if (screen !== SCREEN_PLAY) return;
    const move = input.move();
    const events = world.step(STEP, {
      mx: move.x,
      my: move.y,
      sprint: input.sprinting(),
      shoot: Boolean(actions & ACTION_SHOOT),
      charge: input.charge(),
      chargePower: input.takeShotPower(),
      pass: Boolean(actions & ACTION_PASS),
      switchPlayer: Boolean(actions & ACTION_SWITCH),
      aimX: input.aim.active ? input.aim.x : undefined,
      aimY: input.aim.active ? input.aim.y : undefined,
      auto: false,
    });
    if (world.state.phase === 'goal') excite = Math.max(excite, 0.6);
    else excite = Math.max(0, excite - STEP * 0.4);
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = handleActions();
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step(actions);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, { best, excite, muted: audio.isMuted(), difficulty });
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Jeda.');
    }
  });

  announce('Lapangan Senja. Tekan Spasi atau klik untuk mulai.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
