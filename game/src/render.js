// Drawing only: the world's state and the current screen in, pixels out.
// A live-TV broadcast of a floodlit night pitch in a 1280x720 playfield,
// scaled to fit the window: the camera sits on the near touchline, so the
// far touchline reads narrower than the near one and the pitch is a
// trapezoid; the players are standing figures in kits with shirt numbers,
// the ball has a shadow and a trail, and the stands are full of crowd dots
// that jump when a goal goes in. Scoreboard, panels and HUD are the same
// as v2: big score and clock, team names on dark chips, difficulty buttons,
// charge bar, and a goal banner on three separate rows.

import { FIELD, FONT, GOAL, MATCH_SECONDS, PALETTE, PITCH, PLAYER, TEAMS } from './config.js';
import { DIFFICULTIES } from './difficulty.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, line: 32 };

// ---- Broadcast camera -------------------------------------------------
// A fixed wide shot from the near touchline: a point's horizontal distance
// from the centre line is squeezed by how far up the pitch it is, so the
// far touchline (top of frame) is narrower than the near one (bottom) and
// the pitch reads as a trapezoid. Everything that stands on the grass goes
// through project(); the HUD and panels stay in flat screen space.
const MID_X = FIELD.width / 2;
const PITCH_H = PITCH.bottom - PITCH.top;
const FAR_SCALE = 0.62;

function scaleAt(y) {
  const t = (y - PITCH.top) / PITCH_H;
  const clamped = Math.min(1, Math.max(0, t));
  return FAR_SCALE + (1 - FAR_SCALE) * clamped;
}

function project(x, y) {
  const s = scaleAt(y);
  return { x: MID_X + (x - MID_X) * s, y };
}

function cachedLabel(prefix) {
  let value = null;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const crowd = [];
  {
    // Crowd in stands rows, seeded once so they do not shimmer between
    // frames: four rows along the top stand and four along the bottom,
    // each spectator a dot in a row, not confetti scattered everywhere.
    let seed = 1234567;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) | 0;
      return ((seed >>> 0) / 4294967296);
    };
    const cols = ['#f87171', '#fbbf24', '#34d399', '#60a5fa', '#f472b6', '#e2e8f0', '#fb923c'];
    for (let row = 0; row < 4; row += 1) {
      for (let x = 48; x < FIELD.width - 40; x += 15) {
        crowd.push({
          x: x + (rnd() - 0.5) * 7,
          y: 20 + row * 20 + (rnd() - 0.5) * 5,
          r: 2.6 + rnd() * 1.4,
          color: cols[Math.floor(rnd() * cols.length)],
          phase: rnd() * Math.PI * 2,
        });
        crowd.push({
          x: x + 7 + (rnd() - 0.5) * 7,
          y: FIELD.height - 76 + row * 20 + (rnd() - 0.5) * 5,
          r: 2.6 + rnd() * 1.4,
          color: cols[Math.floor(rnd() * cols.length)],
          phase: rnd() * Math.PI * 2,
        });
      }
    }
  }
  const confetti = [];
  let confettiUntil = 0;

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = `${size}:${weight || ''}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? weight + ' ' : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  /** A closed polygon through projected points. */
  function poly(points) {
    context.beginPath();
    context.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i += 1) context.lineTo(points[i].x, points[i].y);
    context.closePath();
  }

  /** An open polyline through projected points. */
  function trace(points) {
    context.beginPath();
    context.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i += 1) context.lineTo(points[i].x, points[i].y);
  }

  /** A world-space rectangle (x0,y0)-(x1,y1) drawn as a projected quad. */
  function quad(x0, y0, x1, y1) {
    poly([project(x0, y0), project(x1, y0), project(x1, y1), project(x0, y1)]);
  }

  function drawStands(now, excite) {
    context.fillStyle = PALETTE.stand;
    context.fillRect(0, 0, FIELD.width, PITCH.top - 8);
    context.fillRect(0, PITCH.bottom + 8, FIELD.width, FIELD.height - PITCH.bottom - 8);
    context.fillStyle = PALETTE.standLine;
    context.fillRect(0, PITCH.top - 8, FIELD.width, 4);
    context.fillRect(0, PITCH.bottom + 4, FIELD.width, 4);
    // Advertising boards between the stands and the pitch.
    context.fillStyle = PALETTE.board;
    context.fillRect(0, PITCH.top - 8, FIELD.width, 0);
    for (const dot of crowd) {
      const jump = excite > 0 ? Math.abs(Math.sin(now / 130 + dot.phase)) * excite * 7 : 0;
      context.fillStyle = dot.color;
      context.beginPath();
      context.arc(dot.x, dot.y - jump, dot.r, 0, Math.PI * 2);
      context.fill();
    }
    // Floodlight glow in all four corners.
    const glow = context.createRadialGradient(70, 60, 8, 70, 60, 190);
    glow.addColorStop(0, 'rgba(255,244,180,0.28)');
    glow.addColorStop(1, 'rgba(255,244,180,0)');
    context.fillStyle = glow;
    context.fillRect(0, 0, 260, 220);
    const glow2 = context.createRadialGradient(FIELD.width - 70, 60, 8, FIELD.width - 70, 60, 190);
    glow2.addColorStop(0, 'rgba(255,244,180,0.28)');
    glow2.addColorStop(1, 'rgba(255,244,180,0)');
    context.fillStyle = glow2;
    context.fillRect(FIELD.width - 260, 0, 260, 220);
    const glow3 = context.createRadialGradient(70, FIELD.height - 60, 8, 70, FIELD.height - 60, 190);
    glow3.addColorStop(0, 'rgba(255,244,180,0.22)');
    glow3.addColorStop(1, 'rgba(255,244,180,0)');
    context.fillStyle = glow3;
    context.fillRect(0, FIELD.height - 220, 260, 220);
    const glow4 = context.createRadialGradient(FIELD.width - 70, FIELD.height - 60, 8, FIELD.width - 70, FIELD.height - 60, 190);
    glow4.addColorStop(0, 'rgba(255,244,180,0.22)');
    glow4.addColorStop(1, 'rgba(255,244,180,0)');
    context.fillStyle = glow4;
    context.fillRect(FIELD.width - 260, FIELD.height - 220, 260, 220);
  }

  function drawPitch() {
    const stripeW = (PITCH.right - PITCH.left) / 10;
    for (let i = 0; i < 10; i += 1) {
      context.fillStyle = i % 2 === 0 ? PALETTE.pitchA : PALETTE.pitchB;
      const x0 = PITCH.left + i * stripeW;
      quad(x0, PITCH.top, x0 + stripeW + 1, PITCH.bottom);
      context.fill();
    }
    const midY = (PITCH.top + PITCH.bottom) / 2;
    context.strokeStyle = PALETTE.line;
    context.lineWidth = 3;
    // Boundary: a trapezoid, far edge narrower than the near one.
    poly([project(PITCH.left, PITCH.top), project(PITCH.right, PITCH.top), project(PITCH.right, PITCH.bottom), project(PITCH.left, PITCH.bottom)]);
    context.stroke();
    // Halfway line.
    trace([project(MID_X, PITCH.top), project(MID_X, PITCH.bottom)]);
    context.stroke();
    // Centre circle: sampled, so the camera squashes it into an ellipse.
    const circle = [];
    for (let i = 0; i <= 28; i += 1) {
      const a = (i / 28) * Math.PI * 2;
      circle.push(project(MID_X + Math.cos(a) * 78, midY + Math.sin(a) * 78));
    }
    trace(circle);
    context.stroke();
    context.fillStyle = PALETTE.line;
    const spot = project(MID_X, midY);
    context.beginPath();
    context.arc(spot.x, spot.y, 5 * scaleAt(midY), 0, Math.PI * 2);
    context.fill();
    // Penalty boxes and six-yard boxes, both ends.
    for (const side of [0, 1]) {
      const x0 = side === 0 ? PITCH.left : PITCH.right;
      const dir = side === 0 ? 1 : -1;
      poly([project(x0, midY - 150), project(x0 + dir * 150, midY - 150), project(x0 + dir * 150, midY + 150), project(x0, midY + 150)]);
      context.stroke();
      poly([project(x0, midY - 82), project(x0 + dir * 62, midY - 82), project(x0 + dir * 62, midY + 82), project(x0, midY + 82)]);
      context.stroke();
      const ps = project(x0 + dir * 108, midY);
      context.fillStyle = PALETTE.line;
      context.beginPath();
      context.arc(ps.x, ps.y, 4 * scaleAt(midY), 0, Math.PI * 2);
      context.fill();
      // Corner arcs, sampled so they stay curved through the camera.
      const cx = side === 0 ? PITCH.left : PITCH.right;
      for (const cy of [PITCH.top, PITCH.bottom]) {
        const start = side === 0 ? (cy === PITCH.top ? 0 : -Math.PI / 2) : (cy === PITCH.top ? Math.PI / 2 : Math.PI);
        const arc = [];
        for (let i = 0; i <= 8; i += 1) {
          const a = start + (i / 8) * (Math.PI / 2);
          arc.push(project(cx + Math.cos(a) * 18, cy + Math.sin(a) * 18));
        }
        trace(arc);
        context.stroke();
      }
    }
  }

  function drawGoals() {
    const midY = (PITCH.top + PITCH.bottom) / 2;
    for (const side of [0, 1]) {
      const x0 = side === 0 ? PITCH.left : PITCH.right;
      const dir = side === 0 ? -1 : 1;
      const x1 = x0 + dir * GOAL.depth;
      // Net.
      context.fillStyle = 'rgba(232,245,233,0.16)';
      poly([project(x0, midY - GOAL.half), project(x1, midY - GOAL.half), project(x1, midY + GOAL.half), project(x0, midY + GOAL.half)]);
      context.fill();
      context.strokeStyle = '#f8fafc';
      context.lineWidth = 4;
      poly([project(x0, midY - GOAL.half), project(x1, midY - GOAL.half), project(x1, midY + GOAL.half), project(x0, midY + GOAL.half)]);
      context.stroke();
      // Net mesh.
      context.strokeStyle = 'rgba(248,250,252,0.35)';
      context.lineWidth = 1;
      for (let i = 1; i < 4; i += 1) {
        const y = midY - GOAL.half + (i * GOAL.half * 2) / 4;
        trace([project(x0, y), project(x1, y)]);
        context.stroke();
      }
      // Goal line (the posts).
      context.strokeStyle = '#f8fafc';
      context.lineWidth = 4;
      trace([project(x0, midY - GOAL.half), project(x0, midY + GOAL.half)]);
      context.stroke();
    }
  }

  // Goalkeepers wear their own kit so they read at a glance: home yellow,
  // away pink. Outfield players wear their team colour.
  const GK_KIT = ['#facc15', '#ec4899'];
  const GK_TRIM = ['#92400e', '#9d174d'];
  const SKIN = ['#e8b98a', '#c68e5e'];
  const HAIR = '#2d1f16';

  /** One standing player: shadow, legs that swing when he runs, shorts,
   * jersey with a number, arms, and a head. Feet stay on the grass at the
   * projected world position; the figure grows toward the near touchline. */
  function drawPlayer(p, now, controlled) {
    const team = TEAMS[p.team];
    const feet = project(p.x, p.y);
    const s = scaleAt(p.y);
    const height = 46 * s;
    const hipY = feet.y - 14 * s;
    const shoulderY = feet.y - height + 12 * s;
    const torsoH = hipY - shoulderY;
    const skin = SKIN[p.num % SKIN.length];
    const isGk = p.role === 'GK';
    const shirt = isGk ? GK_KIT[p.team] : team.color;
    const shirtDark = isGk ? GK_TRIM[p.team] : team.dark;
    const speed = Math.hypot(p.vx, p.vy);
    const running = speed > 40;
    const swing = running ? Math.sin(now / 90 + p.num * 1.3) * 4.5 * s : 0;

    // Shadow on the grass.
    context.fillStyle = PALETTE.shadow;
    context.beginPath();
    context.ellipse(feet.x, feet.y + 1, 13 * s, 4.5 * s, 0, 0, Math.PI * 2);
    context.fill();

    // Selection ring for the controlled player.
    if (p === controlled) {
      context.strokeStyle = '#ffffff';
      context.lineWidth = 2.5;
      context.beginPath();
      context.ellipse(feet.x, feet.y, 19 * s, 6.5 * s, 0, 0, Math.PI * 2);
      context.stroke();
      context.strokeStyle = team.trim;
      context.beginPath();
      context.ellipse(feet.x, feet.y, 22 * s, 8 * s, 0, now / 300, now / 300 + Math.PI * 1.2);
      context.stroke();
    }

    // Legs: two lines from the shorts to the boots, swinging in opposite
    // phase when running, straight when standing.
    context.strokeStyle = skin;
    context.lineWidth = 3.2 * s;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(feet.x - 3 * s, hipY + 5 * s);
    context.lineTo(feet.x - 3.5 * s - swing, feet.y - 1);
    context.moveTo(feet.x + 3 * s, hipY + 5 * s);
    context.lineTo(feet.x + 3.5 * s + swing, feet.y - 1);
    context.stroke();
    // Boots.
    context.fillStyle = '#1f2937';
    context.beginPath();
    context.arc(feet.x - 3.5 * s - swing, feet.y - 1, 2.4 * s, 0, Math.PI * 2);
    context.arc(feet.x + 3.5 * s + swing, feet.y - 1, 2.4 * s, 0, Math.PI * 2);
    context.fill();

    // Shorts.
    context.fillStyle = shirtDark;
    context.fillRect(feet.x - 6.5 * s, hipY, 13 * s, 6 * s);

    // Arms, swinging against the legs.
    context.strokeStyle = skin;
    context.lineWidth = 2.8 * s;
    context.beginPath();
    context.moveTo(feet.x - 7.5 * s, shoulderY + 3 * s);
    context.lineTo(feet.x - 9.5 * s + swing * 0.7, hipY + 1);
    context.moveTo(feet.x + 7.5 * s, shoulderY + 3 * s);
    context.lineTo(feet.x + 9.5 * s - swing * 0.7, hipY + 1);
    context.stroke();

    // Jersey torso with a sleeve cap on each shoulder.
    context.fillStyle = shirt;
    context.fillRect(feet.x - 7.5 * s, shoulderY, 15 * s, torsoH);
    context.fillRect(feet.x - 9.5 * s, shoulderY, 3.5 * s, 7 * s);
    context.fillRect(feet.x + 6 * s, shoulderY, 3.5 * s, 7 * s);
    context.strokeStyle = shirtDark;
    context.lineWidth = 1.5;
    context.strokeRect(feet.x - 7.5 * s, shoulderY, 15 * s, torsoH);
    // Shirt number, big enough to read on a contact sheet.
    text(String(p.num), feet.x, shoulderY + torsoH * 0.72, 11 * s, '#ffffff', 'center', '800');

    // Head: hair cap behind, face in front.
    const headY = feet.y - height + 6 * s;
    const headR = 5.5 * s;
    context.fillStyle = HAIR;
    context.beginPath();
    context.arc(feet.x, headY - 1 * s, headR, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = skin;
    context.beginPath();
    context.arc(feet.x, headY, headR * 0.92, 0, Math.PI * 2);
    context.fill();

    // Stamina arc under a tired player.
    if (p.stamina < 35) {
      context.strokeStyle = '#fbbf24';
      context.lineWidth = 3;
      context.beginPath();
      context.ellipse(feet.x, feet.y, 19 * s, 6.5 * s, 0, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * p.stamina) / 100);
      context.stroke();
    }
    // Name of the controlled player, above his head.
    if (p === controlled) {
      text(`${p.name}  ·  ${p.role}`, feet.x, feet.y - height - 10, 13, '#ffffff', 'center', '600');
    }
  }

  function drawPlayers(state, now) {
    const controlled = state.players[state.controlled];
    // Far players first, so nearer figures overlap them correctly.
    const order = [...state.players].sort((a, b) => a.y - b.y);
    for (const p of order) drawPlayer(p, now, controlled);
  }

  function drawBall(state) {
    const ball = state.ball;
    const pos = project(ball.x, ball.y);
    const s = scaleAt(ball.y);
    const speed = Math.hypot(ball.vx, ball.vy);
    // Shadow on the grass.
    context.fillStyle = PALETTE.shadow;
    context.beginPath();
    context.ellipse(pos.x, pos.y + 1, 12 * s, 4.5 * s, 0, 0, Math.PI * 2);
    context.fill();
    // Speed trail, projected through the same camera.
    if (speed > 260) {
      const tail = project(ball.x - (ball.vx / speed) * 26, ball.y - (ball.vy / speed) * 26);
      context.strokeStyle = 'rgba(248,250,252,0.45)';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(tail.x, tail.y - 4 * s);
      context.lineTo(pos.x, pos.y - 6 * s);
      context.stroke();
    }
    const by = pos.y - 6 * s;
    context.fillStyle = PALETTE.ball;
    context.beginPath();
    context.arc(pos.x, by, 9 * s, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#1e293b';
    context.lineWidth = 1.5;
    context.stroke();
    context.fillStyle = '#1e293b';
    context.beginPath();
    context.arc(pos.x - 2 * s, by - 1 * s, 2.6 * s, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(pos.x + 4 * s, by + 3 * s, 1.6 * s, 0, Math.PI * 2);
    context.fill();
  }

  function clockText(clock) {
    const total = Math.max(0, Math.ceil(clock));
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  function drawHud(state, view) {
    const midX = FIELD.width / 2;
    // Scoreboard bar, big enough to read on a contact sheet: the score and
    // clock are twice the size they were, team names are bold white on a
    // dark backing, not dim grey over the crowd.
    context.fillStyle = 'rgba(10,16,32,0.92)';
    context.fillRect(midX - 280, 6, 560, 66);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(midX - 280, 6, 560, 66);
    text(TEAMS[0].short, midX - 264, 34, 30, TEAMS[0].color, 'left', '800');
    text(TEAMS[1].short, midX + 264, 34, 30, TEAMS[1].color, 'right', '800');
    text(`${state.score[0]}  –  ${state.score[1]}`, midX, 40, 46, PALETTE.text, 'center', '800');
    text(clockText(state.clock), midX, 66, 22, PALETTE.boardText, 'center', '700');
    // Full team names, bold white on dark chips in the stands corners.
    for (const side of [0, 1]) {
      const name = TEAMS[side].name;
      const align = side === 0 ? 'left' : 'right';
      const x = side === 0 ? 24 : FIELD.width - 24;
      context.font = `800 20px ${FONT}`;
      const w = context.measureText(name).width + 24;
      const bx = side === 0 ? 16 : FIELD.width - 16 - w;
      context.fillStyle = 'rgba(10,16,32,0.85)';
      context.fillRect(bx, 12, w, 32);
      text(name, x, 35, 20, '#ffffff', align, '800');
    }
    // Stamina bar for the controlled player.
    const p = state.players[state.controlled];
    if (p) {
      const w = 170;
      const x = 24;
      const y = FIELD.height - 34;
      context.fillStyle = 'rgba(10,16,32,0.85)';
      context.fillRect(x - 8, y - 8, w + 16, 30);
      text(`STAMINA ${p.name}`, x, y + 4, 12, PALETTE.muted, 'left', '700');
      context.fillStyle = '#26303f';
      context.fillRect(x + 96, y - 2, w - 96, 10);
      context.fillStyle = p.stamina < 35 ? '#f59e0b' : '#34d399';
      context.fillRect(x + 96, y - 2, (w - 96) * (p.stamina / 100), 10);
    }
    // No controls hint down here: it used to overlap the crowd. The hints
    // live on the title screen only.
    if (state.message && state.phase !== 'goal') {
      text(state.message, midX, 96, 18, PALETTE.boardText, 'center', '700');
    }
    if (view.muted) text('Suara mati (M)', FIELD.width - 24, FIELD.height - 40, 13, PALETTE.muted, 'right');
  }

  function drawConfetti(now) {
    if (now > confettiUntil) {
      confetti.length = 0;
      return;
    }
    for (const c of confetti) {
      c.y += c.vy;
      c.x += c.vx;
      c.vy += 0.12;
      context.fillStyle = c.color;
      context.fillRect(c.x, c.y, 6, 9);
    }
  }

  function spawnConfetti() {
    const colors = ['#ffd166', '#ff6b35', '#0ea5b7', '#f8fafc', '#34d399'];
    for (let i = 0; i < 140; i += 1) {
      confetti.push({
        x: FIELD.width / 2 + (Math.random() - 0.5) * 500,
        y: 120 + Math.random() * 80,
        vx: (Math.random() - 0.5) * 3,
        vy: 1 + Math.random() * 2.5,
        color: colors[i % colors.length],
      });
    }
    confettiUntil = performance.now() + 2600;
  }

  function drawPanel(title, lines, prompt, lineSize) {
    const size = lineSize || 20;
    const height = 150 + lines.length * PANEL.line + 64;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    // A light dim and a semi-transparent panel: the pitch and the players
    // stay visible behind it instead of being hidden by a dark box.
    context.fillStyle = 'rgba(8,12,26,0.38)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = 'rgba(16,24,43,0.88)';
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 74, 46, PALETTE.text, 'center', '800');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + 132 + index * PANEL.line, size, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 36, 22, PALETTE.gold, 'center', '700');
  }

  function drawTitle(state, best, view) {
    drawPanel(
      'LAPANGAN SENJA',
      [
        'Sepak bola 5 lawan 5 di bawah lampu stadion.',
        'Garuda Senja melawan Pelita Malam — tiga menit, siapa paling banyak gol.',
        'Gerak: WASD / panah  ·  Tembak: tahan Spasi atau klik, lepas untuk menendang',
        'Umpan: K  ·  Sprint: Shift (pakai stamina)  ·  Ganti pemain: Q  ·  Jeda: P',
        best > 0 ? `Gol terbanyakmu sejauh ini: ${best}` : 'Belum ada gol? Tenang, kiper lawan juga gugup.',
      ],
      'Tekan Spasi atau klik untuk mulai',
    );
    // Difficulty buttons under the panel: 1 Santai, 2 Seru, 3 Sengit.
    const diff = DIFFICULTIES.find((d) => d.id === (view.difficulty || 'seru')) || DIFFICULTIES[1];
    const bw = 170;
    const bh = 46;
    const gap = 16;
    const total = DIFFICULTIES.length * bw + (DIFFICULTIES.length - 1) * gap;
    let bx = (FIELD.width - total) / 2;
    const by = FIELD.height - 108;
    for (const d of DIFFICULTIES) {
      const selected = d.id === diff.id;
      context.fillStyle = selected ? 'rgba(255,209,102,0.92)' : 'rgba(16,24,43,0.88)';
      context.fillRect(bx, by, bw, bh);
      context.strokeStyle = selected ? '#ffd166' : PALETTE.panelEdge;
      context.lineWidth = 2;
      context.strokeRect(bx, by, bw, bh);
      text(`${d.id === 'santai' ? '1' : d.id === 'seru' ? '2' : '3'}  ${d.label}`, bx + bw / 2, by + 29, 20, selected ? '#10182b' : PALETTE.text, 'center', '800');
      bx += bw + gap;
    }
    text(diff.hint, FIELD.width / 2, by + bh + 24, 15, PALETTE.muted, 'center', '600');
  }

  function drawOver(state, best) {
    const home = state.score[0];
    const away = state.score[1];
    const result = home > away ? 'GARUDA SENJA MENANG!' : away > home ? 'PELITA MALAM MENANG!' : 'HASIL SERI!';
    const totalPoss = Math.max(1, state.stats.possession[0] + state.stats.possession[1]);
    const possHome = Math.round((state.stats.possession[0] / totalPoss) * 100);
    drawPanel(
      'PELUIT PANJANG',
      [
        `${result}   ${home} – ${away}`,
        `Tembakan: ${state.stats.shots[0]} – ${state.stats.shots[1]}   ·   Umpan: ${state.stats.passes[0]} – ${state.stats.passes[1]}`,
        `Tekel: ${state.stats.tackles[0]} – ${state.stats.tackles[1]}   ·   Penguasaan bola: ${possHome}% – ${100 - possHome}%`,
        `Gol terbanyakmu: ${best}   ·   Waktu penuh: ${Math.floor(MATCH_SECONDS / 60)}:00`,
      ],
      'Tekan Spasi atau klik untuk main lagi',
      23,
    );
  }

  /** The charged shot being wound up: a power bar and an aim line over the shooter. */
  function drawCharge(state) {
    const charge = state.charge;
    if (!charge || charge.power <= 0) return;
    const p = state.players[state.controlled];
    if (!p || state.ball.owner !== p) return;
    const feet = project(p.x, p.y);
    const s = scaleAt(p.y);
    const w = 76;
    const h = 11;
    const x = feet.x - w / 2;
    // Below the shooter's feet, clear of the name label drawn above him.
    const y = feet.y + 12;
    // Aim line toward the mouse aim, or toward the goal mouth when there is none.
    const gx = p.team === 0 ? PITCH.right : PITCH.left;
    const gy = (PITCH.top + PITCH.bottom) / 2;
    const hasAim = charge.aimX !== undefined && charge.aimY !== undefined;
    const aim = project(hasAim ? charge.aimX : gx, hasAim ? charge.aimY : gy);
    context.strokeStyle = 'rgba(255,209,102,0.85)';
    context.lineWidth = 2;
    context.setLineDash([8, 6]);
    context.beginPath();
    context.moveTo(feet.x, feet.y - 20 * s);
    context.lineTo(aim.x, aim.y);
    context.stroke();
    context.setLineDash([]);
    // Power bar.
    context.fillStyle = 'rgba(10,16,32,0.9)';
    context.fillRect(x - 2, y - 2, w + 4, h + 4);
    context.fillStyle = '#26303f';
    context.fillRect(x, y, w, h);
    context.fillStyle = charge.power > 0.66 ? '#ef4444' : charge.power > 0.33 ? '#f59e0b' : '#34d399';
    context.fillRect(x, y, w * charge.power, h);
    text('TEMBAKAN', x + w / 2, y + h + 16, 11, '#ffffff', 'center', '800');
  }

  /** Paint one frame. `view` carries screen extras: {best, excite, muted}. */
  function draw(state, screen, view) {
    const now = performance.now();
    const excite = state.phase === 'goal' ? 1 : view.excite || 0;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawStands(now, excite);
    drawPitch();
    drawGoals();
    drawPlayers(state, now);
    drawBall(state);
    drawCharge(state);
    if (state.phase === 'goal') drawConfetti(now);
    if (screen === SCREEN_TITLE) {
      drawHud(state, view);
      drawTitle(state, view.best, view);
      return;
    }
    drawHud(state, view);
    if (screen === SCREEN_PAUSED) {
      drawPanel('JEDA', ['Pertandingan berhenti. Napas dulu, strategi diatur lagi.', 'Stamina pulih sedikit selama jeda.'], 'Tekan P untuk lanjut');
    } else if (screen === SCREEN_OVER) {
      drawOver(state, view.best);
    } else if (state.phase === 'goal') {
      // Banner, scorer line and score on three separate rows — nothing overlaps.
      context.textBaseline = 'alphabetic';
      text('GOOOL!', FIELD.width / 2, 190, 76, PALETTE.gold, 'center', '900');
      text(`${state.score[0]} – ${state.score[1]}`, FIELD.width / 2, 268, 48, PALETTE.text, 'center', '800');
      text(state.message, FIELD.width / 2, 322, 26, PALETTE.text, 'center', '700');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, spawnConfetti };
}
