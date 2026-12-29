// render.js — drawing the rink from above: pebbled ice, the house rings,
// granite stones with coloured handles, brush trails, the aim line the
// skip sees, and a scoreboard in the sport's own spirit. One job: turn
// game state into a picture a stranger reads as curling in two seconds.
// Layout rule for this revision: every label sits fully inside its panel
// or sheet edge, and no two labels share the same band — the weight
// zones stagger over two rows, the help lines are short enough for the
// panel, and the SWEEP call rides in a pill clear of THE HOUSE label.

import {
  BACK_Y, CENTER_X, HACK, HOG_Y, HOUSE, HOUSE_RINGS, SHEET, STONE_RADIUS,
  TEAMS, UI, VIEW, WEIGHT_ZONES, powerForSpeed,
} from './config.js';
import { predictPath } from './physics.js';
import { provisionalScore } from './scoring.js';

const INK = '#f4f7fb';
const MUTED = '#9fb4cc';
const PANEL = '#16233a';
const GOLD = '#f2c14e';

// Deterministic ice pebble: same rink every frame, no flicker.
function seededSpeckles(count) {
  let seed = 1234567;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  return Array.from({ length: count }, () => ({
    x: SHEET.x + rand() * SHEET.width,
    y: SHEET.y + rand() * SHEET.height,
    r: 0.8 + rand() * 1.9,
    a: 0.05 + rand() * 0.13,
  }));
}
const PEBBLES = seededSpeckles(900);

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, value, x, y, size, color = INK, align = 'left', weight = 700) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px Arial, Helvetica, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(value, x, y);
}

function drawArena(ctx) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, '#0d1626');
  grad.addColorStop(1, '#1a2a44');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Title bar.
  ctx.fillStyle = '#0a1220';
  ctx.fillRect(0, 0, VIEW.width, 60);
  ctx.fillStyle = GOLD;
  ctx.fillRect(0, 60, VIEW.width, 3);
  text(ctx, 'BUTTON & BROOM', 24, 31, 30, INK, 'left', 900);
  text(ctx, 'C U R L I N G', 330, 33, 17, GOLD, 'left', 800);
  text(ctx, 'FROSTLINE ARENA', VIEW.width - 24, 31, 17, MUTED, 'right', 800);
}

function drawSheet(ctx) {
  // Wooden boards around the ice.
  ctx.fillStyle = '#6b4a2f';
  roundRect(ctx, SHEET.x - 14, SHEET.y - 14, SHEET.width + 28, SHEET.height + 28, 18);
  ctx.fill();
  ctx.fillStyle = '#7d5836';
  roundRect(ctx, SHEET.x - 8, SHEET.y - 8, SHEET.width + 16, SHEET.height + 16, 14);
  ctx.fill();
  // Ice with a soft lengthwise sheen.
  const ice = ctx.createLinearGradient(SHEET.x, 0, SHEET.x + SHEET.width, 0);
  ice.addColorStop(0, '#dceef6');
  ice.addColorStop(0.5, '#f4fafc');
  ice.addColorStop(1, '#d7e9f2');
  ctx.fillStyle = ice;
  ctx.fillRect(SHEET.x, SHEET.y, SHEET.width, SHEET.height);
  ctx.save();
  ctx.beginPath();
  ctx.rect(SHEET.x, SHEET.y, SHEET.width, SHEET.height);
  ctx.clip();
  for (const p of PEBBLES) {
    ctx.fillStyle = `rgba(90,140,175,${p.a})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Faint skate-polished lanes.
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(SHEET.x + 60 + i * 140, SHEET.y, 44, SHEET.height);
  }
  ctx.restore();
  // Centre line, tee line, back line, hog line.
  ctx.strokeStyle = 'rgba(29,111,224,0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(CENTER_X, SHEET.y);
  ctx.lineTo(CENTER_X, SHEET.y + SHEET.height);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(20,40,70,0.5)';
  ctx.beginPath();
  ctx.moveTo(SHEET.x, HOUSE.y);
  ctx.lineTo(SHEET.x + SHEET.width, HOUSE.y);
  ctx.moveTo(SHEET.x, BACK_Y);
  ctx.lineTo(SHEET.x + SHEET.width, BACK_Y);
  ctx.stroke();
  ctx.fillStyle = '#d7263d';
  ctx.fillRect(SHEET.x, HOG_Y - 4, SHEET.width, 8);
  text(ctx, 'HOG LINE', SHEET.x + 6, HOG_Y - 18, 12.5, '#b01e32', 'left', 800);
  text(ctx, 'BACK LINE', SHEET.x + 10, BACK_Y + 16, 12, 'rgba(20,40,70,0.65)', 'left', 800);
  drawHouse(ctx);
  drawHack(ctx);
}

function drawHouse(ctx) {
  const ringColors = ['#1d6fe0', '#ffffff', '#d7263d', '#ffffff'];
  for (let i = 0; i < HOUSE_RINGS.length; i++) {
    ctx.fillStyle = ringColors[i];
    ctx.beginPath();
    ctx.arc(HOUSE.x, HOUSE.y, HOUSE_RINGS[i], 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(15,35,60,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  // The button itself.
  ctx.fillStyle = '#16233a';
  ctx.beginPath();
  ctx.arc(HOUSE.x, HOUSE.y, 6, 0, Math.PI * 2);
  ctx.fill();
  // Labelled from the clear ice left of the rings, on a pale pill, so
  // guard stones and brush trails in front of the house can never
  // print over it (they did when it sat under the rings).
  ctx.fillStyle = 'rgba(255,255,255,0.78)';
  roundRect(ctx, SHEET.x + 18, HOUSE.y - 14, 108, 28, 14);
  ctx.fill();
  text(ctx, 'THE HOUSE', SHEET.x + 72, HOUSE.y + 1, 14, 'rgba(20,40,70,0.78)', 'center', 900);
}

function drawHack(ctx) {
  ctx.fillStyle = '#33465e';
  roundRect(ctx, HACK.x - 34, HACK.y + 16, 68, 14, 6);
  ctx.fill();
  ctx.fillStyle = '#16233a';
  roundRect(ctx, HACK.x - 26, HACK.y + 20, 18, 7, 3);
  ctx.fill();
  roundRect(ctx, HACK.x + 8, HACK.y + 20, 18, 7, 3);
  ctx.fill();
  text(ctx, 'HACK', HACK.x + 52, HACK.y + 23, 12, 'rgba(20,40,70,0.65)', 'left', 800);
}

// The brush trail: a polished bright path where the sweepers worked,
// fading behind the stone. This is the mark sweeping leaves on the ice.
function drawTrail(ctx, stone) {
  const trail = stone.trail;
  if (!trail || trail.length < 2) return;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 1; i < trail.length; i++) {
    const fade = i / trail.length;
    if (trail[i].sweep) {
      ctx.strokeStyle = `rgba(255,214,110,${0.16 + fade * 0.5})`;
      ctx.lineWidth = 30;
      ctx.beginPath();
      ctx.moveTo(trail[i - 1].x, trail[i - 1].y);
      ctx.lineTo(trail[i].x, trail[i].y);
      ctx.stroke();
      ctx.strokeStyle = `rgba(255,252,240,${0.25 + fade * 0.65})`;
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.moveTo(trail[i - 1].x, trail[i - 1].y);
      ctx.lineTo(trail[i].x, trail[i].y);
      ctx.stroke();
    } else {
      ctx.strokeStyle = `rgba(110,160,195,${0.05 + fade * 0.16})`;
      ctx.lineWidth = 13;
      ctx.beginPath();
      ctx.moveTo(trail[i - 1].x, trail[i - 1].y);
      ctx.lineTo(trail[i].x, trail[i].y);
      ctx.stroke();
    }
  }
}

export function drawStone(ctx, stone, highlight = false) {
  const team = TEAMS[stone.team];
  // Shadow.
  ctx.fillStyle = 'rgba(15,35,60,0.28)';
  ctx.beginPath();
  ctx.ellipse(stone.x + 4, stone.y + 6, STONE_RADIUS, STONE_RADIUS * 0.82, 0, 0, Math.PI * 2);
  ctx.fill();
  if (highlight) {
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(stone.x, stone.y, STONE_RADIUS + 7, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Granite body.
  const body = ctx.createRadialGradient(
    stone.x - 7, stone.y - 8, 4, stone.x, stone.y, STONE_RADIUS,
  );
  body.addColorStop(0, '#c9d2d9');
  body.addColorStop(0.65, '#8d99a4');
  body.addColorStop(1, '#5d6a75');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(stone.x, stone.y, STONE_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,35,55,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Coloured handle band: red Garnet, blue Cobalt, readable at a glance.
  ctx.strokeStyle = team.color;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(stone.x, stone.y, STONE_RADIUS - 6, 0, Math.PI * 2);
  ctx.stroke();
  // The handle itself, turning with the stone's rotation.
  ctx.save();
  ctx.translate(stone.x, stone.y);
  ctx.rotate(stone.angle || 0);
  ctx.fillStyle = team.dark;
  roundRect(ctx, -13, -4.5, 26, 9, 4.5);
  ctx.fill();
  ctx.fillStyle = team.color;
  roundRect(ctx, -13, -4.5, 26, 5, 2.5);
  ctx.fill();
  ctx.fillStyle = team.light;
  ctx.beginPath();
  ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Ice shine.
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath();
  ctx.ellipse(stone.x - 8, stone.y - 10, 6, 3.4, -0.6, 0, Math.PI * 2);
  ctx.fill();
}

// Two brushes working the ice in front of the running stone. The SWEEP!
// call sits in a white pill behind the stone (below it on screen),
// clamped inside the sheet and steered out of the guard band in front
// of the house (y ~388..416) where resting stones sit.
function drawBrushes(ctx, stone, time) {
  const speed = Math.hypot(stone.vx, stone.vy) || 1;
  const ux = stone.vx / speed;
  const uy = stone.vy / speed;
  const px = -uy;
  const py = ux;
  for (const side of [-1, 1]) {
    const scrub = Math.sin(time * 26 + (side > 0 ? Math.PI : 0)) * 13;
    const bx = stone.x + ux * (STONE_RADIUS + 17) + px * (side * 15 + scrub * 0.4);
    const by = stone.y + uy * (STONE_RADIUS + 17) + py * (side * 15 + scrub * 0.4);
    // Handle reaching back toward the sweeper.
    ctx.strokeStyle = '#8a5a33';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(bx - ux * 52 + px * side * 20, by - uy * 52 + py * side * 20);
    ctx.stroke();
    // Brush head.
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(Math.atan2(uy, ux));
    ctx.fillStyle = side < 0 ? TEAMS.garnet.color : TEAMS.cobalt.color;
    roundRect(ctx, -7, -17, 14, 34, 5);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = -2; i <= 2; i++) ctx.fillRect(-5, i * 6 - 1.5, 10, 3);
    ctx.restore();
  }
  const houseLabelY = HOUSE.y + HOUSE.radius + 24; // 402
  let pillY = stone.y + 66;
  if (Math.abs(pillY - houseLabelY) < 34) pillY = stone.y - 66;
  pillY = Math.max(SHEET.y + 26, Math.min(SHEET.y + SHEET.height - 26, pillY));
  const pillX = Math.max(SHEET.x + 72, Math.min(SHEET.x + SHEET.width - 72, stone.x));
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  roundRect(ctx, pillX - 62, pillY - 19, 124, 38, 19);
  ctx.fill();
  ctx.strokeStyle = '#b01e32';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  text(ctx, 'SWEEP!', pillX, pillY + 1, 24, '#b01e32', 'center', 900);
}

function drawAimGuide(ctx, state) {
  const speed = 130 + state.power * 380;
  const points = predictPath(state.stones, state.aimAngle, speed, state.spin);
  ctx.fillStyle = 'rgba(242,193,78,0.95)';
  points.forEach((point, i) => {
    if (i % 2 === 1) return;
    ctx.beginPath();
    ctx.arc(point.x, point.y, i === points.length - 1 ? 7 : 4.2, 0, Math.PI * 2);
    ctx.fill();
  });
  // The skip's broom on the ice where the line is aimed.
  const aimX = HACK.x + Math.sin(state.aimAngle) * 470;
  const aimY = HACK.y - Math.cos(state.aimAngle) * 470;
  ctx.strokeStyle = '#8a5a33';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(aimX, aimY);
  ctx.lineTo(aimX + 26, aimY - 58);
  ctx.stroke();
  ctx.fillStyle = TEAMS[state.turnTeam].color;
  roundRect(ctx, aimX - 17, aimY - 8, 34, 15, 5);
  ctx.fill();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PANEL;
  roundRect(ctx, x, y, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(242,193,78,0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawHammerBadge(ctx, x, y, scale = 1) {
  // A little hammer: last-stone advantage, worn by one team each end.
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.rotate(-0.6);
  ctx.fillStyle = '#c98d4b';
  ctx.fillRect(-3, -2, 6, 26);
  ctx.fillStyle = GOLD;
  roundRect(ctx, -13, -14, 26, 13, 3);
  ctx.fill();
  ctx.restore();
}

function drawScoreboard(ctx, state) {
  panel(ctx, 16, 76, 312, 700);
  text(ctx, 'SCOREBOARD', 172, 106, 21, GOLD, 'center', 900);
  text(ctx, `END ${state.end} / ${state.endsTotal}`, 172, 142, 30, INK, 'center', 900);
  let y = 196;
  for (const id of ['garnet', 'cobalt']) {
    const team = TEAMS[id];
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    roundRect(ctx, 34, y - 44, 276, 96, 12);
    ctx.fill();
    ctx.fillStyle = team.color;
    ctx.beginPath();
    ctx.arc(66, y - 12, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8edf2';
    ctx.beginPath();
    ctx.arc(66, y - 12, 9, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, team.name, 94, y - 14, 27, INK, 'left', 900);
    if (state.hammer === id) {
      // Small badge on its own row, clear of the stones-left row below.
      drawHammerBadge(ctx, 104, y + 14, 0.72);
      text(ctx, 'HAMMER', 124, y + 14, 15, GOLD, 'left', 900);
    } else {
      text(ctx, id === 'garnet' ? 'YOU' : 'COMPUTER', 94, y + 11, 15, MUTED, 'left', 800);
    }
    text(ctx, String(state.scores[id]), 292, y - 4, 58, INK, 'right', 900);
    // Stones still to throw this end. The label gets its own clear run
    // (x 34..~104) and the dots start at x 120, so neither clips the
    // other nor the card edge.
    const left = 8 - state.thrown[id];
    text(ctx, 'stones left', 34, y + 40, 13, MUTED, 'left', 700);
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i < left ? team.color : 'rgba(255,255,255,0.14)';
      ctx.beginPath();
      ctx.arc(120 + i * 20, y + 40, 8, 0, Math.PI * 2);
      ctx.fill();
    }
    y += 118;
  }
  // End-by-end table, the way a rink scoreboard keeps it. Column width
  // shrinks for an extra end so the GAR/COB row labels stay in-panel.
  text(ctx, 'END BY END', 172, y + 6, 16, GOLD, 'center', 900);
  const tableY = y + 34;
  const colW = Math.min(52, 216 / state.endsTotal);
  const startX = 184 - (state.endsTotal * colW) / 2;
  for (let e = 0; e < state.endsTotal; e++) {
    const cx = startX + e * colW + colW / 2;
    ctx.fillStyle = e + 1 === state.end ? 'rgba(242,193,78,0.2)' : 'rgba(255,255,255,0.05)';
    roundRect(ctx, startX + e * colW + 3, tableY - 16, colW - 6, 92, 8);
    ctx.fill();
    text(ctx, String(e + 1), cx, tableY, 16, MUTED, 'center', 900);
    const row = state.endScores[e];
    text(ctx, row ? String(row.garnet) : '–', cx, tableY + 30, 22, TEAMS.garnet.light, 'center', 900);
    text(ctx, row ? String(row.cobalt) : '–', cx, tableY + 60, 22, TEAMS.cobalt.light, 'center', 900);
  }
  text(ctx, 'GAR', startX - 12, tableY + 30, 13, TEAMS.garnet.light, 'right', 900);
  text(ctx, 'COB', startX - 12, tableY + 60, 13, TEAMS.cobalt.light, 'right', 900);
  // Who is counting right now.
  const count = provisionalScore(state.stones);
  const countText = count.team
    ? `COUNTING: ${TEAMS[count.team].name} ${count.points}`
    : 'COUNTING: NOBODY YET';
  ctx.fillStyle = count.team ? TEAMS[count.team].color : 'rgba(255,255,255,0.12)';
  roundRect(ctx, 34, tableY + 96, 276, 44, 10);
  ctx.fill();
  text(ctx, countText, 172, tableY + 119, 19, '#ffffff', 'center', 900);
  text(ctx, 'Only the closest team scores —', 172, tableY + 164, 14, MUTED, 'center', 600);
  text(ctx, 'one point per stone nearer the', 172, tableY + 186, 14, MUTED, 'center', 600);
  text(ctx, 'button than the rival’s best.', 172, tableY + 208, 14, MUTED, 'center', 600);
  drawHammerBadge(ctx, 52, 736);
  text(ctx, 'HAMMER = LAST STONE', 76, 736, 14, GOLD, 'left', 800);
}

function drawWeightMeter(ctx, state) {
  // The meter spans the panel's inner width exactly (x 976..1240).
  const x = 976;
  const w = 264;
  const y = 486;
  text(ctx, 'WEIGHT', x, y - 28, 17, GOLD, 'left', 900);
  const speed = 130 + state.power * 380;
  text(ctx, state.phase === 'aim' || state.phase === 'charge' ? `${Math.round(speed)}` : '', x + w, y - 28, 17, MUTED, 'right', 800);
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  roundRect(ctx, x, y, w, 30, 8);
  ctx.fill();
  // Zone labels stagger over two rows (GUARD/HIT above, DRAW/PEEL
  // below) with a tick up to their zone: GUARD and DRAW sit only ~30px
  // apart on the bar, so one shared row made them print over each other.
  WEIGHT_ZONES.forEach((zone, i) => {
    const zx = x + powerForSpeed(zone.from) * w;
    const zw = (powerForSpeed(zone.to) - powerForSpeed(zone.from)) * w;
    ctx.fillStyle = zone.color;
    ctx.globalAlpha = 0.75;
    roundRect(ctx, zx, y + 3, Math.max(8, zw), 24, 5);
    ctx.fill();
    ctx.globalAlpha = 1;
    const labelY = y + (i % 2 === 0 ? 46 : 68);
    const labelX = Math.max(x + 24, Math.min(x + w - 24, zx + zw / 2));
    ctx.strokeStyle = zone.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(zx + zw / 2, y + 32);
    ctx.lineTo(labelX, labelY - 11);
    ctx.stroke();
    text(ctx, zone.label, labelX, labelY, 13, zone.color, 'center', 900);
  });
  // The marker: where the charged weight sits.
  const mx = x + state.power * w;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(mx, y - 8);
  ctx.lineTo(mx - 9, y - 22);
  ctx.lineTo(mx + 9, y - 22);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(mx - 2.5, y - 4, 5, 38);
}

function drawControlPanel(ctx, state) {
  panel(ctx, 952, 76, 312, 700);
  const turn = TEAMS[state.turnTeam];
  ctx.fillStyle = turn.color;
  roundRect(ctx, 970, 94, 276, 58, 12);
  ctx.fill();
  const turnLabel =
    state.phase === 'endBanner' || state.phase === 'matchEnd'
      ? 'END COMPLETE'
      : state.turnTeam === 'garnet'
        ? 'YOUR TURN · GARNET'
        : 'COBALT TO THROW';
  text(ctx, turnLabel, 1108, 124, 22, '#ffffff', 'center', 900);
  // The call: what shot is being played, or the last thing that happened.
  (state.message || '').split('\n').forEach((line, i) => {
    text(ctx, line, 1108, 182 + i * 28, 23, INK, 'center', 900);
  });
  const messageLines = (state.message || '').split('\n').length;
  const subLines = (state.subMessage || '').split('\n');
  subLines.forEach((line, i) => {
    text(ctx, line, 1108, 218 + (messageLines - 1) * 28 + i * 24, 16, MUTED, 'center', 600);
  });
  // Spin choice: which way the handle turns, which way the stone curls.
  text(ctx, 'HANDLE TURN (CURL)', 976, 366, 16, GOLD, 'left', 900);
  for (const [button, spin, label] of [
    [UI.spinLeftButton, -1, '◀ CURL LEFT'],
    [UI.spinRightButton, 1, 'CURL RIGHT ▶'],
  ]) {
    const active = state.spin === spin;
    ctx.fillStyle = active ? GOLD : 'rgba(255,255,255,0.1)';
    roundRect(ctx, button.x, button.y, button.width, button.height, 10);
    ctx.fill();
    text(ctx, label, button.x + button.width / 2, button.y + button.height / 2,
      15, active ? '#16233a' : INK, 'center', 900);
  }
  text(ctx, 'keys Z / X', 1240, 366, 13, MUTED, 'right', 700);
  drawWeightMeter(ctx, state);
  // How to play, always on screen. Two short columns sized to the panel:
  // keys at x 976, meanings at x 1092, every line ending well before
  // the inner edge at x 1240 — nothing runs off the right side.
  const lines = [
    ['MOUSE', 'aim the broom'],
    ['HOLD+RELEASE', 'charge + deliver'],
    ['HOLD SLIDING', 'SWEEP: runs farther'],
    ['', 'side bends the line'],
    ['Z/X + ARROWS', 'curl · fine aim'],
    ['ENTER', 'next end'],
    ['R/M/H', 'restart·mute·help'],
  ];
  let y = 612;
  text(ctx, 'HOW TO PLAY', 976, 588, 16, GOLD, 'left', 900);
  for (const [key, what] of lines) {
    text(ctx, key, 976, y, 13.5, INK, 'left', 800);
    text(ctx, what, 1092, y, 13.5, MUTED, 'left', 600);
    y += 23;
  }
  if (state.sweeping) {
    ctx.fillStyle = '#d7263d';
    roundRect(ctx, 970, 300, 276, 40, 10);
    ctx.fill();
    text(ctx, 'SWEEPING — LINE BENDING', 1108, 321, 17, '#ffffff', 'center', 900);
  }
}

function drawBanner(ctx, state) {
  if (!state.banner) return;
  ctx.fillStyle = 'rgba(10,18,32,0.72)';
  // Narrow enough to leave the HOG LINE label (ends ~x 420) uncovered.
  roundRect(ctx, 428, 448, 424, 150, 18);
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 3;
  ctx.stroke();
  text(ctx, state.banner.title, CENTER_X, 496, 40, INK, 'center', 900);
  text(ctx, state.banner.sub, CENTER_X, 540, 20, GOLD, 'center', 800);
  if (state.phase === 'endBanner' || state.phase === 'matchEnd') {
    const b = UI.nextButton;
    ctx.fillStyle = GOLD;
    roundRect(ctx, b.x, b.y, b.width, b.height, 12);
    ctx.fill();
    text(ctx, state.phase === 'matchEnd' ? 'PLAY AGAIN (R)' : 'NEXT END (ENTER)',
      b.x + b.width / 2, b.y + b.height / 2, 21, '#16233a', 'center', 900);
  }
}

function drawHelp(ctx) {
  ctx.fillStyle = 'rgba(8,14,26,0.9)';
  roundRect(ctx, 300, 120, 680, 560, 20);
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, 'BUTTON & BROOM — THE GAME', CENTER_X, 168, 30, INK, 'center', 900);
  const lines = [
    'Two teams slide eight stones each per end toward the house.',
    'The team with the stone closest to the button scores one',
    'point for each of its stones nearer than the rival’s best.',
    '',
    'The hammer — last stone of the end — goes to the team that',
    'did not score. Four ends make the match; a tie plays one more.',
    '',
    'A stone curls as it slows: aim off to allow for the bend,',
    'or draw around a guard. Sweeping melts the ice so the stone',
    'runs farther and straighter; brush one side to bend it.',
    '',
    'Draws, guards, freezes and take-outs all win ends here.',
    'Press H to return to the ice.',
  ];
  lines.forEach((line, i) => {
    text(ctx, line, CENTER_X, 222 + i * 32, 19, MUTED, 'center', 600);
  });
}

export function drawScene(ctx, state) {
  drawArena(ctx);
  drawSheet(ctx);
  for (const stone of state.stones) drawTrail(ctx, stone);
  if (state.phase === 'aim' || state.phase === 'charge' || state.phase === 'aiAim') {
    drawAimGuide(ctx, state);
  }
  const scoring = new Set(state.scoringIds || []);
  for (const stone of state.stones) drawStone(ctx, stone, scoring.has(stone.id));
  // The stone in hand at the hack, ready to deliver.
  if (state.phase === 'aim' || state.phase === 'charge' || state.phase === 'aiAim') {
    drawStone(ctx, {
      team: state.turnTeam, x: HACK.x, y: HACK.y,
      angle: state.spin * 0.5,
    });
  }
  if (state.sweeping && state.activeStone) {
    drawBrushes(ctx, state.activeStone, state.time);
  }
  // Ice spray from stone contact.
  for (const p of state.particles) {
    ctx.fillStyle = `rgba(255,255,255,${Math.max(0, p.life)})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  drawScoreboard(ctx, state);
  drawControlPanel(ctx, state);
  drawBanner(ctx, state);
  if (state.help) drawHelp(ctx);
}
