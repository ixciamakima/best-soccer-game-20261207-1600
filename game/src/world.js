// The match rules and state, with no drawing and no browser in it: the players, the
// ball and its physics, goals and restarts, the clock, the stats and the crowd's
// excitement. step() advances one fixed step from the orders each side gives its
// players and returns what happened as bit flags, so the caller can react — whistle,
// cheer, banner — without the world knowing about screens or sound.

import {
  BALL,
  COMMENTARY,
  DIFFICULTY,
  FORMATION,
  GOAL,
  MATCH_SECONDS,
  PITCH,
  PLAYER,
  SHOOT,
  TEAMS,
} from './config.js';
import { pick, range } from './random.js';

export const EVENT_GOAL = 1;
export const EVENT_SAVE = 2;
export const EVENT_POST = 4;
export const EVENT_OUT = 8;
export const EVENT_TACKLE = 16;
export const EVENT_FULLTIME = 32;
export const EVENT_KICKOFF = 64;
export const EVENT_SHOT = 128;

export const PHASE_KICKOFF = 'kickoff';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_RESTART = 'restart';
export const PHASE_FULLTIME = 'fulltime';

const CENTRE = { x: PITCH.x + PITCH.width / 2, y: PITCH.y + PITCH.height / 2 };
const GOAL_Y = PITCH.y + PITCH.height / 2;
const LEFT_LINE = PITCH.x;
const RIGHT_LINE = PITCH.x + PITCH.width;
const TOP_LINE = PITCH.y;
const BOTTOM_LINE = PITCH.y + PITCH.height;

function blankStats() {
  return { shots: 0, onTarget: 0, passes: 0, tackles: 0, possession: 0 };
}

export function goalTarget(teamKey) {
  // The goal the team attacks: home shoots right, away shoots left.
  const x = TEAMS[teamKey].attack === 1 ? RIGHT_LINE : LEFT_LINE;
  return { x, y: GOAL_Y };
}

export function ownGoalTarget(teamKey) {
  const x = TEAMS[teamKey].attack === 1 ? LEFT_LINE : RIGHT_LINE;
  return { x, y: GOAL_Y };
}

export function createWorld(random) {
  const players = [];
  for (const teamKey of ['home', 'away']) {
    for (let i = 0; i < FORMATION.length; i += 1) {
      players.push({
        team: teamKey,
        role: FORMATION[i].role,
        num: i + 1,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        fx: TEAMS[teamKey].attack,
        fy: 0,
        stamina: PLAYER.staminaMax,
        tackleCd: 0,
        pressTime: 0,
        homeX: 0,
        homeY: 0,
        react: 0,
        controlled: false,
      });
    }
  }

  const ball = { x: CENTRE.x, y: CENTRE.y, z: 0, vx: 0, vy: 0, vz: 0, owner: null, lastTouch: null };
  const particles = [];
  let lastOwner = null;
  let ownerTime = 0;
  const state = {
    players,
    ball,
    particles,
    score: { home: 0, away: 0 },
    clock: MATCH_SECONDS,
    phase: PHASE_KICKOFF,
    phaseTimer: 1.2,
    difficulty: 'normal',
    stats: { home: blankStats(), away: blankStats() },
    banner: { text: '', sub: '', timer: 0, kind: '' },
    ticker: 'Welcome to Golazo Arena!',
    crowdExcite: 0.25,
    controlledIndex: 4,
    goalScorer: null,
    lastEvent: 0,
    // Seconds after a kick-off or restart during which nobody can be tackled:
    // the taker gets a fair moment to play the ball.
    grace: 0,
  };

  function formationSpot(player) {
    const slot = FORMATION[player.num - 1];
    const attack = TEAMS[player.team].attack;
    // Formation fractions are given attacking right; mirror them for the away side.
    const fx = attack === 1 ? slot.fx : 1 - slot.fx;
    return {
      x: PITCH.x + fx * PITCH.width,
      y: PITCH.y + slot.fy * PITCH.height,
    };
  }

  function placeForKickoff(kickoffTeam) {
    for (const p of players) {
      const spot = formationSpot(p);
      p.x = spot.x;
      p.y = spot.y;
      p.homeX = spot.x;
      p.homeY = spot.y;
      p.vx = 0;
      p.vy = 0;
      p.stamina = PLAYER.staminaMax;
      p.tackleCd = 0;
      p.pressTime = 0;
      p.fx = TEAMS[p.team].attack;
      p.fy = 0;
      p.react = 0;
    }
    // The kick-off goes to the conceding team's striker, stood over the ball.
    const taker = players.find((p) => p.team === kickoffTeam && p.role === 'FW');
    taker.x = CENTRE.x - TEAMS[kickoffTeam].attack * 26;
    taker.y = CENTRE.y;
    ball.x = CENTRE.x;
    ball.y = CENTRE.y;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.owner = taker;
    ball.lastTouch = kickoffTeam;
    state.phase = PHASE_KICKOFF;
    state.phaseTimer = 1.2;
    state.controlledIndex = players.indexOf(players.find((p) => p.team === 'home' && p.role === 'FW'));
  }

  function reset(difficulty) {
    state.difficulty = difficulty in DIFFICULTY ? difficulty : 'normal';
    state.score.home = 0;
    state.score.away = 0;
    state.clock = MATCH_SECONDS;
    state.stats.home = blankStats();
    state.stats.away = blankStats();
    state.banner = { text: '', sub: '', timer: 0, kind: '' };
    state.ticker = pick(random, COMMENTARY.kickoff);
    state.crowdExcite = 0.3;
    state.goalScorer = null;
    particles.length = 0;
    placeForKickoff('home');
  }

  function showBanner(text, sub, kind, seconds) {
    state.banner = { text, sub, timer: seconds, kind };
  }

  function spawnConfetti(x, y, teamKey) {
    const colours = teamKey === 'home'
      ? ['#e23b3b', '#ffd23f', '#ffffff']
      : ['#2f6fe0', '#7fe3ff', '#ffffff'];
    for (let i = 0; i < 130; i += 1) {
      particles.push({
        x: x + range(random, -30, 30),
        y: y + range(random, -50, 50),
        z: range(random, 0, 90),
        vx: range(random, -160, 160),
        vy: range(random, -220, 40),
        vz: range(random, 60, 320),
        life: range(random, 0.9, 1.8),
        maxLife: 1.8,
        colour: colours[i % colours.length],
        size: range(random, 3, 6),
        kind: 'confetti',
      });
    }
  }

  function spawnDust(x, y) {
    for (let i = 0; i < 6; i += 1) {
      particles.push({
        x: x + range(random, -6, 6),
        y: y + range(random, -6, 6),
        z: 0,
        vx: range(random, -40, 40),
        vy: range(random, -40, 40),
        vz: range(random, 20, 70),
        life: 0.4,
        maxLife: 0.4,
        colour: 'rgba(255,255,255,0.5)',
        size: 3,
        kind: 'dust',
      });
    }
  }

  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vz -= 520 * dt;
      if (p.z < 0) {
        p.z = 0;
        p.vz *= -0.4;
      }
      p.vx *= 1 - 0.6 * dt;
      p.vy *= 1 - 0.6 * dt;
    }
  }

  /** The nearest player of `teamKey` to a point; keepers only when `keepers` is set. */
  function nearestPlayer(teamKey, x, y, keepers) {
    let best = null;
    let bestDist = Infinity;
    for (const p of players) {
      if (p.team !== teamKey) continue;
      if (!keepers && p.role === 'GK') continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    return best;
  }

  function switchControlled() {
    if (ball.owner && ball.owner.team === 'home') {
      state.controlledIndex = players.indexOf(ball.owner);
      return;
    }
    const near = nearestPlayer('home', ball.x, ball.y, false);
    if (near) state.controlledIndex = players.indexOf(near);
  }

  function movePlayer(p, order, dt, speedMult) {
    const sprinting = order.sprint && p.stamina > 1;
    let max = PLAYER.maxSpeed * speedMult * (sprinting ? PLAYER.sprintMult : 1);
    if (ball.owner === p) max *= 0.94; // dribbling is a touch slower than running free
    const wantVx = order.mx * max;
    const wantVy = order.my * max;
    const k = Math.min(1, (PLAYER.accel / max) * dt);
    p.vx += (wantVx - p.vx) * k;
    p.vy += (wantVy - p.vy) * k;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    // Keep everyone on the pitch, with a little room outside for restarts.
    p.x = Math.max(PITCH.x - 14, Math.min(PITCH.x + PITCH.width + 14, p.x));
    p.y = Math.max(PITCH.y - 14, Math.min(PITCH.y + PITCH.height + 14, p.y));
    if (Math.hypot(p.vx, p.vy) > 12) {
      p.fx = p.vx / Math.hypot(p.vx, p.vy);
      p.fy = p.vy / Math.hypot(p.vx, p.vy);
    }
    if (sprinting && Math.hypot(p.vx, p.vy) > 60) {
      p.stamina = Math.max(0, p.stamina - PLAYER.staminaDrain * dt);
    } else {
      p.stamina = Math.min(PLAYER.staminaMax, p.stamina + PLAYER.staminaRegen * dt);
    }
    if (p.tackleCd > 0) p.tackleCd -= dt;
    if (p.react > 0) p.react -= dt;
  }

  function kickBall(from, tx, ty, speed, lift) {
    const dx = tx - ball.x;
    const dy = ty - ball.y;
    const len = Math.hypot(dx, dy) || 1;
    ball.vx = (dx / len) * speed;
    ball.vy = (dy / len) * speed;
    ball.vz = lift;
    ball.owner = null;
    ball.lastTouch = from.team;
    spawnDust(ball.x, ball.y);
  }

  /** A shot at the goal `teamKey` attacks, with `power` 0..1. Returns the event flags. */
  function shoot(p, power) {
    const target = goalTarget(p.team);
    const diff = DIFFICULTY[state.difficulty];
    const dist = Math.hypot(target.x - ball.x, target.y - ball.y);
    const spread = SHOOT.aimSpread * (0.4 + power) * (0.5 + diff.shotError) * (dist / 700 + 0.4);
    const aimY = target.y + (random() * 2 - 1) * GOAL.halfHeight * (0.75 + spread * 2.2);
    const aimX = target.x;
    const speed = BALL.shotSpeed * (0.55 + 0.45 * power);
    state.stats[p.team].shots += 1;
    if (Math.abs(aimY - GOAL_Y) < GOAL.halfHeight) state.stats[p.team].onTarget += 1;
    kickBall(p, aimX, aimY, speed, 150 + 260 * power);
    return EVENT_SHOT;
  }

  /** A pass toward a point, or to the best teammate in that direction. */
  function passBall(p, tx, ty) {
    const dist = Math.hypot(tx - ball.x, ty - ball.y);
    const speed = Math.min(BALL.maxSpeed, BALL.passSpeed + dist * 0.55);
    state.stats[p.team].passes += 1;
    kickBall(p, tx, ty, speed, 55);
  }

  /** The best pass target for `p`: the teammate furthest upfield who is open. */
  function bestPassTarget(p) {
    const attack = TEAMS[p.team].attack;
    let best = null;
    let bestScore = -Infinity;
    for (const mate of players) {
      if (mate.team !== p.team || mate === p) continue;
      const upfield = (mate.x - p.x) * attack;
      const dist = Math.hypot(mate.x - p.x, mate.y - p.y);
      if (dist < 30 || dist > 620) continue;
      let pressure = 0;
      for (const foe of players) {
        if (foe.team === p.team) continue;
        pressure += Math.max(0, 120 - Math.hypot(foe.x - mate.x, foe.y - mate.y));
      }
      const score = upfield * 1.4 - pressure * 0.6 - dist * 0.25;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    return best;
  }

  function tryTackles(dt) {
    let events = 0;
    if (state.grace > 0) return events;
    const carrier = ball.owner;
    if (!carrier) return events;
    for (const foe of players) {
      if (foe.team === carrier.team || foe.tackleCd > 0) continue;
      const d = Math.hypot(foe.x - carrier.x, foe.y - carrier.y);
      if (d < PLAYER.tackleRadius) {
        foe.pressTime += dt;
        if (foe.pressTime > 0.32) {
          // Won the ball: the tackler takes it and the carrier stumbles.
          ball.owner = foe;
          ball.lastTouch = foe.team;
          foe.tackleCd = PLAYER.tackleCooldown;
          foe.pressTime = 0;
          carrier.pressTime = 0;
          state.stats[foe.team].tackles += 1;
          state.ticker = pick(random, COMMENTARY.tackle);
          events |= EVENT_TACKLE;
          break;
        }
      } else {
        foe.pressTime = Math.max(0, foe.pressTime - dt * 2);
      }
    }
    return events;
  }

  function tryControl() {
    // A loose ball is trapped by the nearest player who reaches it slowly enough.
    // A keeper smothers a fast shot instead: that is a save.
    if (ball.owner || ball.z > 26) return 0;
    const speed = Math.hypot(ball.vx, ball.vy);
    let best = null;
    let bestDist = Infinity;
    for (const p of players) {
      const d = Math.hypot(p.x - ball.x, p.y - ball.y);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    if (!best || bestDist > (best.role === 'GK' ? PLAYER.controlRadius + 16 : PLAYER.controlRadius + 6)) return 0;
    if (best.role === 'GK' && speed > 300) {
      ball.owner = best;
      ball.lastTouch = best.team;
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
      state.ticker = pick(random, COMMENTARY.save);
      return EVENT_SAVE;
    }
    if (speed < 340) {
      ball.owner = best;
      ball.lastTouch = best.team;
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
    }
    return 0;
  }

  function goalScored(teamKey) {
    state.score[teamKey] += 1;
    state.goalScorer = teamKey;
    state.crowdExcite = 1;
    state.phase = PHASE_GOAL;
    state.phaseTimer = 2.4;
    const scorer = TEAMS[teamKey].name;
    const other = TEAMS[teamKey === 'home' ? 'away' : 'home'].name;
    showBanner('GOAL!', `${scorer} ${state.score.home} - ${state.score.away} ${other}`, 'goal', 2.4);
    state.ticker = pick(random, COMMENTARY.goal);
    const gx = teamKey === 'home' ? RIGHT_LINE : LEFT_LINE;
    spawnConfetti(gx, GOAL_Y, teamKey);
    return EVENT_GOAL;
  }

  function restartFor(teamKey, kind, spot) {
    state.phase = PHASE_RESTART;
    state.phaseTimer = 1.0;
    showBanner(kind, `${TEAMS[teamKey].name} ball`, 'restart', 1.0);
    state.restart = { team: teamKey, x: spot.x, y: spot.y };
    return EVENT_OUT;
  }

  function applyRestart() {
    const r = state.restart;
    if (!r) return;
    const taker = nearestPlayer(r.team, r.x, r.y, true);
    if (taker) {
      taker.x = Math.max(PITCH.x + 10, Math.min(PITCH.x + PITCH.width - 10, r.x));
      taker.y = Math.max(PITCH.y + 10, Math.min(PITCH.y + PITCH.height - 10, r.y));
      taker.vx = 0;
      taker.vy = 0;
    }
    ball.x = r.x;
    ball.y = r.y;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.owner = taker;
    ball.lastTouch = r.team;
    state.restart = null;
    state.phase = PHASE_PLAY;
    state.grace = 1.0;
  }

  function stepBall(dt) {
    let events = 0;
    if (ball.owner) {
      const o = ball.owner;
      ball.x = o.x + o.fx * PLAYER.dribblePush;
      ball.y = o.y + o.fy * PLAYER.dribblePush;
      ball.z = 0;
      ball.vx = o.vx;
      ball.vy = o.vy;
      return events;
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.z += ball.vz * dt;
    ball.vz -= BALL.gravity * dt;
    if (ball.z < 0) {
      ball.z = 0;
      ball.vz = ball.vz < -140 ? -ball.vz * 0.42 : 0;
    }
    const damp = Math.exp(-(ball.z > 0 ? BALL.airFriction : BALL.friction) * dt);
    ball.vx *= damp;
    ball.vy *= damp;
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > BALL.maxSpeed) {
      ball.vx = (ball.vx / speed) * BALL.maxSpeed;
      ball.vy = (ball.vy / speed) * BALL.maxSpeed;
    }

    // The posts: two hard points at each goal mouth's corners.
    for (const lineX of [LEFT_LINE, RIGHT_LINE]) {
      for (const postY of [GOAL_Y - GOAL.halfHeight, GOAL_Y + GOAL.halfHeight]) {
        const dx = ball.x - lineX;
        const dy = ball.y - postY;
        const d = Math.hypot(dx, dy);
        if (d < BALL.radius + 5 && ball.z < GOAL.crossbar && d > 0.01) {
          const nx = dx / d;
          const ny = dy / d;
          const dot = ball.vx * nx + ball.vy * ny;
          if (dot < 0) {
            ball.vx -= 2 * dot * nx;
            ball.vy -= 2 * dot * ny;
            ball.vx *= 0.72;
            ball.vy *= 0.72;
            state.ticker = 'Off the woodwork!';
            events |= EVENT_POST;
          }
        }
      }
    }

    // Across a goal line, inside the mouth and under the bar: a goal.
    if (ball.x < LEFT_LINE - BALL.radius && Math.abs(ball.y - GOAL_Y) < GOAL.halfHeight && ball.z < GOAL.crossbar) {
      return goalScored('away');
    }
    if (ball.x > RIGHT_LINE + BALL.radius && Math.abs(ball.y - GOAL_Y) < GOAL.halfHeight && ball.z < GOAL.crossbar) {
      return goalScored('home');
    }

    // Out of play: throw-in off a sideline, goal kick or corner off a goal line.
    if (ball.y < TOP_LINE - BALL.radius || ball.y > BOTTOM_LINE + BALL.radius) {
      const team = ball.lastTouch === 'home' ? 'away' : 'home';
      const spot = {
        x: Math.max(PITCH.x + 40, Math.min(PITCH.x + PITCH.width - 40, ball.x)),
        y: ball.y < TOP_LINE ? TOP_LINE + 16 : BOTTOM_LINE - 16,
      };
      return restartFor(team, 'Throw-in', spot);
    }
    if ((ball.x < LEFT_LINE - BALL.radius || ball.x > RIGHT_LINE + BALL.radius) && ball.z < GOAL.crossbar + 40) {
      const attackingRight = ball.x > RIGHT_LINE;
      const lastAttacker = attackingRight ? 'home' : 'away';
      const lastTouchWasAttacker = ball.lastTouch === lastAttacker;
      const team = lastTouchWasAttacker ? (lastAttacker === 'home' ? 'away' : 'home') : lastAttacker;
      const kind = lastTouchWasAttacker ? 'Goal kick' : 'Corner';
      const spot = {
        x: attackingRight
          ? (kind === 'Corner' ? RIGHT_LINE - 26 : RIGHT_LINE - 150)
          : (kind === 'Corner' ? LEFT_LINE + 26 : LEFT_LINE + 150),
        y: ball.y < GOAL_Y ? TOP_LINE + 60 : BOTTOM_LINE - 60,
      };
      return restartFor(team, kind, spot);
    }
    // A ball that flies far over the bar still comes back: clamp it into play.
    if (ball.x < LEFT_LINE - 90 || ball.x > RIGHT_LINE + 90 || ball.y < TOP_LINE - 90 || ball.y > BOTTOM_LINE + 90) {
      ball.x = Math.max(LEFT_LINE, Math.min(RIGHT_LINE, ball.x));
      ball.y = Math.max(TOP_LINE, Math.min(BOTTOM_LINE, ball.y));
      ball.vx *= -0.4;
      ball.vy *= -0.4;
    }
    return events;
  }

  /**
   * One fixed step. `orders` holds one order per player (index matches players):
   * { mx, my, sprint, kick } where kick is null, { type: 'shoot', power } or
   * { type: 'pass', tx, ty } or { type: 'passBest' }. Only the ball's owner can
   * kick. Returns the events of this step as bit flags.
   */
  function step(dt, orders) {
    let events = 0;
    if (state.banner.timer > 0) state.banner.timer -= dt;
    state.crowdExcite = Math.max(0.22, state.crowdExcite - dt * 0.12);
    updateParticles(dt);

    if (state.phase === PHASE_FULLTIME) return 0;

    if (state.phase === PHASE_KICKOFF) {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) {
        state.phase = PHASE_PLAY;
        state.grace = 1.0;
        events |= EVENT_KICKOFF;
      }
      return events;
    }

    if (state.phase === PHASE_GOAL) {
      state.phaseTimer -= dt;
      // Players jog back toward their spots while the crowd celebrates.
      for (let i = 0; i < players.length; i += 1) {
        const p = players[i];
        const spot = formationSpot(p);
        const dx = spot.x - p.x;
        const dy = spot.y - p.y;
        const d = Math.hypot(dx, dy);
        if (d > 4) {
          p.x += (dx / d) * 90 * dt;
          p.y += (dy / d) * 90 * dt;
        }
      }
      updateParticles(dt);
      if (state.phaseTimer <= 0) {
        const conceded = state.goalScorer === 'home' ? 'away' : 'home';
        placeForKickoff(conceded);
        state.ticker = pick(random, COMMENTARY.kickoff);
      }
      return events;
    }

    if (state.phase === PHASE_RESTART) {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) applyRestart();
      return events;
    }

    // The clock runs, players move, the ball lives.
    state.clock -= dt;
    if (state.grace > 0) state.grace -= dt;
    if (state.clock <= 0) {
      state.clock = 0;
      state.phase = PHASE_FULLTIME;
      state.phaseTimer = 0;
      showBanner('FULL-TIME', `${TEAMS.home.name} ${state.score.home} - ${state.score.away} ${TEAMS.away.name}`, 'fulltime', 999);
      state.ticker = pick(random, COMMENTARY.fullTime);
      return EVENT_FULLTIME;
    }

    const diff = DIFFICULTY[state.difficulty];
    // A keeper who smothers the ball distributes it quickly instead of holding
    // it: a caught ball is a pass upfield, never a dead end for the match.
    if (ball.owner !== lastOwner) {
      lastOwner = ball.owner;
      ownerTime = 0;
    } else if (ball.owner) {
      ownerTime += dt;
    }
    if (ball.owner && ball.owner.role === 'GK' && ownerTime > 0.9) {
      const mate = bestPassTarget(ball.owner);
      if (mate) passBall(ball.owner, mate.x + mate.vx * 0.3, mate.y + mate.vy * 0.3);
      ownerTime = 0;
    }
    for (let i = 0; i < players.length; i += 1) {
      const p = players[i];
      const order = orders[i] || { mx: 0, my: 0, sprint: false, kick: null };
      const speedMult = (p.team === 'away' ? diff.speed : 1) * (p.role === 'GK' ? 1.22 : 1);
      movePlayer(p, order, dt, speedMult);
      // The owner's kick happens once, on the step the order arrives.
      if (ball.owner === p && order.kick) {
        if (order.kick.type === 'shoot') events |= shoot(p, order.kick.power);
        else if (order.kick.type === 'pass') passBall(p, order.kick.tx, order.kick.ty);
        else if (order.kick.type === 'passBest') {
          const mate = bestPassTarget(p);
          if (mate) passBall(p, mate.x + mate.vx * 0.25, mate.y + mate.vy * 0.25);
        }
      }
    }

    events |= tryTackles(dt);
    events |= stepBall(dt);
    if (state.phase === PHASE_PLAY) events |= tryControl();
    if (ball.owner) state.stats[ball.owner.team].possession += dt;
    switchControlled();
    return events;
  }

  reset('normal');
  return { state, reset, step, nearestPlayer, bestPassTarget, formationSpot, goalTarget, ownGoalTarget, switchControlled };
}
