// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules
// forward from a fresh world for a fixed stretch, steered by the same autopilot
// that drives the human's player in a real game, so the frame is what a short
// match really looks like and the same seed always gives the same frame.

import { STEP } from './config.js';
import { PHASE_FULLTIME } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 1.4;
const PLAY_SECONDS = 24;
const END_LIMIT_SECONDS = 200;

/** Play the world forward for `seconds`, the autopilot driving the human's player. */
function simulate(world, ai, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    const human = ai.autopilotOrder();
    world.step(STEP, ai.ordersFor(human));
    if (world.state.phase === PHASE_FULLTIME) break;
  }
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start)
 * and return the screen to draw over it and the best result to show.
 */
export function stageShot(name, world, ai) {
  world.reset('normal');
  if (name !== 'play' && name !== 'end') {
    // Kick-off: the teams in formation, the ball on the spot, 0-0 on the board.
    simulate(world, ai, START_SECONDS);
    return { screen: SCREEN_PLAY, best: '' };
  }
  if (name === 'play') {
    simulate(world, ai, PLAY_SECONDS);
    return { screen: SCREEN_PLAY, best: '' };
  }
  simulate(world, ai, END_LIMIT_SECONDS);
  const home = world.state.score.home;
  const away = world.state.score.away;
  const best = home > away ? `Best: Red Comets win ${home}-${away}` : home < away ? `Best: Blue Meteors win ${away}-${home}` : `Best: ${home}-${away} draw`;
  return { screen: SCREEN_OVER, best };
}
