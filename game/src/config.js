// Golazo Arena — every tuning number, colour and team in one place. The match is
// played on a fixed 1280x720 logical field; the renderer scales it to the window,
// so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The pitch itself, inside the stands: goals sit on its left and right edges. */
export const PITCH = { x: 88, y: 96, width: 1104, height: 528 };

/** The goal mouth, centred on each goal line, and how deep the net reads. */
export const GOAL = { halfHeight: 74, depth: 30, crossbar: 34 };

/** One match: two minutes of football, then full-time. */
export const MATCH_SECONDS = 120;

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const TEAMS = {
  home: {
    name: 'Red Comets',
    short: 'RED',
    shirt: '#e23b3b',
    shirtDark: '#a41f1f',
    shorts: '#f5f0e6',
    trim: '#ffd23f',
    socks: '#e23b3b',
    attack: 1, // attacks the right-hand goal
  },
  away: {
    name: 'Blue Meteors',
    short: 'BLU',
    shirt: '#2f6fe0',
    shirtDark: '#1d4aa8',
    shorts: '#101c33',
    trim: '#7fe3ff',
    socks: '#2f6fe0',
    attack: -1, // attacks the left-hand goal
  },
};

/** Five a side: a keeper, two defenders, a midfielder and a striker. */
export const FORMATION = [
  { role: 'GK', fx: 0.055, fy: 0.5 },
  { role: 'DF', fx: 0.22, fy: 0.26 },
  { role: 'DF', fx: 0.22, fy: 0.74 },
  { role: 'MF', fx: 0.44, fy: 0.5 },
  { role: 'FW', fx: 0.64, fy: 0.5 },
];

export const PLAYER = {
  radius: 13,
  accel: 1500,
  maxSpeed: 235,
  sprintMult: 1.38,
  staminaMax: 100,
  staminaDrain: 34,
  staminaRegen: 20,
  tackleRadius: 26,
  tackleCooldown: 0.9,
  controlRadius: 20,
  dribblePush: 26,
};

export const BALL = {
  radius: 7,
  friction: 0.62, // per-second velocity damping on the ground
  airFriction: 0.12,
  gravity: 620, // pulls a rising shot back down, pixels per second squared
  maxSpeed: 980,
  passSpeed: 430,
  shotSpeed: 760,
  dribbleSpeed: 300,
};

export const SHOOT = {
  minPower: 0.45,
  maxPower: 1,
  chargeTime: 0.8, // holding Space this long reaches full power
  aimSpread: 0.26, // radians of inaccuracy at full power, less when close
};

/** What each difficulty changes: the away side's pace, reactions and finishing. */
export const DIFFICULTY = {
  easy: { label: 'Easy', speed: 0.86, reaction: 0.42, shotError: 0.34, gkSave: 0.62, press: 0.45 },
  normal: { label: 'Normal', speed: 1.0, reaction: 0.26, shotError: 0.2, gkSave: 0.8, press: 0.7 },
  hard: { label: 'Hard', speed: 1.1, reaction: 0.14, shotError: 0.1, gkSave: 0.95, press: 0.95 },
};

export const PALETTE = {
  backdrop: '#0a1f14',
  stand: '#122b1c',
  standEdge: '#1d4030',
  grassA: '#2f9e4f',
  grassB: '#2a8f47',
  line: 'rgba(255,255,255,0.92)',
  lineSoft: 'rgba(255,255,255,0.55)',
  net: 'rgba(255,255,255,0.75)',
  post: '#f5f0e6',
  ball: '#ffffff',
  ballPanel: '#1c1c22',
  shadow: 'rgba(0,0,0,0.35)',
  hud: '#0c2418',
  hudEdge: '#2c5a40',
  text: '#f5f7f2',
  muted: '#b9c9bd',
  gold: '#ffd23f',
  red: '#ff5a4e',
  blue: '#7fb2ff',
  panel: 'rgba(8, 26, 17, 0.92)',
  panelEdge: '#3f7a58',
  crowdA: '#ffd23f',
  crowdB: '#ff8a5c',
  crowdC: '#7fe3ff',
  crowdD: '#ff7fb0',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'golazo-arena.best';

/** Short commentary lines the ticker cycles through after events. */
export const COMMENTARY = {
  goal: [
    'GOAL! What a finish!',
    'GOAL! The crowd is on its feet!',
    'GOAL! Top corner, unstoppable!',
    'GOAL! A rocket into the net!',
  ],
  save: ['What a save!', 'The keeper gets a strong hand to it!', 'Saved! Brilliant goalkeeping!'],
  tackle: ['A crunching tackle wins it back!', 'Dispossessed!'],
  kickoff: ['And we are underway!', 'Kick-off! The match begins!'],
  fullTime: ['Full-time! What a match!'],
};
