// physics.js — how a curling stone moves: ice friction, the late curl as
// rotation bites, sweeping, and stone-on-stone collisions. Pure functions
// over plain stone objects, so the AI can simulate whole shots with the
// exact same code the live game runs.

import { BACK_Y, HACK, PHYSICS, SHEET, STONE_RADIUS } from './config.js';

let nextStoneId = 1;

export function createStone(team, x = HACK.x, y = HACK.y) {
  return {
    id: nextStoneId++,
    team,
    x,
    y,
    vx: 0,
    vy: 0,
    spin: 1, // +1 curls right, -1 curls left
    angle: 0, // handle rotation, for drawing
    rest: true,
    touched: false, // has this delivery struck another stone?
    delivered: false, // is this the stone just thrown?
    trail: [], // {x, y, sweep} points the brush trail is drawn from
  };
}

export const stoneSpeed = (stone) => Math.hypot(stone.vx, stone.vy);
export const allResting = (stones) => stones.every((s) => s.rest);

// Angle 0 is straight up the sheet toward the house; positive tilts right.
export function launchStone(stone, angle, speed, spin) {
  stone.vx = Math.sin(angle) * speed;
  stone.vy = -Math.cos(angle) * speed;
  stone.spin = spin;
  stone.rest = false;
  stone.touched = false;
  stone.delivered = true;
  stone.trail = [{ x: stone.x, y: stone.y, sweep: false }];
}

// Sideways acceleration from rotation. It is gentle while the stone runs
// fast and bites harder as it slows — the late curl that makes a draw bend
// around a guard in its last metres.
export function curlAcceleration(stone, sweeping) {
  const speed = stoneSpeed(stone);
  const bite = Math.min(1.05, Math.max(0.2, 1.2 - speed / 380));
  const strength = PHYSICS.curl * bite * (sweeping ? PHYSICS.sweepCurlFactor : 1);
  const ux = stone.vx / speed;
  const uy = stone.vy / speed;
  // Perpendicular to travel, on the side the handle is turning toward.
  return { ax: -uy * stone.spin * strength, ay: ux * stone.spin * strength };
}

function stepStone(stone, dt, sweep) {
  if (stone.rest) return;
  const speed = stoneSpeed(stone);
  if (speed <= PHYSICS.stopSpeed) {
    stone.vx = 0;
    stone.vy = 0;
    stone.rest = true;
    return;
  }
  const sweeping = sweep.active && stone.delivered;
  const curl = curlAcceleration(stone, sweeping);
  let ax = curl.ax;
  let ay = curl.ay;
  if (sweeping && sweep.side !== 0) {
    // Brushing harder on one side of the running band bends the line
    // toward that side — the skip's last word on where the stone finishes.
    ax += sweep.side * PHYSICS.sweepBend;
  }
  // Friction always opposes travel; sweeping melts a film of water under
  // the stone, so it decelerates less and runs farther.
  const friction = PHYSICS.friction * (sweeping ? PHYSICS.sweepFrictionFactor : 1);
  ax -= (stone.vx / speed) * friction;
  ay -= (stone.vy / speed) * friction;
  stone.vx += ax * dt;
  stone.vy += ay * dt;
  stone.x += stone.vx * dt;
  stone.y += stone.vy * dt;
  stone.angle += stone.spin * dt * 1.6;
  const last = stone.trail[stone.trail.length - 1];
  if (!last || Math.hypot(stone.x - last.x, stone.y - last.y) > 7) {
    stone.trail.push({ x: stone.x, y: stone.y, sweep: sweeping });
    if (stone.trail.length > 240) stone.trail.shift();
  }
}

// Equal-mass elastic collision with a whisper of tangential loss, the way
// granite answers granite: the struck stone takes the line, the shooter
// deflects and keeps a little roll.
function collidePair(a, b, events) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const minDist = STONE_RADIUS * 2;
  if (dist === 0 || dist >= minDist) return;
  const nx = dx / dist;
  const ny = dy / dist;
  const overlap = (minDist - dist) / 2;
  a.x -= nx * overlap;
  a.y -= ny * overlap;
  b.x += nx * overlap;
  b.y += ny * overlap;
  const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  if (closing <= 0) return;
  const impulse = ((1 + PHYSICS.restitution) / 2) * closing;
  a.vx -= impulse * nx;
  a.vy -= impulse * ny;
  b.vx += impulse * nx;
  b.vy += impulse * ny;
  // A struck stone inherits a hint of the shooter's rotation.
  if (b.rest) b.spin = a.spin;
  if (a.rest) a.spin = b.spin;
  a.rest = stoneSpeed(a) <= PHYSICS.stopSpeed;
  b.rest = stoneSpeed(b) <= PHYSICS.stopSpeed;
  if (a.delivered) a.touched = true;
  if (b.delivered) b.touched = true;
  events.push({ type: 'collide', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, strength: closing });
}

// Advance every stone by dt. sweep = {active, side} for the delivered stone.
// Returns collision events for sound and ice spray.
export function stepPhysics(stones, dt, sweep = { active: false, side: 0 }) {
  const events = [];
  for (const stone of stones) stepStone(stone, dt, sweep);
  for (let i = 0; i < stones.length; i++) {
    for (let j = i + 1; j < stones.length; j++) {
      collidePair(stones[i], stones[j], events);
    }
  }
  for (const stone of stones) {
    if (!stone.rest && stoneSpeed(stone) <= PHYSICS.stopSpeed) {
      stone.vx = 0;
      stone.vy = 0;
      stone.rest = true;
    }
  }
  return events;
}

// Stones that have left play: over a sideline, or fully past the back line.
export function removeOutOfPlay(stones) {
  const removed = [];
  const kept = stones.filter((stone) => {
    const out =
      stone.x < SHEET.x ||
      stone.x > SHEET.x + SHEET.width ||
      stone.y + STONE_RADIUS < BACK_Y;
    if (out) removed.push(stone);
    return !out;
  });
  return { kept, removed };
}

export const cloneStones = (stones) =>
  stones.map((s) => ({ ...s, delivered: false, trail: [] }));

// Play a whole delivery out on a clone and return the resting position.
// The AI's imagination and the aim guide both run on this.
export function simulateShot(stones, team, angle, speed, spin) {
  const sim = cloneStones(stones);
  const shooter = createStone(team);
  launchStone(shooter, angle, speed, spin);
  sim.push(shooter);
  const dt = 1 / 120;
  for (let t = 0; t < 14 && !allResting(sim); t += dt) {
    stepPhysics(sim, dt);
    const { kept } = removeOutOfPlay(sim);
    sim.length = 0;
    sim.push(...kept);
    if (!sim.includes(shooter)) break;
  }
  return { stones: sim, shooter };
}

// The dotted line the skip sees: where this delivery would run, curl and
// all, stopping at the first stone it would meet.
export function predictPath(stones, angle, speed, spin) {
  const ghost = createStone('garnet');
  launchStone(ghost, angle, speed, spin);
  const points = [{ x: ghost.x, y: ghost.y }];
  const dt = 1 / 60;
  for (let t = 0; t < 14 && !ghost.rest; t += dt) {
    stepPhysics([ghost], dt);
    const hit = stones.some(
      (s) => Math.hypot(s.x - ghost.x, s.y - ghost.y) < STONE_RADIUS * 2,
    );
    if (t % 0.12 < dt) points.push({ x: ghost.x, y: ghost.y });
    if (hit) break;
  }
  points.push({ x: ghost.x, y: ghost.y });
  return points;
}
