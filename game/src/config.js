// Lapangan Senja — tuning, teams and colours in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One match lasts three minutes of play clock. */
export const MATCH_SECONDS = 180;

/** The pitch rectangle inside the stands, and the goal mouths on its ends. */
export const PITCH = { left: 96, top: 104, right: 1184, bottom: 616 };
export const GOAL = { half: 92, depth: 26 };

export const PLAYER = {
  radius: 14,
  baseSpeed: 190,
  sprintSpeed: 272,
  dribbleFactor: 0.75,
  staminaMax: 100,
  staminaDrain: 24,
  staminaRegen: 15,
  staminaLow: 25,
};

export const BALL = { radius: 9, friction: 1.15, maxSpeed: 820, captureSpeed: 280 };

export const SHOOT = { minSpeed: 470, maxSpeed: 740, range: 430 };

/** A charged shot: hold Space / the mouse button to build power, release to
 * shoot. Power 0 is a quick tap, power 1 is a full-power strike. */
export const CHARGE = { maxTime: 0.9, minPower: 0.35, maxSpeedBoost: 1.15 };
export const PASS = { speed: 430, lead: 0.35 };

/** Two original, Indonesian-flavoured teams. No commercial names anywhere. */
export const TEAMS = [
  {
    name: 'Garuda Senja',
    short: 'GAR',
    color: '#ff6b35',
    dark: '#b93a12',
    trim: '#ffd166',
    players: [
      { name: 'Bima', num: 1, role: 'GK' },
      { name: 'Arka', num: 2, role: 'DF' },
      { name: 'Dimas', num: 3, role: 'MF' },
      { name: 'Rizky', num: 4, role: 'FW' },
      { name: 'Fajar', num: 5, role: 'FW' },
    ],
  },
  {
    name: 'Pelita Malam',
    short: 'PEL',
    color: '#0ea5b7',
    dark: '#0b6b78',
    trim: '#a5f3fc',
    players: [
      { name: 'Seno', num: 1, role: 'GK' },
      { name: 'Bayu', num: 2, role: 'DF' },
      { name: 'Ilham', num: 3, role: 'MF' },
      { name: 'Yoga', num: 4, role: 'FW' },
      { name: 'Raka', num: 5, role: 'FW' },
    ],
  },
];

/** Formation spots, as fractions of the pitch, attacking left-to-right. */
export const FORMATION = [
  { x: 0.06, y: 0.5 }, // GK
  { x: 0.26, y: 0.3 }, // DF
  { x: 0.46, y: 0.62 }, // MF
  { x: 0.68, y: 0.32 }, // FW
  { x: 0.7, y: 0.68 }, // FW
];

export const PALETTE = {
  backdrop: '#0b1020',
  stand: '#141a2e',
  standLine: '#1e2745',
  pitchA: '#1f7a3d',
  pitchB: '#1a6b35',
  line: '#e8f5e9',
  board: '#0f2a18',
  boardText: '#ffd166',
  text: '#f4f7f5',
  muted: '#aeb8c4',
  panel: '#10182b',
  panelEdge: '#2c3e5e',
  ball: '#f8fafc',
  shadow: 'rgba(0,0,0,0.35)',
  gold: '#ffd166',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best home-goals total is kept between visits (this browser only). */
export const BEST_KEY = 'lapangan-senja.best';
