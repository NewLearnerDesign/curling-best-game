// ai.js — the Cobalt skip. It reads the house the way a skip does: draw
// to the button, guard the front, freeze, or take out the shot stone —
// then it plays every candidate out in simulation (the same physics the
// live game runs) and throws the one that leaves the best position.
// A small execution error keeps it human and beatable.

import { CENTER_X, HACK, HOUSE, PHYSICS, otherTeam } from './config.js';
import { simulateShot } from './physics.js';
import { evaluatePosition, isGuard, isInHouse, scoreEnd } from './scoring.js';

// Speed whose friction run ends at a target point (before curl is added).
function drawSpeedTo(x, y) {
  const distance = Math.hypot(x - HACK.x, y - HACK.y);
  return Math.sqrt(2 * PHYSICS.friction * distance);
}

function angleTo(x, y) {
  return Math.atan2(x - HACK.x, HACK.y - y);
}

// The shots a skip would call from this position, before simulation.
function candidateShots(stones, team, context) {
  const rival = otherTeam(team);
  const candidates = [];
  const drawSpots = [
    { x: HOUSE.x, y: HOUSE.y, label: 'Draw to the button' },
    { x: HOUSE.x - 42, y: HOUSE.y + 20, label: 'Draw to the four-foot' },
    { x: HOUSE.x + 42, y: HOUSE.y + 20, label: 'Draw to the four-foot' },
    { x: HOUSE.x, y: HOUSE.y - 44, label: 'Draw behind the tee' },
    { x: HOUSE.x - 58, y: HOUSE.y - 18, label: 'Corner draw' },
    { x: HOUSE.x + 58, y: HOUSE.y - 18, label: 'Corner draw' },
    { x: HOUSE.x, y: HOUSE.y + 74, label: 'Draw to the top of the house' },
  ];
  for (const spot of drawSpots) {
    candidates.push({
      kind: 'draw',
      label: spot.label,
      angle: angleTo(spot.x, spot.y),
      speed: drawSpeedTo(spot.x, spot.y),
      spin: spot.x <= CENTER_X ? -1 : 1,
    });
  }
  // Guards matter most when we hold shot stone or the hammer is coming.
  const count = scoreEnd(stones);
  if (count.team === team || context.hasHammer || stones.length < 6) {
    for (const gx of [CENTER_X, CENTER_X - 52, CENTER_X + 52]) {
      candidates.push({
        kind: 'guard',
        label: 'Guard the house',
        angle: angleTo(gx, 402),
        speed: drawSpeedTo(gx, 402),
        spin: gx <= CENTER_X ? -1 : 1,
      });
    }
  }
  // Take-outs: every rival stone in the house, plus a guard that is
  // shielding one. Weight rises with how deep the target sits.
  for (const target of stones) {
    if (target.team !== rival) continue;
    const inHouse = isInHouse(target);
    if (!inHouse && !isGuard(target)) continue;
    const depth = Math.max(0, HOUSE.y + 90 - target.y);
    candidates.push({
      kind: inHouse ? 'takeout' : 'peel',
      label: inHouse ? 'Take-out' : 'Peel the guard',
      angle: angleTo(target.x, target.y),
      speed: 345 + depth * 0.35,
      spin: target.x <= CENTER_X ? -1 : 1,
    });
    // A gentler hit-and-stay, for when removing both is wasteful.
    if (inHouse) {
      candidates.push({
        kind: 'hit-stay',
        label: 'Hit and stay',
        angle: angleTo(target.x, target.y),
        speed: 300 + depth * 0.3,
        spin: target.x <= CENTER_X ? -1 : 1,
      });
    }
  }
  return candidates;
}

// Roughly normal noise for the execution error.
function jitter(scale) {
  return ((Math.random() + Math.random() + Math.random()) / 1.5 - 1) * scale;
}

// Choose and return one delivery: {angle, speed, spin, kind, label}.
// context: {hasHammer, stonesLeft, isLastStone}
export function chooseAiShot(stones, team, context) {
  const countBefore = scoreEnd(stones);
  let best = null;
  for (const candidate of candidateShots(stones, team, context)) {
    // Search a small fan of lines and weights around the called shot;
    // curl means the line that arrives is never the line that was aimed.
    for (let offset = -0.072; offset <= 0.072; offset += 0.018) {
      for (const factor of [0.985, 1.015]) {
        const angle = candidate.angle + offset;
        const speed = candidate.speed * factor;
        const result = simulateShot(stones, team, angle, speed, candidate.spin);
        let value = evaluatePosition(result.stones, team);
        // With the hammer and the last stone, a blank keeps the hammer —
        // worth more than a single point. Without it, force the issue.
        const count = scoreEnd(result.stones);
        if (context.isLastStone && context.hasHammer) {
          if (count.team === null) value += 55;
          if (count.team === team && count.points === 1) value -= 25;
        }
        if (context.isLastStone && !context.hasHammer && count.team === team) {
          value += 40; // a steal is gold
        }
        // Early in the end, with stones still to come, clearing the house
        // just to blank it wastes the end: build a position instead.
        // The hit is still right when the rival is counting two or more.
        const rivalCounting = countBefore.team === otherTeam(team)
          ? countBefore.points : 0;
        if (rivalCounting < 2 && !context.isLastStone) {
          const left = context.stonesLeft;
          const hitPenalty = left >= 6 ? 190 : left >= 4 ? 130 : left >= 3 ? 70 : left >= 2 ? 25 : 0;
          if (candidate.kind === 'takeout' || candidate.kind === 'peel') value -= hitPenalty;
          if (candidate.kind === 'hit-stay') value -= hitPenalty * 0.85;
        }
        // Prefer the called line when simulations tie, so play looks sane.
        value -= Math.abs(offset) * 30;
        if (!best || value > best.value) {
          best = { ...candidate, angle, speed, value };
        }
      }
    }
  }
  // The skip calls it perfectly; the thrower is only human.
  best.angle += jitter(0.0038);
  best.speed *= 1 + jitter(0.013);
  return best;
}

// Should the AI's sweepers be working on this stone right now? Sweep a
// draw that is dying short of the house; leave hits alone.
export function aiWantsSweep(stone, plan) {
  if (!plan || (plan.kind !== 'draw' && plan.kind !== 'guard')) return false;
  const speed = Math.hypot(stone.vx, stone.vy);
  return speed > 70 && speed < 205 && stone.y > HOUSE.y + 60;
}
