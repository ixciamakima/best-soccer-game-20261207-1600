// Drawing only: the world's state and the current screen in, pixels out. The
// 1280x720 field is scaled to fit the window and centred, the margin filled with
// the backdrop colour. Canvas shapes and text throughout: the striped pitch and
// its markings, the nets, the crowd in the stands, the two kits, the ball with
// its shadow and trail, the scoreboard, the banners and the panels. Text that
// holds a number is rebuilt only when the number changes, so a frame allocates
// almost nothing.

import { FIELD, FONT, GOAL, MATCH_SECONDS, PALETTE, PITCH, PLAYER, TEAMS } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const GOAL_Y = PITCH.y + PITCH.height / 2;
const LEFT_LINE = PITCH.x;
const RIGHT_LINE = PITCH.x + PITCH.width;
const TOP_LINE = PITCH.y;
const BOTTOM_LINE = PITCH.y + PITCH.height;
const CENTRE_X = PITCH.x + PITCH.width / 2;
const CENTRE_Y = PITCH.y + PITCH.height / 2;

/** A tiny deterministic hash so the crowd's layout never changes between frames. */
function hash01(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

const CROWD_COLOURS = [PALETTE.crowdA, PALETTE.crowdB, PALETTE.crowdC, PALETTE.crowdD, '#f5f0e6'];

function buildCrowd() {
  const dots = [];
  let n = 0;
  const add = (x, y) => {
    dots.push({ x, y, c: CROWD_COLOURS[Math.floor(hash01(n) * CROWD_COLOURS.length)], ph: hash01(n + 500) * Math.PI * 2, s: 2.4 + hash01(n + 900) * 2.2 });
    n += 1;
  };
  for (let x = 14; x < 1266; x += 11) {
    for (let y = 14; y < 84; y += 12) add(x + hash01(n) * 6, y + hash01(n + 7) * 5);
    for (let y = 640; y < 708; y += 12) add(x + hash01(n) * 6, y + hash01(n + 7) * 5);
  }
  for (let y = 110; y < 612; y += 12) {
    for (let x = 12; x < 76; x += 11) add(x + hash01(n) * 6, y + hash01(n + 7) * 5);
    for (let x = 1206; x < 1270; x += 11) add(x + hash01(n) * 6, y + hash01(n + 7) * 5);
  }
  return dots;
}

function formatClock(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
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
  const crowd = buildCrowd();
  const clockLabel = cachedLabel('');
  const homeLabel = cachedLabel('');
  const awayLabel = cachedLabel('');
  const fonts = new Map();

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

  /** Screen pixels (from a mouse click) back into field coordinates. */
  function toField(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const px = ((clientX - rect.left) / rect.width) * canvas.width;
    const py = ((clientY - rect.top) / rect.height) * canvas.height;
    return { x: (px - view.x) / view.scale, y: (py - view.y) / view.scale };
  }

  function text(value, x, y, size, color, align, weight) {
    const key = `${size}|${weight || ''}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? weight + ' ' : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  function drawCrowd(now, excite) {
    for (let i = 0; i < crowd.length; i += 1) {
      const d = crowd[i];
      const bounce = excite > 0.4 ? Math.abs(Math.sin(now * 9 + d.ph)) * 7 * excite : Math.abs(Math.sin(now * 2 + d.ph)) * 1.5;
      context.fillStyle = d.c;
      context.beginPath();
      context.arc(d.x, d.y - bounce, d.s, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawPitch() {
    // Stripes down the length of the pitch.
    const stripes = 11;
    const stripeW = PITCH.width / stripes;
    for (let i = 0; i < stripes; i += 1) {
      context.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      context.fillRect(PITCH.x + i * stripeW, PITCH.y, stripeW + 1, PITCH.height);
    }
    context.strokeStyle = PALETTE.line;
    context.lineWidth = 3;
    context.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    // Halfway line and centre circle.
    context.beginPath();
    context.moveTo(CENTRE_X, TOP_LINE);
    context.lineTo(CENTRE_X, BOTTOM_LINE);
    context.stroke();
    context.beginPath();
    context.arc(CENTRE_X, CENTRE_Y, 78, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = PALETTE.line;
    context.beginPath();
    context.arc(CENTRE_X, CENTRE_Y, 4, 0, Math.PI * 2);
    context.fill();
    // Penalty boxes, six-yard boxes and arcs, both ends.
    for (const side of [1, -1]) {
      const gx = side === 1 ? LEFT_LINE : RIGHT_LINE;
      const boxW = 148;
      const boxH = 300;
      const sixW = 62;
      const sixH = 170;
      context.strokeRect(side === 1 ? gx : gx - boxW, CENTRE_Y - boxH / 2, boxW, boxH);
      context.strokeRect(side === 1 ? gx : gx - sixW, CENTRE_Y - sixH / 2, sixW, sixH);
      context.beginPath();
      context.arc(side === 1 ? gx + boxW : gx - boxW, CENTRE_Y, 64, side === 1 ? -Math.PI / 3 : Math.PI - Math.PI / 3, side === 1 ? Math.PI / 3 : Math.PI + Math.PI / 3);
      context.stroke();
      // Penalty spot.
      context.beginPath();
      context.arc(side === 1 ? gx + 108 : gx - 108, CENTRE_Y, 4, 0, Math.PI * 2);
      context.fill();
      // Corner arcs.
      for (const cy of [TOP_LINE, BOTTOM_LINE]) {
        context.beginPath();
        context.arc(gx, cy, 18, 0, Math.PI * 2);
        context.stroke();
      }
    }
  }

  function drawGoal(side) {
    const gx = side === 1 ? LEFT_LINE : RIGHT_LINE;
    const netX0 = side === 1 ? gx - GOAL.depth : gx;
    const netX1 = side === 1 ? gx : gx + GOAL.depth;
    // Net: a pale mesh behind the mouth.
    context.fillStyle = 'rgba(255,255,255,0.10)';
    context.fillRect(netX0, GOAL_Y - GOAL.halfHeight, GOAL.depth, GOAL.halfHeight * 2);
    context.strokeStyle = PALETTE.net;
    context.lineWidth = 1;
    for (let x = netX0; x <= netX1; x += 8) {
      context.beginPath();
      context.moveTo(x, GOAL_Y - GOAL.halfHeight);
      context.lineTo(x, GOAL_Y + GOAL.halfHeight);
      context.stroke();
    }
    for (let y = GOAL_Y - GOAL.halfHeight; y <= GOAL_Y + GOAL.halfHeight; y += 8) {
      context.beginPath();
      context.moveTo(netX0, y);
      context.lineTo(netX1, y);
      context.stroke();
    }
    // Posts and crossbar.
    context.fillStyle = PALETTE.post;
    context.fillRect(gx - 3, GOAL_Y - GOAL.halfHeight - 3, 6, GOAL.halfHeight * 2 + 6);
    context.beginPath();
    context.arc(gx, GOAL_Y - GOAL.halfHeight, 5, 0, Math.PI * 2);
    context.arc(gx, GOAL_Y + GOAL.halfHeight, 5, 0, Math.PI * 2);
    context.fill();
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      context.globalAlpha = alpha;
      if (p.kind === 'confetti') {
        context.fillStyle = p.colour;
        context.fillRect(p.x - p.size / 2, p.y - p.z - p.size / 2, p.size, p.size * 0.6);
      } else {
        context.fillStyle = p.colour;
        context.beginPath();
        context.arc(p.x, p.y - p.z, p.size, 0, Math.PI * 2);
        context.fill();
      }
    }
    context.globalAlpha = 1;
  }

  function drawPlayer(p, isControlled, now, charge) {
    const team = TEAMS[p.team];
    // Shadow.
    context.fillStyle = PALETTE.shadow;
    context.beginPath();
    context.ellipse(p.x, p.y + PLAYER.radius * 0.8, PLAYER.radius * 0.95, PLAYER.radius * 0.42, 0, 0, Math.PI * 2);
    context.fill();
    // Controlled player: a bright ring and a stamina bar.
    if (isControlled) {
      context.strokeStyle = PALETTE.gold;
      context.lineWidth = 3;
      context.beginPath();
      context.arc(p.x, p.y, PLAYER.radius + 6, 0, Math.PI * 2);
      context.stroke();
      const w = 40;
      const x0 = p.x - w / 2;
      const y0 = p.y - PLAYER.radius - 16;
      context.fillStyle = 'rgba(0,0,0,0.55)';
      roundRect(x0 - 1, y0 - 1, w + 2, 7, 3);
      context.fill();
      context.fillStyle = p.stamina > 30 ? '#7be495' : '#ff8a5c';
      roundRect(x0, y0, Math.max(0, (w * p.stamina) / 100), 5, 2);
      context.fill();
      // Shot charge ring while Space is held.
      if (charge > 0) {
        context.strokeStyle = PALETTE.gold;
        context.lineWidth = 4;
        context.beginPath();
        context.arc(p.x, p.y, PLAYER.radius + 11, -Math.PI / 2, -Math.PI / 2 + charge * Math.PI * 2);
        context.stroke();
      }
    }
    // Kit: a shirt circle, darker shorts arc, and the number.
    const shirt = p.role === 'GK' ? '#ffd23f' : team.shirt;
    const dark = p.role === 'GK' ? '#c79a12' : team.shirtDark;
    context.fillStyle = shirt;
    context.beginPath();
    context.arc(p.x, p.y, PLAYER.radius, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = dark;
    context.lineWidth = 2.5;
    context.beginPath();
    context.arc(p.x, p.y, PLAYER.radius - 1.5, 0, Math.PI * 2);
    context.stroke();
    // Facing tick: where the player is looking (and will dribble).
    context.strokeStyle = 'rgba(255,255,255,0.9)';
    context.lineWidth = 2.5;
    context.beginPath();
    context.moveTo(p.x, p.y);
    context.lineTo(p.x + p.fx * (PLAYER.radius + 5), p.y + p.fy * (PLAYER.radius + 5));
    context.stroke();
    text(String(p.num), p.x, p.y + 4, 12, '#ffffff', 'center', '700');
  }

  function drawBall(ball, now) {
    const speed = Math.hypot(ball.vx, ball.vy);
    // Motion trail when the ball is flying.
    if (speed > 420) {
      context.strokeStyle = 'rgba(255,255,255,0.35)';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(ball.x - (ball.vx / speed) * 34, ball.y - ball.z - (ball.vy / speed) * 34);
      context.lineTo(ball.x, ball.y - ball.z);
      context.stroke();
    }
    // Shadow on the ground, shrinking as the ball rises.
    const shrink = Math.max(0.35, 1 - ball.z / 260);
    context.fillStyle = PALETTE.shadow;
    context.beginPath();
    context.ellipse(ball.x, ball.y + 4, 9 * shrink, 4 * shrink, 0, 0, Math.PI * 2);
    context.fill();
    // The ball itself, lifted by its height.
    const by = ball.y - ball.z;
    context.fillStyle = PALETTE.ball;
    context.beginPath();
    context.arc(ball.x, by, 7, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = 'rgba(0,0,0,0.25)';
    context.lineWidth = 1;
    context.beginPath();
    context.arc(ball.x, by, 7, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = PALETTE.ballPanel;
    context.beginPath();
    context.arc(ball.x, by, 2.6, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(ball.x - 4.4, by - 3, 1.4, 0, Math.PI * 2);
    context.arc(ball.x + 4.4, by + 3, 1.4, 0, Math.PI * 2);
    context.fill();
  }

  function drawScoreboard(state, view) {
    const w = 560;
    const h = 52;
    const x = (FIELD.width - w) / 2;
    const y = 14;
    context.fillStyle = PALETTE.hud;
    roundRect(x, y, w, h, 10);
    context.fill();
    context.strokeStyle = PALETTE.hudEdge;
    context.lineWidth = 2;
    roundRect(x, y, w, h, 10);
    context.stroke();
    context.textBaseline = 'alphabetic';
    text(homeLabel(TEAMS.home.short), x + 26, y + 33, 22, '#ff8a80', 'left', '800');
    text(String(state.score.home), x + 150, y + 34, 30, PALETTE.text, 'center', '800');
    text('-', x + w / 2, y + 34, 26, PALETTE.muted, 'center', '800');
    text(String(state.score.away), x + w - 150, y + 34, 30, PALETTE.text, 'center', '800');
    text(awayLabel(TEAMS.away.short), x + w - 26, y + 33, 22, PALETTE.blue, 'right', '800');
    // The clock sits in the middle of the board.
    const clock = state.phase === 'fulltime' ? 'FT' : clockLabel(formatClock(state.clock));
    text(clock, x + w / 2, y + 33, 24, state.clock <= 15 && state.phase !== 'fulltime' ? '#ff8a7a' : PALETTE.text, 'center', '800');
    // Match minute underneath the clock: a 2-minute match reads as a 90-minute one.
    const played = MATCH_SECONDS - state.clock;
    const minute = Math.min(90, 1 + Math.floor((played / MATCH_SECONDS) * 90));
    text(`${minute}'`, x + w / 2, y + h + 18, 13, PALETTE.muted, 'center', '700');
    // Difficulty and mute, top corners, on a dark pill so the crowd never swallows them.
    context.fillStyle = 'rgba(0,0,0,0.5)';
    roundRect(10, 22, 92, 26, 8);
    context.fill();
    roundRect(FIELD.width - 132, 22, 122, 26, 8);
    context.fill();
    text(view.difficulty.toUpperCase(), 18, 40, 15, PALETTE.muted, 'left', '700');
    text(view.muted ? 'MUTED (M)' : 'SOUND ON (M)', FIELD.width - 18, 40, 15, PALETTE.muted, 'right', '700');
  }

  function drawBanner(state) {
    if (state.banner.timer <= 0 || !state.banner.text) return;
    const alpha = Math.min(1, state.banner.timer * 2);
    context.globalAlpha = alpha;
    context.textBaseline = 'alphabetic';
    if (state.banner.kind === 'goal') {
      context.fillStyle = 'rgba(0,0,0,0.45)';
      roundRect(FIELD.width / 2 - 260, 250, 520, 110, 16);
      context.fill();
      text(state.banner.text, FIELD.width / 2, 316, 64, PALETTE.gold, 'center', '900');
      text(state.banner.sub, FIELD.width / 2, 348, 22, PALETTE.text, 'center', '700');
    } else if (state.banner.kind === 'fulltime') {
      context.fillStyle = 'rgba(0,0,0,0.5)';
      roundRect(FIELD.width / 2 - 300, 240, 600, 120, 16);
      context.fill();
      text(state.banner.text, FIELD.width / 2, 306, 56, PALETTE.text, 'center', '900');
      text(state.banner.sub, FIELD.width / 2, 340, 22, PALETTE.gold, 'center', '700');
    } else {
      text(state.banner.text, FIELD.width / 2, 200, 40, PALETTE.text, 'center', '900');
      text(state.banner.sub, FIELD.width / 2, 232, 20, PALETTE.muted, 'center', '700');
    }
    context.globalAlpha = 1;
  }

  function drawTicker(state) {
    context.textBaseline = 'alphabetic';
    // A dark pill behind the line so it reads over the busy crowd.
    context.font = `600 16px ${FONT}`;
    const w = context.measureText(state.ticker).width;
    context.fillStyle = 'rgba(0,0,0,0.45)';
    roundRect(FIELD.width / 2 - w / 2 - 14, FIELD.height - 40, w + 28, 26, 8);
    context.fill();
    text(state.ticker, FIELD.width / 2, FIELD.height - 22, 16, PALETTE.text, 'center', '600');
  }

  function drawHint(view) {
    if (!view.showHint) return;
    context.textBaseline = 'alphabetic';
    text('WASD / Arrows move  ·  SPACE shoot (hold to charge)  ·  X pass  ·  Click to pass there  ·  SHIFT sprint  ·  P pause  ·  R restart',
      FIELD.width / 2, PITCH.y + PITCH.height + 22, 15, 'rgba(245,247,242,0.85)', 'center', '600');
  }

  function drawPanel(title, lines, prompt, accent) {
    const width = 640;
    const lineH = 30;
    const height = 150 + lines.length * lineH + 64;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    roundRect(x, y, width, height, 18);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    roundRect(x, y, width, height, 18);
    context.stroke();
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 72, 46, accent || PALETTE.text, 'center', '900');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], FIELD.width / 2, y + 122 + i * lineH, 20, PALETTE.muted, 'center', '600');
    }
    if (prompt) text(prompt, FIELD.width / 2, y + height - 26, 22, PALETTE.gold, 'center', '800');
  }

  function drawTitle(state, view) {
    const diffs = ['easy', 'normal', 'hard'];
    const labels = ['1 · Easy', '2 · Normal', '3 · Hard'];
    const lines = [
      '5-a-side football. Two minutes. One winner.',
      'Red Comets vs Blue Meteors — you are the Red Comets.',
      '',
      'Move WASD / Arrows · SPACE shoot (hold to charge) · X pass',
      'Click the pitch to pass there · SHIFT sprint · P pause · R restart',
      '',
      'Pick a difficulty:',
    ];
    drawPanel('GOLAZO ARENA', lines, 'Press SPACE or click to kick off', PALETTE.gold);
    // Difficulty boxes under the panel's text.
    const boxW = 150;
    const boxH = 44;
    const gap = 18;
    const total = diffs.length * boxW + (diffs.length - 1) * gap;
    let bx = (FIELD.width - total) / 2;
    const by = FIELD.height / 2 + 118;
    for (let i = 0; i < diffs.length; i += 1) {
      const selected = view.difficulty === diffs[i];
      context.fillStyle = selected ? PALETTE.gold : 'rgba(255,255,255,0.08)';
      roundRect(bx, by, boxW, boxH, 10);
      context.fill();
      if (selected) {
        context.strokeStyle = '#fff';
        context.lineWidth = 2;
        roundRect(bx, by, boxW, boxH, 10);
        context.stroke();
      }
      text(labels[i], bx + boxW / 2, by + 29, 19, selected ? '#1c1c22' : PALETTE.text, 'center', '800');
      bx += boxW + gap;
    }
    if (view.best) {
      text(view.best, FIELD.width / 2, by + boxH + 34, 17, PALETTE.muted, 'center', '600');
    }
  }

  function drawOver(state, view) {
    const home = state.score.home;
    const away = state.score.away;
    const result = home > away ? 'YOU WIN!' : home < away ? 'YOU LOSE' : 'DRAW';
    const accent = home > away ? PALETTE.gold : home < away ? '#ff8a7a' : PALETTE.text;
    const s = state.stats.home;
    const a = state.stats.away;
    const possH = s.possession + a.possession > 0 ? Math.round((s.possession / (s.possession + a.possession)) * 100) : 50;
    const lines = [
      `${TEAMS.home.name} ${home} - ${away} ${TEAMS.away.name}`,
      '',
      `Shots        ${s.shots}  —  ${a.shots}`,
      `On target    ${s.onTarget}  —  ${a.onTarget}`,
      `Passes       ${s.passes}  —  ${a.passes}`,
      `Tackles      ${s.tackles}  —  ${a.tackles}`,
      `Possession   ${possH}%  —  ${100 - possH}%`,
    ];
    drawPanel(result, lines, 'Press SPACE or click to play again', accent);
  }

  /** Paint one frame: stands and crowd, pitch, goals, players, ball, HUD, panels. */
  function draw(state, screen, view) {
    const now = view.now || 0;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    // Stands.
    context.fillStyle = PALETTE.stand;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    drawCrowd(now, state.crowdExcite);
    context.strokeStyle = PALETTE.standEdge;
    context.lineWidth = 2;
    context.strokeRect(4, 4, FIELD.width - 8, FIELD.height - 8);
    drawPitch();
    drawGoal(1);
    drawGoal(-1);
    // Players, far side first so the near side overlaps naturally.
    const sorted = [...state.players].sort((a, b) => a.y - b.y);
    for (const p of sorted) {
      const idx = state.players.indexOf(p);
      drawPlayer(p, screen === SCREEN_PLAY && idx === state.controlledIndex, now, screen === SCREEN_PLAY && idx === state.controlledIndex ? view.charge || 0 : 0);
    }
    drawBall(state.ball, now);
    drawParticles(state);
    if (screen === SCREEN_TITLE) {
      // The cover shows the whole match at a glance: board and clock included.
      drawScoreboard(state, view);
      drawTitle(state, view);
      return;
    }
    drawScoreboard(state, view);
    if (screen !== SCREEN_OVER) drawBanner(state);
    drawTicker(state);
    if (screen === SCREEN_PLAY) drawHint(view);
    if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', ['Take a breath. The match waits for you.'], 'Press P to resume', PALETTE.text);
    } else if (screen === SCREEN_OVER) {
      drawOver(state, view);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, toField };
}
