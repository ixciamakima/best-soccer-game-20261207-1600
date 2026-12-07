// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between four screens: title, play, paused
// and full-time. A shot is charged by holding Space and released to shoot; X or
// a click on the pitch passes; Shift sprints on stamina.
//
// ?seed=N fixes the match's random events. ?shot=start|play|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, DIFFICULTY, SHOOT, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_FULLTIME, EVENT_GOAL, EVENT_KICKOFF, EVENT_OUT, EVENT_POST, EVENT_SAVE, EVENT_SHOT, EVENT_TACKLE, PHASE_FULLTIME } from './world.js';
import { createAI } from './ai.js';
import { ACTION_CONFIRM, ACTION_DIFF_NEXT, ACTION_DIFF_PREV, ACTION_MUTE, ACTION_PASS, ACTION_PAUSE, ACTION_RESTART, ACTION_SHOOT, createInput } from './input.js';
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
const world = createWorld(createRandom(seed));
const ai = createAI(world, createRandom(seed ^ 0x9e3779b9));
const renderer = createRenderer(canvas);
const audio = createAudio();

/** Difficulty order for cycling with the arrow keys or the 1/2/3 keys. */
const DIFF_KEYS = ['easy', 'normal', 'hard'];

function readBest() {
  try {
    return window.localStorage.getItem(BEST_KEY) || '';
  } catch {
    return '';
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, value);
  } catch {
    // Storage can be off (private windows): the best result then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world, ai);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, {
      best: scene.best,
      difficulty: world.state.difficulty,
      charge: 0,
      muted: false,
      now: 3.2,
      showHint: false,
    });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let difficulty = 'normal';
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let chargeStart = 0;
  let charge = 0;
  let pendingKick = null;
  let hintUntil = 0;

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startMatch() {
    audio.unlock();
    world.reset(difficulty);
    accumulator = 0;
    charge = 0;
    pendingKick = null;
    screen = SCREEN_PLAY;
    hintUntil = performance.now() + 9000;
    announce(`Kick-off! Red Comets versus Blue Meteors, ${DIFFICULTY[difficulty].label} difficulty. Two minutes on the clock.`);
  }

  function endMatch() {
    screen = SCREEN_OVER;
    const home = world.state.score.home;
    const away = world.state.score.away;
    const result = home > away ? `Red Comets win ${home}-${away}` : home < away ? `Blue Meteors win ${away}-${home}` : `${home}-${away} draw`;
    if (home > away) {
      best = `Best: ${result}`;
      saveBest(best);
    }
    announce(`Full-time. ${result}. Press Space to play again.`);
  }

  function difficultyBoxAt(fieldX, fieldY) {
    // The three difficulty boxes the title screen draws, in field coordinates.
    const boxW = 150;
    const boxH = 44;
    const gap = 18;
    const total = 3 * boxW + 2 * gap;
    const by = 720 / 2 + 118;
    const bx0 = (1280 - total) / 2;
    if (fieldY < by || fieldY > by + boxH) return null;
    for (let i = 0; i < 3; i += 1) {
      const bx = bx0 + i * (boxW + gap);
      if (fieldX >= bx && fieldX <= bx + boxW) return DIFF_KEYS[i];
    }
    return null;
  }

  function handleActions(now) {
    const actions = input.takeActions();
    const click = input.takeClick();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (screen === SCREEN_TITLE) {
      if (actions & ACTION_DIFF_PREV) {
        difficulty = DIFF_KEYS[(DIFF_KEYS.indexOf(difficulty) + DIFF_KEYS.length - 1) % DIFF_KEYS.length];
        audio.click();
      } else if (actions & ACTION_DIFF_NEXT) {
        difficulty = DIFF_KEYS[(DIFF_KEYS.indexOf(difficulty) + 1) % DIFF_KEYS.length];
        audio.click();
      }
      if (click) {
        const field = renderer.toField(click.x, click.y);
        const picked = difficultyBoxAt(field.x, field.y);
        if (picked) {
          difficulty = picked;
          audio.click();
          return;
        }
        startMatch();
        return;
      }
      if (actions & ACTION_CONFIRM) startMatch();
      return;
    }
    if (screen === SCREEN_OVER) {
      if (click || (actions & ACTION_CONFIRM)) startMatch();
      return;
    }
    if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
      return;
    }
    // SCREEN_PLAY.
    if (actions & ACTION_PAUSE) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
      return;
    }
    if (actions & ACTION_RESTART) {
      startMatch();
      return;
    }
    if (click) {
      const field = renderer.toField(click.x, click.y);
      const me = world.state.players[world.state.controlledIndex];
      if (world.state.ball.owner === me) {
        pendingKick = { type: 'pass', tx: field.x, ty: field.y };
      }
    }
    if (actions & ACTION_PASS) {
      const me = world.state.players[world.state.controlledIndex];
      if (world.state.ball.owner === me) pendingKick = { type: 'passBest' };
    }
    if (actions & ACTION_SHOOT) {
      const me = world.state.players[world.state.controlledIndex];
      if (world.state.ball.owner === me && charge > 0.05) {
        const power = SHOOT.minPower + (SHOOT.maxPower - SHOOT.minPower) * charge;
        pendingKick = { type: 'shoot', power };
        audio.kick(power);
      }
      charge = 0;
    }
  }

  function humanOrder() {
    const move = input.move();
    const me = world.state.players[world.state.controlledIndex];
    const hasBall = world.state.ball.owner === me;
    // Charging a shot: hold Space while the controlled player has the ball.
    if (hasBall && input.shooting()) {
      if (chargeStart === 0) chargeStart = performance.now();
      charge = Math.min(1, (performance.now() - chargeStart) / (SHOOT.chargeTime * 1000));
    } else {
      chargeStart = 0;
      if (!input.shooting()) charge = 0;
    }
    const kick = world.state.phase === 'play' ? pendingKick : null;
    if (world.state.phase === 'play') pendingKick = null;
    return { mx: move.x, my: move.y, sprint: input.sprinting(), kick };
  }

  function reactTo(events) {
    if (events & EVENT_GOAL) {
      pendingKick = null; // a buffered kick must not fire at the next kick-off
      audio.goalHorn();
      audio.cheer(3);
      const s = world.state.score;
      announce(`Goal! Red Comets ${s.home}, Blue Meteors ${s.away}.`);
    }
    if (events & EVENT_SAVE) audio.whistle(0);
    if (events & EVENT_POST) audio.post();
    if (events & EVENT_TACKLE) audio.tackle();
    if (events & EVENT_SHOT) {
      // The kick sound already played for the human's shot; the AI's is here.
      const me = world.state.players[world.state.controlledIndex];
      if (world.state.ball.owner !== me) audio.kick(0.7);
    }
    if (events & EVENT_KICKOFF) audio.whistle(1);
    if (events & EVENT_OUT) audio.whistle(1);
    if (events & EVENT_FULLTIME) {
      audio.whistle(3);
      endMatch();
    }
  }

  function step() {
    if (screen !== SCREEN_PLAY) return;
    const orders = ai.ordersFor(humanOrder());
    const events = world.step(STEP, orders);
    reactTo(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions(now);
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, {
      best,
      difficulty,
      charge,
      muted: audio.isMuted(),
      now: now / 1000,
      showHint: now < hintUntil,
    });
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // For playtesting and debugging from the console.
  window.__gameState = world.state;
  announce('Golazo Arena. Press Space or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
