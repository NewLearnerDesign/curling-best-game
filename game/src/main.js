// main.js — Button & Broom's match director: the turn and end state
// machine that ties aiming, delivery, sweeping, the AI skip and the
// count together. Garnet (you, red) against Cobalt (the computer,
// blue), eight stones a team, four ends, hammer to the team that
// did not score.

import {
  CENTER_X, ENDS_IN_MATCH, HACK, HOG_Y, HOUSE, STONE_RADIUS,
  STONES_PER_END, TEAMS, UI, otherTeam, powerForSpeed, speedForPower,
} from './config.js';
import {
  allResting, createStone, launchStone, removeOutOfPlay, stepPhysics,
} from './physics.js';
import { distanceToButton, isGuard, isInHouse, nextHammer, scoreEnd } from './scoring.js';
import { aiWantsSweep, chooseAiShot } from './ai.js';
import { attachInput } from './input.js';
import { drawScene } from './render.js';
import { brushSwish, deliveryWhoosh, endChime, setMuted, stoneClick } from './sound.js';

const canvas = document.getElementById('rink');
const ctx = canvas.getContext('2d');
const shotMode = new URLSearchParams(location.search).get('shot');

const state = {
  phase: 'aim', // aim | charge | slide | aiAim | endBanner | matchEnd
  end: 1,
  endsTotal: ENDS_IN_MATCH,
  scores: { garnet: 0, cobalt: 0 },
  endScores: [],
  hammer: 'garnet',
  turnTeam: 'cobalt',
  stones: [],
  thrown: { garnet: 0, cobalt: 0 },
  aimAngle: -0.09,
  spin: 1,
  power: powerForSpeed(240),
  sweeping: false,
  sweepSide: 0,
  activeStone: null,
  aiPlan: null,
  aiTimer: 0,
  message: '',
  subMessage: '',
  banner: null,
  scoringIds: [],
  particles: [],
  help: false,
  muted: false,
  time: 0,
  shotMode,
};

let input = null;
let turnToken = 0; // invalidates a pending turn change after a restart
let chargeDirection = 1;
let brushSoundTimer = 0;
let removedThisShot = [];

function firstThrower() {
  return otherTeam(state.hammer);
}

function stonesThrownTotal() {
  return state.thrown.garnet + state.thrown.cobalt;
}

function setCall(message, subMessage = '') {
  state.message = message;
  state.subMessage = subMessage;
}

function beginEnd() {
  turnToken += 1;
  state.stones = [];
  state.thrown = { garnet: 0, cobalt: 0 };
  state.scoringIds = [];
  state.banner = null;
  state.activeStone = null;
  state.turnTeam = firstThrower();
  startTurn();
}

function startTurn() {
  state.power = powerForSpeed(240);
  state.spin = 1;
  state.aimAngle = -0.09;
  state.sweeping = false;
  if (state.turnTeam === 'garnet') {
    state.phase = 'aim';
    setCall('Call your shot', 'Aim with the mouse, hold to\ncharge the weight, release.');
  } else {
    state.phase = 'aiAim';
    state.aiTimer = 0.9;
    state.aiPlan = null;
    setCall('Cobalt is reading\nthe house…', 'The skip weighs a draw\nagainst the take-out.');
  }
}

function deliver(angle, speed, spin, label) {
  for (const stone of state.stones) stone.trail = [];
  const stone = createStone(state.turnTeam);
  launchStone(stone, angle, speed, spin);
  state.stones.push(stone);
  state.activeStone = stone;
  state.thrown[state.turnTeam] += 1;
  state.phase = 'slide';
  removedThisShot = [];
  setCall(label || 'Stone away!', state.turnTeam === 'garnet'
    ? 'Hold mouse / Space to sweep.\nMouse side bends the line.'
    : 'Cobalt delivers…');
  deliveryWhoosh();
}

function finishShot() {
  const stone = state.activeStone;
  state.sweeping = false;
  if (stone) stone.delivered = false;
  state.activeStone = null;
  // The hog-line rule: a delivery that never crosses, untouched, is out.
  if (stone && state.stones.includes(stone) && !stone.touched &&
      stone.y - STONE_RADIUS > HOG_Y) {
    state.stones = state.stones.filter((s) => s !== stone);
    setCall('Hogged!', 'The stone never crossed\nthe hog line. Removed.');
  } else {
    announceResult(stone);
  }
  if (stonesThrownTotal() >= STONES_PER_END * 2) {
    finishEnd();
    return;
  }
  state.turnTeam = otherTeam(state.turnTeam);
  const token = turnToken;
  setTimeout(() => {
    if (!shotMode && token === turnToken) startTurn();
  }, 650);
  state.phase = 'pause';
}

function announceResult(stone) {
  const removedRival = removedThisShot.filter(
    (s) => stone && s.team !== stone.team,
  ).length;
  if (removedRival >= 2) {
    setCall('DOUBLE TAKE-OUT!', `${removedRival} rival stones gone.`);
  } else if (removedRival === 1) {
    setCall('TAKE-OUT!', 'That stone is out of the house.');
  } else if (stone && state.stones.includes(stone) && isInHouse(stone) &&
      distanceToButton(stone) < 30) {
    setCall('ON THE BUTTON!', 'As close as a stone can sit.');
  } else if (stone && state.stones.includes(stone) && isGuard(stone)) {
    setCall('Guard up', 'Shielding the house behind it.');
  } else if (stone && !state.stones.includes(stone)) {
    setCall('Through the house', 'Too much weight — it ran out.');
  } else {
    const count = scoreEnd(state.stones);
    setCall(
      count.team ? `${TEAMS[count.team].name} counting ${count.points}` : 'Blank so far',
      'The end is taking shape.',
    );
  }
}

function finishEnd() {
  const result = scoreEnd(state.stones);
  const row = { garnet: 0, cobalt: 0 };
  if (result.team) {
    row[result.team] = result.points;
    state.scores[result.team] += result.points;
  }
  state.endScores[state.end - 1] = row;
  state.scoringIds = result.scoringIds;
  const hammerNext = nextHammer(state.hammer, result.team);
  endChime(Boolean(result.team));
  if (state.end >= state.endsTotal) {
    if (state.scores.garnet === state.scores.cobalt) {
      state.endsTotal += 1;
      state.hammer = hammerNext;
      state.phase = 'endBanner';
      state.banner = {
        title: 'TIED — EXTRA END!',
        sub: `${state.scores.garnet} – ${state.scores.cobalt} · Hammer: ${TEAMS[state.hammer].name}`,
      };
      setCall('One more end', 'Winner takes the match.');
      return;
    }
    const winner = state.scores.garnet > state.scores.cobalt ? 'garnet' : 'cobalt';
    state.phase = 'matchEnd';
    state.banner = {
      title: winner === 'garnet' ? 'GARNET WINS!' : 'COBALT WINS',
      sub: `Final score ${state.scores.garnet} – ${state.scores.cobalt}`,
    };
    setCall('Match complete', winner === 'garnet'
      ? 'The button was yours today.'
      : 'The skip out-read you this time.');
    return;
  }
  state.hammer = hammerNext;
  state.phase = 'endBanner';
  state.banner = result.team
    ? {
        title: `${TEAMS[result.team].name} SCORES ${result.points}`,
        sub: `End ${state.end} · Hammer passes to ${TEAMS[state.hammer].name}`,
      }
    : {
        title: 'BLANK END',
        sub: `No score · ${TEAMS[state.hammer].name} keeps the hammer`,
      };
  setCall('End counted', 'Gold rings mark the\nscoring stones.');
}

function nextEnd() {
  state.end += 1;
  beginEnd();
}

function restartMatch() {
  state.end = 1;
  state.endsTotal = ENDS_IN_MATCH;
  state.scores = { garnet: 0, cobalt: 0 };
  state.endScores = [];
  state.hammer = 'garnet';
  beginEnd();
}

function updateSlide(dt) {
  const stone = state.activeStone;
  if (!stone) return;
  // Who is sweeping, and on which side?
  if (state.turnTeam === 'garnet') {
    state.sweeping = input.isHolding() && !stone.rest;
    state.sweepSide = !state.sweeping ? 0
      : input.mouseX < stone.x - 24 ? -1
      : input.mouseX > stone.x + 24 ? 1 : 0;
  } else {
    state.sweeping = aiWantsSweep(stone, state.aiPlan) && !stone.rest;
    state.sweepSide = 0;
  }
  if (state.sweeping) {
    brushSoundTimer -= dt;
    if (brushSoundTimer <= 0) {
      brushSwish();
      brushSoundTimer = 0.22;
    }
  }
  const substeps = 4;
  for (let i = 0; i < substeps; i++) {
    const events = stepPhysics(state.stones, dt / substeps, {
      active: state.sweeping,
      side: state.sweepSide,
    });
    for (const event of events) {
      if (event.strength > 26) {
        stoneClick(event.strength);
        sprayIce(event.x, event.y, Math.min(16, event.strength / 22));
      }
    }
    const { kept, removed } = removeOutOfPlay(state.stones);
    if (removed.length) {
      removedThisShot.push(...removed);
      state.stones = kept;
    }
  }
  if (allResting(state.stones)) finishShot();
}

function sprayIce(x, y, count) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 30 + Math.random() * 90;
    state.particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      r: 1.5 + Math.random() * 2.5,
      life: 0.9,
    });
  }
}

function updateAi(dt) {
  state.aiTimer -= dt;
  if (!state.aiPlan) {
    const isLastStone = state.thrown.cobalt === STONES_PER_END - 1;
    state.aiPlan = chooseAiShot(state.stones, 'cobalt', {
      hasHammer: state.hammer === 'cobalt',
      stonesLeft: STONES_PER_END - state.thrown.cobalt,
      isLastStone,
    });
    state.aimAngle = state.aiPlan.angle;
    state.spin = state.aiPlan.spin;
    state.power = powerForSpeed(state.aiPlan.speed);
    setCall(state.aiPlan.label, 'Cobalt calls the shot…');
  }
  if (state.aiTimer <= 0) {
    const plan = state.aiPlan;
    deliver(plan.angle, plan.speed, plan.spin, plan.label);
  }
}

function update(dt) {
  state.time += dt;
  for (const p of state.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt * 1.6;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  if (state.phase === 'charge') {
    state.power += chargeDirection * dt / 2.1;
    if (state.power >= 1) {
      state.power = 1;
      chargeDirection = -1;
    } else if (state.power <= 0) {
      state.power = 0;
      chargeDirection = 1;
    }
  } else if (state.phase === 'slide') {
    updateSlide(dt);
  } else if (state.phase === 'aiAim') {
    updateAi(dt);
  }
}

function inside(point, rect) {
  return point.x >= rect.x && point.x <= rect.x + rect.width &&
    point.y >= rect.y && point.y <= rect.y + rect.height;
}

input = attachInput(canvas, {
  onAim(x, y) {
    if (state.phase !== 'aim' && state.phase !== 'charge') return;
    if (y < HACK.y - 60) {
      const angle = Math.atan2(x - HACK.x, HACK.y - y);
      state.aimAngle = Math.max(-0.34, Math.min(0.34, angle));
    }
  },
  onPress(x, y) {
    if (shotMode) return;
    if (inside({ x, y }, UI.spinLeftButton)) state.spin = -1;
    else if (inside({ x, y }, UI.spinRightButton)) state.spin = 1;
    else if ((state.phase === 'endBanner' || state.phase === 'matchEnd') &&
        inside({ x, y }, UI.nextButton)) {
      if (state.phase === 'matchEnd') restartMatch();
      else nextEnd();
    } else if (state.phase === 'aim') {
      state.phase = 'charge';
      state.power = 0;
      chargeDirection = 1;
      setCall('Charging weight…', 'Release in the zone\nfor the shot you called.');
    }
  },
  onRelease() {
    if (state.phase !== 'charge') return;
    const speed = speedForPower(state.power);
    const label = speed < 222 ? 'Guard weight'
      : speed < 300 ? 'Draw weight'
      : speed < 445 ? 'Hit weight' : 'Peel weight!';
    deliver(state.aimAngle, speed, state.spin, label);
  },
  onSpin(spin) {
    if (state.phase === 'aim' || state.phase === 'charge') state.spin = spin;
  },
  onNudgeAim(direction) {
    if (state.phase === 'aim' || state.phase === 'charge') {
      state.aimAngle = Math.max(-0.34, Math.min(0.34, state.aimAngle + direction * 0.006));
    }
  },
  onConfirm() {
    if (state.phase === 'endBanner') nextEnd();
    else if (state.phase === 'matchEnd') restartMatch();
  },
  onRestart() {
    if (!shotMode) restartMatch();
  },
  onMute() {
    state.muted = !state.muted;
    setMuted(state.muted);
  },
  onHelp() {
    state.help = !state.help;
  },
});

// ---- Deterministic screenshot states (?shot=start|play|end) ----
// Rich, frozen positions that show the whole game at a glance: house
// stones from both teams, a brush trail, end, hammer and score.

function placedStone(team, x, y, angle = 0.4) {
  const stone = createStone(team, x, y);
  stone.angle = angle;
  stone.rest = true;
  return stone;
}

function brushTrailTo(x, y, bend) {
  const points = [];
  for (let i = 0; i <= 46; i++) {
    const t = i / 46;
    points.push({
      x: HACK.x + (x - HACK.x) * t + Math.sin(t * Math.PI) * bend,
      y: HACK.y + (y - HACK.y) * t,
      sweep: t > 0.42,
    });
  }
  return points;
}

function setupShotStart() {
  state.end = 2;
  state.scores = { garnet: 3, cobalt: 2 };
  state.endScores = [{ garnet: 2, cobalt: 0 }];
  state.hammer = 'garnet';
  state.turnTeam = 'garnet';
  state.thrown = { garnet: 5, cobalt: 5 };
  state.phase = 'aim';
  // Curling left, around the blue centre guard and back toward the button.
  state.spin = -1;
  state.aimAngle = 0.095;
  state.power = powerForSpeed(244);
  const last = placedStone('cobalt', CENTER_X + 46, HOUSE.y - 26, -0.7);
  last.trail = brushTrailTo(last.x, last.y, -34);
  state.stones = [
    placedStone('garnet', CENTER_X - 16, HOUSE.y + 14, 0.5),
    placedStone('cobalt', CENTER_X + 74, HOUSE.y + 52, 1.2),
    placedStone('garnet', CENTER_X - 84, HOUSE.y - 44, -0.3),
    placedStone('cobalt', CENTER_X - 30, 404, 0.9), // centre guard
    placedStone('garnet', CENTER_X + 96, 388, 2.1), // corner guard
    last,
  ];
  setCall('Draw around the guard', 'Garnet counting 1 — bend it\npast the blue guard.');
}

function setupShotPlay() {
  state.end = 3;
  state.scores = { garnet: 4, cobalt: 4 };
  state.endScores = [
    { garnet: 2, cobalt: 0 },
    { garnet: 0, cobalt: 2 },
  ];
  state.hammer = 'cobalt';
  state.turnTeam = 'garnet';
  state.thrown = { garnet: 6, cobalt: 5 };
  state.phase = 'slide';
  state.sweeping = true;
  state.spin = 1;
  const runner = placedStone('garnet', CENTER_X - 58, 452, 0.8);
  runner.rest = false;
  runner.delivered = true;
  runner.vx = 26;
  runner.vy = -148;
  runner.trail = brushTrailTo(runner.x, runner.y, -26);
  state.activeStone = runner;
  state.stones = [
    placedStone('cobalt', CENTER_X + 10, HOUSE.y + 8, -0.5),
    placedStone('garnet', CENTER_X - 66, HOUSE.y + 58, 1.4),
    placedStone('cobalt', CENTER_X + 88, HOUSE.y - 38, 0.2),
    placedStone('garnet', CENTER_X + 30, 398, -1.1),
    runner,
  ];
  state.time = 1.35;
  setCall('Draw weight — sweep!', 'Brushes bend the line\naround the guard.');
}

function setupShotEnd() {
  state.end = 3;
  state.scores = { garnet: 5, cobalt: 4 };
  state.endScores = [
    { garnet: 2, cobalt: 0 },
    { garnet: 0, cobalt: 2 },
    { garnet: 2, cobalt: 0 },
  ];
  state.hammer = 'cobalt';
  state.turnTeam = 'cobalt';
  state.thrown = { garnet: 8, cobalt: 8 };
  state.phase = 'endBanner';
  const hero = placedStone('garnet', CENTER_X - 12, HOUSE.y + 10, 0.6);
  hero.trail = brushTrailTo(hero.x, hero.y, 30);
  const second = placedStone('garnet', CENTER_X + 52, HOUSE.y - 34, -0.9);
  state.stones = [
    hero,
    second,
    placedStone('cobalt', CENTER_X + 96, HOUSE.y + 44, 1.7),
    placedStone('cobalt', CENTER_X - 104, HOUSE.y - 20, 0.1),
    placedStone('garnet', CENTER_X - 38, 402, 2.4),
    placedStone('cobalt', CENTER_X + 24, HOUSE.y + 118, -1.8),
  ];
  state.scoringIds = [hero.id, second.id];
  state.banner = {
    title: 'GARNET SCORES 2',
    sub: 'End 3 · Hammer passes to COBALT',
  };
  setCall('End counted', 'Gold rings mark the\nscoring stones.');
}

if (shotMode === 'start') setupShotStart();
else if (shotMode === 'play') setupShotPlay();
else if (shotMode === 'end') setupShotEnd();
else restartMatch();

let lastTimestamp = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTimestamp) / 1000);
  lastTimestamp = now;
  if (!shotMode) update(dt);
  drawScene(ctx, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
