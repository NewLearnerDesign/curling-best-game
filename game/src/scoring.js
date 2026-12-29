// scoring.js — the real curling count. Only the team with the stone
// closest to the button scores, one point for each of its stones nearer
// the button than the opponent's best. Also the position judgement the
// AI uses to tell a good end from a bad one.

import { CENTER_X, HOG_Y, HOUSE, STONE_RADIUS, otherTeam } from './config.js';

export const distanceToButton = (stone) =>
  Math.hypot(stone.x - HOUSE.x, stone.y - HOUSE.y);

// Any part of the stone inside the outer ring counts as in the house.
export const isInHouse = (stone) =>
  distanceToButton(stone) - STONE_RADIUS <= HOUSE.radius;

// The guard zone: between the hog line and the front of the house, where
// a stone shields the house behind it.
export const isGuard = (stone) =>
  stone.y > HOUSE.y + HOUSE.radius - STONE_RADIUS && stone.y < HOG_Y;

export function scoreEnd(stones) {
  const inHouse = stones
    .filter(isInHouse)
    .sort((a, b) => distanceToButton(a) - distanceToButton(b));
  if (inHouse.length === 0) {
    return { team: null, points: 0, scoringIds: [], shotStone: null };
  }
  const shotStone = inHouse[0];
  const rivalBest = inHouse.find((s) => s.team !== shotStone.team);
  const rivalDist = rivalBest ? distanceToButton(rivalBest) : Infinity;
  const scoring = inHouse.filter(
    (s) => s.team === shotStone.team && distanceToButton(s) < rivalDist,
  );
  return {
    team: shotStone.team,
    points: scoring.length,
    scoringIds: scoring.map((s) => s.id),
    shotStone,
  };
}

// Who is counting right now, mid-end — the same rule, read live.
export const provisionalScore = (stones) => scoreEnd(stones);

// A rough value of the position for one team, for the AI's shot choice:
// the count dominates, then shot stone, then stones that are hard to move
// (buried behind a guard, near the centre line) and useful guards.
export function evaluatePosition(stones, team) {
  const rival = otherTeam(team);
  const count = scoreEnd(stones);
  let value = 0;
  if (count.team === team) value += 120 * count.points + 30;
  if (count.team === rival) value -= 120 * count.points + 30;
  for (const stone of stones) {
    const sign = stone.team === team ? 1 : -1;
    value += sign * 3; // a stone still in play is a stone that can count
    if (isInHouse(stone)) {
      // Closer and more central is worth more; a stone on the button is
      // the best real estate on the sheet.
      value += sign * (42 - distanceToButton(stone) / 9);
      if (Math.abs(stone.x - CENTER_X) < 34) value += sign * 5;
    } else if (isGuard(stone)) {
      // A centre guard guards the draw path; a corner guard guards less.
      const centrality = 1 - Math.min(1, Math.abs(stone.x - CENTER_X) / 170);
      value += sign * (4 + 9 * centrality);
    }
  }
  return value;
}

// After an end: the team that did not score takes the hammer (last stone)
// next end. A blank end leaves the hammer where it was.
export function nextHammer(currentHammer, scoredTeam) {
  if (!scoredTeam) return currentHammer;
  return otherTeam(scoredTeam);
}
