// The brains of everyone the human does not control: the away side, the home
// side's other four players, and both keepers. Each player re-decides on its own
// reaction timer (faster on Hard, slower on Easy), then follows that decision
// until the next one: chase the ball, press the carrier, hold a supporting spot,
// dribble upfield, pass under pressure or shoot when the goal opens up. The
// autopilot below drives the human's player the same way, so the screenshot
// scenes are real games played by the same rules.

import { DIFFICULTY, GOAL, PITCH, PLAYER } from './config.js';

const CENTRE = { x: PITCH.x + PITCH.width / 2, y: PITCH.y + PITCH.height / 2 };
const GOAL_Y = PITCH.y + PITCH.height / 2;

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function dirTo(from, tx, ty) {
  const dx = tx - from.x;
  const dy = ty - from.y;
  const len = Math.hypot(dx, dy) || 1;
  return { mx: dx / len, my: dy / len, dist: len };
}

function idleOrder() {
  return { mx: 0, my: 0, sprint: false, kick: null };
}

export function createAI(world, random) {
  const { state } = world;

  /** Where a supporting player should stand: home spot, pulled toward the ball. */
  function supportSpot(p) {
    const ball = state.ball;
    // Defenders hold their line and only lean toward the ball; forwards push up.
    const pull = p.role === 'DF' ? 0.18 : p.role === 'MF' ? 0.35 : 0.45;
    const x = p.homeX + (ball.x - p.homeX) * pull * 0.55;
    const y = p.homeY + (ball.y - p.homeY) * pull * 0.55;
    return { x, y };
  }

  /** Keeper positioning: on the line between the ball and the goal's centre. */
  function keeperOrder(p) {
    const ball = state.ball;
    const ownGoal = world.ownGoalTarget(p.team);
    const dx = ball.x - ownGoal.x;
    const dy = ball.y - ownGoal.y;
    const dist = Math.hypot(dx, dy) || 1;
    // Stand a step off the line, shading toward the ball's side.
    const stand = 26;
    const tx = ownGoal.x + (dx / dist) * stand;
    const ty = GOAL_Y + (dy / dist) * 46;
    // A shot flying at the goal: dive across to cut it off.
    const ballComing = ball.owner === null && Math.hypot(ball.vx, ball.vy) > 300;
    const towardGoal = ballComing && ((p.team === 'home' && ball.vx < -80) || (p.team === 'away' && ball.vx > 80));
    if (towardGoal) {
      const t = Math.max(0, (ball.x - ownGoal.x) / (ball.vx || 1));
      const interceptY = ball.y + ball.vy * t;
      return { mx: 0, my: interceptY > p.y ? 1 : -1, sprint: true, kick: null };
    }
    const d = dirTo(p, tx, ty);
    if (d.dist < 6) return idleOrder();
    return { mx: d.mx, my: d.my, sprint: d.dist > 120, kick: null };
  }

  /** What the ball's owner does: dribble, pass under pressure, shoot in range. */
  function ownerOrder(p) {
    const ball = state.ball;
    const diff = DIFFICULTY[state.difficulty];
    const target = world.goalTarget(p.team);
    const toGoal = dirTo(ball, target.x, target.y);
    // Pressure: the nearest opponent closing in.
    let nearestFoe = Infinity;
    for (const foe of state.players) {
      if (foe.team === p.team) continue;
      nearestFoe = Math.min(nearestFoe, Math.hypot(foe.x - p.x, foe.y - p.y));
    }
    // Shoot when close enough that the goal is a real target.
    const inRange = toGoal.dist < 300 && Math.abs(ball.y - GOAL_Y) < 260;
    if (inRange && random() < 0.42) {
      const power = clamp01(0.55 + (330 - toGoal.dist) / 500 + random() * 0.2);
      return { mx: 0, my: 0, sprint: false, kick: { type: 'shoot', power } };
    }
    // Pressured and a teammate is open: pass instead of losing it.
    if (nearestFoe < 46 && random() < 0.75) {
      return { mx: 0, my: 0, sprint: false, kick: { type: 'passBest' } };
    }
    // Otherwise dribble at the goal, steering around the nearest opponent.
    let mx = toGoal.mx;
    let my = toGoal.my;
    for (const foe of state.players) {
      if (foe.team === p.team) continue;
      const d = Math.hypot(foe.x - p.x, foe.y - p.y);
      if (d < 70) {
        const away = dirTo(foe, p.x, p.y);
        mx += away.mx * 0.8;
        my += away.my * 0.8;
      }
    }
    const len = Math.hypot(mx, my) || 1;
    const sprint = toGoal.dist > 200 && p.stamina > 25;
    return { mx: mx / len, my: my / len, sprint, kick: null };
  }

  /** A player without the ball: press, chase, mark or support. */
  function offBallOrder(p) {
    const ball = state.ball;
    const diff = DIFFICULTY[state.difficulty];
    const carrier = ball.owner;
    const myTeamHasIt = carrier && carrier.team === p.team;
    const loose = !carrier;

    if (myTeamHasIt) {
      // Push up and offer a passing lane.
      const spot = supportSpot(p);
      const d = dirTo(p, spot.x, spot.y);
      if (d.dist < 10) return idleOrder();
      return { mx: d.mx, my: d.my, sprint: false, kick: null };
    }

    // Who on my team is closest to the ball? They press; the rest hold shape.
    let closest = null;
    let closestDist = Infinity;
    for (const mate of state.players) {
      if (mate.team !== p.team || mate.role === 'GK') continue;
      const d = Math.hypot(mate.x - ball.x, mate.y - ball.y);
      if (d < closestDist) {
        closestDist = d;
        closest = mate;
      }
    }
    const iPress = closest === p;
    const pressCount = random() < diff.press ? 2 : 1;
    let presser = false;
    if (iPress) presser = true;
    else if (pressCount === 2) {
      // A second presser: the next closest outfield player.
      let second = null;
      let secondDist = Infinity;
      for (const mate of state.players) {
        if (mate.team !== p.team || mate.role === 'GK' || mate === closest) continue;
        const d = Math.hypot(mate.x - ball.x, mate.y - ball.y);
        if (d < secondDist) {
          secondDist = d;
          second = mate;
        }
      }
      presser = second === p && secondDist < 260;
    }

    if (presser) {
      const d = dirTo(p, ball.x, ball.y);
      const sprint = d.dist > 90 && p.stamina > 20;
      return { mx: d.mx, my: d.my, sprint, kick: null };
    }
    if (loose) {
      // A loose ball: the closest player hunts it, the rest hold their shape.
      if (closest === p) {
        const d = dirTo(p, ball.x, ball.y);
        return { mx: d.mx, my: d.my, sprint: d.dist > 90 && p.stamina > 20, kick: null };
      }
    }
    // Hold a goal-side spot between the ball and our own goal.
    const ownGoal = world.ownGoalTarget(p.team);
    const spot = {
      x: p.homeX + (ownGoal.x - p.homeX) * 0.25 + (ball.x - p.homeX) * 0.2,
      y: p.homeY + (ball.y - p.homeY) * 0.3,
    };
    const d = dirTo(p, spot.x, spot.y);
    if (d.dist < 8) return idleOrder();
    return { mx: d.mx, my: d.my, sprint: false, kick: null };
  }

  /** Re-decide one player's intent when its reaction timer runs out. */
  function decide(p) {
    const diff = DIFFICULTY[state.difficulty];
    if (p.role === 'GK') return keeperOrder(p);
    if (state.ball.owner === p) return ownerOrder(p);
    return offBallOrder(p);
  }

  /**
   * Orders for every player this step. `humanOrder` is the order for the
   * controlled home player; every other player follows its stored intent,
   * re-decided when its reaction timer expires.
   */
  function ordersFor(humanOrder) {
    const diff = DIFFICULTY[state.difficulty];
    const orders = new Array(state.players.length);
    for (let i = 0; i < state.players.length; i += 1) {
      const p = state.players[i];
      if (i === state.controlledIndex) {
        orders[i] = humanOrder;
        continue;
      }
      if (p.react <= 0) {
        p.intent = decide(p);
        p.react = diff.reaction * (0.7 + random() * 0.6);
      }
      orders[i] = p.intent || idleOrder();
    }
    return orders;
  }

  /**
   * The autopilot: drives the controlled player the way a decent human would,
   * so staged screenshot games play themselves. Returns a human-shaped order.
   */
  function autopilotOrder() {
    const p = state.players[state.controlledIndex];
    if (!p) return idleOrder();
    const ball = state.ball;
    if (ball.owner === p) {
      // I have it: shoot in range, pass when pressed, dribble otherwise.
      return ownerOrder(p);
    }
    const d = dirTo(p, ball.x, ball.y);
    const sprint = d.dist > 80 && p.stamina > 20;
    // Near the carrier and closing: keep pressing so tackles happen.
    return { mx: d.mx, my: d.my, sprint, kick: null };
  }

  return { ordersFor, autopilotOrder, decide };
}
