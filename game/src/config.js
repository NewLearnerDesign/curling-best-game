// config.js — every shared constant of Button & Broom: rink geometry, team
// colours, physics tuning and the on-screen control layout. One job: numbers
// the other modules agree on, so physics, rendering and the AI never drift.

export const VIEW = { width: 1280, height: 800 };

// The sheet of ice, seen from above. Stones are delivered from the hack at
// the bottom toward the house at the top.
export const SHEET = { x: 352, y: 72, width: 576, height: 704 };
export const CENTER_X = SHEET.x + SHEET.width / 2; // 640
export const HOUSE = { x: CENTER_X, y: 232, radius: 146 };
export const HOUSE_RINGS = [146, 102, 60, 24]; // outer, middle, inner, button
export const TEE_Y = HOUSE.y;
export const HOG_Y = 478; // a delivered stone must cross this line
export const BACK_Y = 86; // fully past this line and a stone is out
export const HACK = { x: CENTER_X, y: 716 };
export const STONE_RADIUS = 20;

export const TEAMS = {
  garnet: {
    id: 'garnet',
    name: 'GARNET',
    short: 'GAR',
    color: '#d7263d',
    dark: '#8f1427',
    light: '#ff7a8a',
    human: true,
  },
  cobalt: {
    id: 'cobalt',
    name: 'COBALT',
    short: 'COB',
    color: '#1d6fe0',
    dark: '#0f3f86',
    light: '#7db4ff',
    human: false,
  },
};
export const otherTeam = (team) => (team === 'garnet' ? 'cobalt' : 'garnet');

export const STONES_PER_END = 8; // per team, the real curling count
export const ENDS_IN_MATCH = 4;

// Physics tuning, in canvas pixels and seconds. A draw to the button needs
// about 237 px/s against this friction; a firm take-out is 360-430 px/s.
export const PHYSICS = {
  friction: 58, // constant ice deceleration, px/s^2
  curl: 10.5, // peak sideways acceleration from the stone's rotation
  restitution: 0.94, // stone-on-stone bounciness (granite is lively)
  stopSpeed: 5, // below this a stone is at rest
  sweepFrictionFactor: 0.66, // sweeping polishes the ice: the stone runs on
  sweepCurlFactor: 0.4, // ...and holds a straighter line
  sweepBend: 4.2, // sweeping one side bends the line that way
  minSpeed: 130, // slowest delivery (a short guard)
  maxSpeed: 510, // fastest delivery (a peel)
};

// Weight zones shown on the power meter, as delivery speeds.
export const WEIGHT_ZONES = [
  { label: 'GUARD', from: 175, to: 218, color: '#57b7a5' },
  { label: 'DRAW', from: 222, to: 258, color: '#f2c14e' },
  { label: 'HIT', from: 325, to: 425, color: '#e07b39' },
  { label: 'PEEL', from: 445, to: 510, color: '#d7263d' },
];

export const speedForPower = (power) =>
  PHYSICS.minSpeed + power * (PHYSICS.maxSpeed - PHYSICS.minSpeed);
export const powerForSpeed = (speed) =>
  (speed - PHYSICS.minSpeed) / (PHYSICS.maxSpeed - PHYSICS.minSpeed);

// Clickable controls in the right-hand panel (canvas coordinates). Both
// spin buttons sit fully inside the panel's inner edge (x 976..1240).
export const UI = {
  spinLeftButton: { x: 976, y: 392, width: 128, height: 44 },
  spinRightButton: { x: 1112, y: 392, width: 128, height: 44 },
  nextButton: { x: 490, y: 612, width: 300, height: 56 },
};
