// Drawing only: the world's state and the current screen in, pixels out.
// A floodlit night pitch in a 1280x720 playfield, scaled to fit the window:
// striped grass, marked areas, two goals with nets, stands full of crowd dots
// that jump when a goal goes in, a scoreboard with the clock, and panels for
// the title, pause, goal and full-time screens.

import { FIELD, FONT, GOAL, MATCH_SECONDS, PALETTE, PITCH, PLAYER, TEAMS } from './config.js';
import { DIFFICULTIES } from './difficulty.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, line: 32 };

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
      context.fillRect(PITCH.left + i * stripeW, PITCH.top, stripeW + 1, PITCH.bottom - PITCH.top);
    }
    context.strokeStyle = PALETTE.line;
    context.lineWidth = 3;
    context.strokeRect(PITCH.left, PITCH.top, PITCH.right - PITCH.left, PITCH.bottom - PITCH.top);
    // Halfway line and centre circle.
    const midX = (PITCH.left + PITCH.right) / 2;
    const midY = (PITCH.top + PITCH.bottom) / 2;
    context.beginPath();
    context.moveTo(midX, PITCH.top);
    context.lineTo(midX, PITCH.bottom);
    context.stroke();
    context.beginPath();
    context.arc(midX, midY, 78, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = PALETTE.line;
    context.beginPath();
    context.arc(midX, midY, 5, 0, Math.PI * 2);
    context.fill();
    // Penalty boxes and six-yard boxes, both ends.
    for (const side of [0, 1]) {
      const x0 = side === 0 ? PITCH.left : PITCH.right;
      const dir = side === 0 ? 1 : -1;
      context.strokeRect(Math.min(x0, x0 + dir * 150), midY - 150, 150, 300);
      context.strokeRect(Math.min(x0, x0 + dir * 62), midY - 82, 62, 164);
      context.beginPath();
      context.arc(x0 + dir * 108, midY, 4, 0, Math.PI * 2);
      context.fill();
      // Corner arcs.
      const cx = side === 0 ? PITCH.left : PITCH.right;
      for (const cy of [PITCH.top, PITCH.bottom]) {
        context.beginPath();
        context.arc(cx, cy, 18, 0, Math.PI * 2);
        context.stroke();
      }
    }
  }

  function drawGoals() {
    const midY = (PITCH.top + PITCH.bottom) / 2;
    for (const side of [0, 1]) {
      const x0 = side === 0 ? PITCH.left : PITCH.right;
      const dir = side === 0 ? -1 : 1;
      // Net.
      context.fillStyle = 'rgba(232,245,233,0.16)';
      context.fillRect(Math.min(x0, x0 + dir * GOAL.depth), midY - GOAL.half, GOAL.depth, GOAL.half * 2);
      context.strokeStyle = '#f8fafc';
      context.lineWidth = 4;
      context.strokeRect(Math.min(x0, x0 + dir * GOAL.depth), midY - GOAL.half, GOAL.depth, GOAL.half * 2);
      // Net mesh.
      context.strokeStyle = 'rgba(248,250,252,0.35)';
      context.lineWidth = 1;
      for (let i = 1; i < 4; i += 1) {
        const y = midY - GOAL.half + (i * GOAL.half * 2) / 4;
        context.beginPath();
        context.moveTo(Math.min(x0, x0 + dir * GOAL.depth), y);
        context.lineTo(Math.max(x0, x0 + dir * GOAL.depth), y);
        context.stroke();
      }
      context.strokeStyle = '#f8fafc';
      context.lineWidth = 4;
      context.beginPath();
      context.moveTo(x0, midY - GOAL.half);
      context.lineTo(x0, midY + GOAL.half);
      context.stroke();
    }
  }

  function drawPlayers(state, now) {
    const controlled = state.players[state.controlled];
    for (const p of state.players) {
      const team = TEAMS[p.team];
      // Shadow.
      context.fillStyle = PALETTE.shadow;
      context.beginPath();
      context.ellipse(p.x, p.y + PLAYER.radius + 2, PLAYER.radius, 5, 0, 0, Math.PI * 2);
      context.fill();
      // Selection ring for the controlled player.
      if (p === controlled) {
        context.strokeStyle = '#ffffff';
        context.lineWidth = 2.5;
        context.beginPath();
        context.arc(p.x, p.y, PLAYER.radius + 6, 0, Math.PI * 2);
        context.stroke();
        context.strokeStyle = team.trim;
        context.beginPath();
        context.arc(p.x, p.y, PLAYER.radius + 9, now / 300, now / 300 + Math.PI * 1.2);
        context.stroke();
      }
      // Shirt.
      context.fillStyle = team.color;
      context.beginPath();
      context.arc(p.x, p.y, PLAYER.radius, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = team.dark;
      context.lineWidth = 2;
      context.stroke();
      // Number.
      text(String(p.num), p.x, p.y + 5, 15, '#ffffff', 'center', '700');
      // Stamina arc under a tired player.
      if (p.stamina < 35) {
        context.strokeStyle = '#fbbf24';
        context.lineWidth = 3;
        context.beginPath();
        context.arc(p.x, p.y, PLAYER.radius + 3, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * p.stamina) / 100);
        context.stroke();
      }
      // Name of the controlled player.
      if (p === controlled) {
        text(`${p.name}  ·  ${p.role}`, p.x, p.y - PLAYER.radius - 10, 13, '#ffffff', 'center', '600');
      }
    }
  }

  function drawBall(state) {
    const ball = state.ball;
    // Shadow on the grass.
    context.fillStyle = PALETTE.shadow;
    context.beginPath();
    context.ellipse(ball.x, ball.y + 12, 12, 4.5, 0, 0, Math.PI * 2);
    context.fill();
    // Speed trail.
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 260) {
      context.strokeStyle = 'rgba(248,250,252,0.45)';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(ball.x - (ball.vx / speed) * 26, ball.y - (ball.vy / speed) * 26);
      context.lineTo(ball.x, ball.y);
      context.stroke();
    }
    context.fillStyle = PALETTE.ball;
    context.beginPath();
    context.arc(ball.x, ball.y, 9, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#1e293b';
    context.lineWidth = 1.5;
    context.stroke();
    context.fillStyle = '#1e293b';
    context.beginPath();
    context.arc(ball.x - 2, ball.y - 1, 2.6, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(ball.x + 4, ball.y + 3, 1.6, 0, Math.PI * 2);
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
    const w = 76;
    const h = 11;
    const x = p.x - w / 2;
    // Below the shooter, clear of the name label drawn above him.
    const y = p.y + PLAYER.radius + 16;
    // Aim line toward the mouse aim, or toward the goal mouth when there is none.
    const gx = p.team === 0 ? PITCH.right : PITCH.left;
    const gy = (PITCH.top + PITCH.bottom) / 2;
    const hasAim = charge.aimX !== undefined && charge.aimY !== undefined;
    const ax = hasAim ? charge.aimX : gx;
    const ay = hasAim ? charge.aimY : gy;
    context.strokeStyle = 'rgba(255,209,102,0.85)';
    context.lineWidth = 2;
    context.setLineDash([8, 6]);
    context.beginPath();
    context.moveTo(p.x, p.y);
    context.lineTo(ax, ay);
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
