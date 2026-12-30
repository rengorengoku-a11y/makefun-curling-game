// render.js — draws the whole rink from above: polished-ice cells, house
// rings, stones, brush trail, aim guide, HUD scoreboard and overlays.
// One job: state in, pixels out. It never changes game state.

import { VIEW, SHEET, TEAMS, POLISH_GRID, POLISH_CELL_COUNT, MATCH } from './config.js';
import { countPolishedCells, isInHouse, distanceToButton } from './physics.js';

const INK = '#10233b';
const NAVY = '#0d2b4d';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, colour, align = 'left', weight = 'bold') {
  ctx.font = `${weight} ${size}px Verdana, Geneva, sans-serif`;
  ctx.fillStyle = colour;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

// Deterministic ice pebble so the sheet texture never flickers.
const PEBBLES = [];
{
  let seed = 987654321;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < 900; i++) {
    PEBBLES.push({
      x: SHEET.left + rnd() * (SHEET.right - SHEET.left),
      y: SHEET.top + rnd() * (SHEET.bottom - SHEET.top),
      r: 0.8 + rnd() * 1.7, a: 0.05 + rnd() * 0.1,
    });
  }
}

export function drawBackdrop(ctx) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, '#0a1f3a');
  grad.addColorStop(1, '#123a63');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Crowd dots in the dark stands above and below the sheet.
  let seed = 424242;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const crowdColours = ['#e8b04b', '#7fb3d5', '#e67e7e', '#a9dfbf', '#d2b4de', '#f5f5f5'];
  for (let i = 0; i < 260; i++) {
    const topBand = i % 2 === 0;
    ctx.fillStyle = crowdColours[i % crowdColours.length];
    ctx.globalAlpha = 0.35 + rnd() * 0.4;
    ctx.beginPath();
    ctx.arc(14 + rnd() * (VIEW.width - 28), topBand ? 84 + rnd() * 22 : 664 + rnd() * 40, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function drawSheet(ctx, state) {
  // Boards around the ice.
  ctx.fillStyle = '#5b3a1e';
  roundRect(ctx, SHEET.left - 14, SHEET.top - 14, SHEET.right - SHEET.left + 28, SHEET.bottom - SHEET.top + 28, 18);
  ctx.fill();
  ctx.fillStyle = '#7a4f28';
  roundRect(ctx, SHEET.left - 8, SHEET.top - 8, SHEET.right - SHEET.left + 16, SHEET.bottom - SHEET.top + 16, 14);
  ctx.fill();

  // Ice.
  const ice = ctx.createLinearGradient(SHEET.left, 0, SHEET.right, 0);
  ice.addColorStop(0, '#dceefb');
  ice.addColorStop(0.55, '#eef7ff');
  ice.addColorStop(1, '#d7ecfd');
  ctx.fillStyle = ice;
  ctx.fillRect(SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top);

  drawPolishCells(ctx, state);

  for (const p of PEBBLES) {
    ctx.fillStyle = `rgba(90,140,190,${p.a})`;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }

  // Centre line and tee line.
  ctx.strokeStyle = 'rgba(30,90,160,0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(SHEET.left, SHEET.centreY); ctx.lineTo(SHEET.right, SHEET.centreY); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(SHEET.houseX, SHEET.top); ctx.lineTo(SHEET.houseX, SHEET.bottom); ctx.stroke();

  drawHouse(ctx);

  // Hog line (must cross) and hack.
  ctx.fillStyle = '#d63a2f';
  ctx.fillRect(SHEET.hogLineX - 4, SHEET.top, 8, SHEET.bottom - SHEET.top);
  text(ctx, 'HOG', SHEET.hogLineX, SHEET.top + 18, 15, '#a51f16', 'center');
  ctx.fillStyle = '#33475e';
  roundRect(ctx, SHEET.hackX - 26, SHEET.centreY - 10, 34, 20, 5); ctx.fill();
  text(ctx, 'HACK', SHEET.hackX - 8, SHEET.centreY + 34, 13, '#46617f', 'center');

  // Side labels.
  text(ctx, 'GUARD ZONE', (SHEET.hogLineX + SHEET.houseX - SHEET.houseRadius) / 2, SHEET.bottom - 18, 13, 'rgba(40,80,130,0.55)', 'center');
}

// The 144 ice cells: polished cells glow glassy cyan so lanes are readable
// at a glance — and in a thumbnail.
export function drawPolishCells(ctx, state) {
  const cellW = (SHEET.right - SHEET.left) / POLISH_GRID.cols;
  const cellH = (SHEET.bottom - SHEET.top) / POLISH_GRID.rows;
  for (let row = 0; row < POLISH_GRID.rows; row++) {
    for (let col = 0; col < POLISH_GRID.cols; col++) {
      const polish = state.polish[row * POLISH_GRID.cols + col];
      if (polish <= 0.03) continue;
      const x = SHEET.left + col * cellW, y = SHEET.top + row * cellH;
      ctx.fillStyle = `rgba(38,190,235,${0.13 + polish * 0.4})`;
      ctx.fillRect(x + 1.5, y + 1.5, cellW - 3, cellH - 3);
      if (polish >= 0.5) {
        ctx.strokeStyle = 'rgba(255,255,255,0.75)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 2.5, y + 2.5, cellW - 5, cellH - 5);
        // Glass shine slash.
        ctx.strokeStyle = 'rgba(255,255,255,0.5)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(x + 8, y + cellH - 10);
        ctx.lineTo(x + cellW * 0.55, y + 8);
        ctx.stroke();
      }
    }
  }
}

export function drawHouse(ctx) {
  const rings = ['#1d5fb8', '#ffffff', '#d63a2f', '#ffffff'];
  SHEET.ringRadii.forEach((radius, i) => {
    ctx.fillStyle = rings[i];
    ctx.beginPath(); ctx.arc(SHEET.houseX, SHEET.centreY, radius, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(16,35,59,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
  });
  ctx.fillStyle = '#d63a2f';
  ctx.beginPath(); ctx.arc(SHEET.houseX, SHEET.centreY, 5, 0, Math.PI * 2); ctx.fill();
  text(ctx, 'BUTTON', SHEET.houseX, SHEET.centreY + SHEET.houseRadius + 22, 13, '#46617f', 'center');
}

export function drawStone(ctx, stone, highlight) {
  const team = TEAMS[stone.team];
  const r = SHEET.stoneRadius;
  ctx.fillStyle = 'rgba(20,50,90,0.28)';
  ctx.beginPath(); ctx.ellipse(stone.x + 3, stone.y + 5, r, r * 0.82, 0, 0, Math.PI * 2); ctx.fill();
  // Granite body.
  const body = ctx.createRadialGradient(stone.x - 6, stone.y - 7, 3, stone.x, stone.y, r);
  body.addColorStop(0, '#9fb4c8');
  body.addColorStop(0.6, '#5d748c');
  body.addColorStop(1, '#33475e');
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.arc(stone.x, stone.y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#1c2f47'; ctx.lineWidth = 2; ctx.stroke();
  // Team handle band, rotating with the stone's spin.
  ctx.save();
  ctx.translate(stone.x, stone.y);
  ctx.rotate(stone.angle);
  ctx.fillStyle = team.colour;
  roundRect(ctx, -r + 3, -6, (r - 3) * 2, 12, 6); ctx.fill();
  ctx.strokeStyle = team.dark; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = team.dark;
  ctx.beginPath(); ctx.arc(0, 0, 4.2, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  if (highlight) {
    ctx.strokeStyle = '#ffd83d';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(stone.x, stone.y, r + 7, 0, Math.PI * 2); ctx.stroke();
  }
}

export function drawStones(ctx, state) {
  const counting = new Set((state.countingStones || []).map((s) => s.id));
  const sorted = [...state.stones].filter((s) => !s.removed)
    .sort((a, b) => a.y - b.y);
  for (const stone of sorted) drawStone(ctx, stone, counting.has(stone.id));
  // Number the counting stones in the scoring view.
  if (state.phase === 'score') {
    (state.countingStones || []).forEach((stone, i) => {
      ctx.fillStyle = '#10233b';
      ctx.beginPath(); ctx.arc(stone.x + 20, stone.y - 20, 13, 0, Math.PI * 2); ctx.fill();
      text(ctx, String(i + 1), stone.x + 20, stone.y - 19, 16, '#ffd83d', 'center');
    });
  }
}

// The brush trail: a fading swept wake plus the broom head itself.
export function drawBrushTrail(ctx, state) {
  const trail = state.brushTrail;
  if (trail.length > 1) {
    for (let i = 1; i < trail.length; i++) {
      const a = trail[i - 1], b = trail[i];
      ctx.strokeStyle = `rgba(255,255,255,${0.12 + (i / trail.length) * 0.55})`;
      ctx.lineWidth = 30;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.strokeStyle = `rgba(38,190,235,${0.1 + (i / trail.length) * 0.4})`;
      ctx.lineWidth = 12;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
  }
  if (!state.brush.visible) return;
  const { x, y } = state.brush;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(state.brush.angle || 0);
  // Handle.
  ctx.strokeStyle = '#8a5a2b';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-64, -52); ctx.stroke();
  // Brush head with bristles.
  ctx.fillStyle = '#d63a2f';
  roundRect(ctx, -30, -11, 60, 22, 6); ctx.fill();
  ctx.strokeStyle = '#7c1d15'; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = '#f7e8b0';
  ctx.lineWidth = 3;
  for (let i = -24; i <= 24; i += 8) {
    ctx.beginPath(); ctx.moveTo(i, 10); ctx.lineTo(i + (state.sweeping ? 5 : 0), 24); ctx.stroke();
  }
  ctx.restore();
  if (state.sweeping) {
    text(ctx, 'SWEEP!', x, y - 44, 24, '#0b6e8c', 'center');
  }
}

// Dotted predicted curl path while aiming — simulated on the real polish grid,
// so a polished lane visibly straightens the dotted line.
export function drawAimGuide(ctx, state) {
  if (!state.aimPath || state.aimPath.length < 2) return;
  ctx.fillStyle = 'rgba(16,35,59,0.75)';
  state.aimPath.forEach((point, i) => {
    if (i % 2 === 1) return;
    ctx.beginPath(); ctx.arc(point.x, point.y, 4.5, 0, Math.PI * 2); ctx.fill();
  });
  const rest = state.aimPath[state.aimPath.length - 1];
  ctx.strokeStyle = '#d63a2f';
  ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.arc(rest.x, rest.y, SHEET.stoneRadius + 3, 0, Math.PI * 2); ctx.stroke();
  text(ctx, 'RESTS HERE', rest.x, rest.y - 34, 14, '#a51f16', 'center');
}

export function drawHud(ctx, state) {
  // Top scoreboard bar.
  ctx.fillStyle = NAVY;
  ctx.fillRect(0, 0, VIEW.width, 78);
  ctx.fillStyle = '#ffd83d';
  ctx.fillRect(0, 78, VIEW.width, 4);
  text(ctx, 'POLISHED ICE', 22, 28, 30, '#ffffff');
  text(ctx, 'sweeping redraws the curl', 23, 58, 15, '#9fd8f0', 'left', 'normal');

  // Team score boxes with hammer marker and stones remaining.
  TEAMS.forEach((team, i) => {
    const x = 372 + i * 252;
    ctx.fillStyle = team.colour;
    roundRect(ctx, x, 10, 238, 58, 10); ctx.fill();
    text(ctx, team.name + (team.isPlayer ? ' (YOU)' : ' (AI)'), x + 16, 30, 19, INK);
    text(ctx, String(state.scores[i]), x + 214, 40, 40, INK, 'center');
    const left = state.stonesLeft[i];
    for (let s = 0; s < state.stonesPerEnd; s++) {
      ctx.fillStyle = s < left ? INK : 'rgba(16,35,59,0.25)';
      ctx.beginPath(); ctx.arc(x + 20 + s * 18, 55, 6.5, 0, Math.PI * 2); ctx.fill();
    }
    if (state.hammerTeam === i) {
      // Centred in the clear space between the stone dots and the score.
      text(ctx, 'HAMMER', x + 162, 55, 14, '#a51f16', 'center');
    }
  });

  // End + polished-cell count: the transform, always on screen.
  const polished = countPolishedCells(state.polish);
  text(ctx, `END ${state.end} / ${MATCH.ends}`, 916, 27, 24, '#ffffff', 'left');
  ctx.fillStyle = '#0e4d66';
  roundRect(ctx, 912, 42, 222, 30, 8); ctx.fill();
  text(ctx, `✦ ${polished} / ${POLISH_CELL_COUNT} ICE CELLS POLISHED`, 1023, 58, 14.5, '#aef1ff', 'center');
}

export function drawWeightMeter(ctx, state) {
  if (state.phase !== 'aim' && state.phase !== 'charge') return;
  const x = 300, y = 676, w = 552, h = 24;
  ctx.fillStyle = 'rgba(13,43,77,0.92)';
  roundRect(ctx, x - 14, y - 34, w + 28, 66, 12); ctx.fill();
  text(ctx, 'WEIGHT — hold SPACE, release to throw · H help', x, y - 18, 15, '#ffffff');
  text(ctx, state.spin > 0 ? 'CURL ↷ in-turn (Q/E)' : 'CURL ↶ out-turn (Q/E)', x + w, y - 18, 15, '#ffd83d', 'right');
  const zones = [
    [0, 0.42, '#7fb3d5', 'GUARD'], [0.42, 0.66, '#58c472', 'DRAW'], [0.66, 1, '#e05252', 'TAKE-OUT'],
  ];
  for (const [from, to, colour, label] of zones) {
    ctx.fillStyle = colour;
    ctx.fillRect(x + from * w, y, (to - from) * w, h);
    text(ctx, label, x + (from + to) / 2 * w, y + h / 2 + 1, 14, INK, 'center');
  }
  const needleX = x + state.weight * w;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(needleX, y - 8); ctx.lineTo(needleX - 8, y - 20); ctx.lineTo(needleX + 8, y - 20);
  ctx.closePath(); ctx.fill();
  ctx.fillRect(needleX - 2.5, y - 4, 5, h + 8);
}

export function drawMessageBar(ctx, state) {
  if (state.phase === 'aim' || state.phase === 'charge') return;
  ctx.fillStyle = 'rgba(13,43,77,0.92)';
  roundRect(ctx, 216, 668, 720, 42, 12); ctx.fill();
  text(ctx, state.message, VIEW.width / 2, 690, 20, '#ffffff', 'center');
}

export function drawCallout(ctx, state) {
  if (!state.callout) return;
  ctx.fillStyle = 'rgba(255,216,61,0.95)';
  const w = Math.max(430, state.callout.length * 13.5);
  roundRect(ctx, (VIEW.width - w) / 2, 92, w, 44, 12); ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.stroke();
  text(ctx, state.callout, VIEW.width / 2, 115, 21, INK, 'center');
}

export function drawScorePanel(ctx, state) {
  if (state.phase !== 'score' && state.phase !== 'matchOver') return;
  const x = 66, y = 142, w = 372, h = 372;
  ctx.fillStyle = 'rgba(13,43,77,0.96)';
  roundRect(ctx, x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = '#ffd83d'; ctx.lineWidth = 3; ctx.stroke();
  text(ctx, state.phase === 'matchOver' ? 'FINAL SCORE' : `END ${state.end} SCORED`, x + w / 2, y + 36, 26, '#ffffff', 'center');
  // Per-end table.
  text(ctx, 'END', x + 44, y + 76, 16, '#9fd8f0', 'center');
  text(ctx, 'GOLD', x + 150, y + 76, 16, TEAMS[0].colour, 'center');
  text(ctx, 'TEAL', x + 240, y + 76, 16, TEAMS[1].colour, 'center');
  text(ctx, 'HAMMER', x + 326, y + 76, 14, '#9fd8f0', 'center');
  state.endHistory.forEach((row, i) => {
    const ry = y + 106 + i * 30;
    text(ctx, String(i + 1), x + 44, ry, 17, '#ffffff', 'center');
    text(ctx, String(row.scores[0]), x + 150, ry, 17, '#ffffff', 'center');
    text(ctx, String(row.scores[1]), x + 240, ry, 17, '#ffffff', 'center');
    text(ctx, TEAMS[row.hammer].name, x + 326, ry, 14, '#ffd83d', 'center');
  });
  const totalY = y + 106 + MATCH.ends * 30 + 8;
  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.beginPath(); ctx.moveTo(x + 24, totalY - 16); ctx.lineTo(x + w - 24, totalY - 16); ctx.stroke();
  text(ctx, 'TOTAL', x + 44, totalY + 6, 16, '#9fd8f0', 'center');
  text(ctx, String(state.scores[0]), x + 150, totalY + 6, 24, TEAMS[0].colour, 'center');
  text(ctx, String(state.scores[1]), x + 240, totalY + 6, 24, TEAMS[1].colour, 'center');
  text(ctx, state.message, x + w / 2, y + h - 24, 16, '#ffd83d', 'center');
}

export function drawHelpOverlay(ctx, state) {
  if (!state.showHelp) return;
  ctx.fillStyle = 'rgba(6,20,38,0.88)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const x = 236, y = 92, w = 680, h = 536;
  ctx.fillStyle = '#f4faff';
  roundRect(ctx, x, y, w, h, 18); ctx.fill();
  text(ctx, 'HOW TO PLAY — POLISHED ICE', x + w / 2, y + 42, 27, INK, 'center');
  const lines = [
    ['AIM', 'Mouse or ↑ ↓ — dotted line shows the real curl'],
    ['CURL', 'Q / E flips in-turn / out-turn spin'],
    ['WEIGHT', 'Hold SPACE or mouse, release to throw'],
    ['SWEEP', 'Hold SPACE / mouse while sliding; brush follows mouse'],
    ['', 'Sweeping polishes ice cells (144 on the sheet).'],
    ['', 'Polished ice: −55% curl, runs farther — and it'],
    ['', 'STAYS polished all match, for both teams. Sweep a'],
    ['', 'lane early, then draw straight down it later!'],
    ['SCORING', 'Closest stone to the button scores: 1 per stone'],
    ['', 'in the house beating the opponent\u2019s best.'],
    ['HAMMER', 'Last stone of the end; goes to the team that'],
    ['', 'did not score. Blank end keeps the hammer.'],
    ['RULES', 'Stone must cross the red hog line. First 4 stones:'],
    ['', 'guards cannot be removed (free guard zone).'],
    ['KEYS', 'P pause · H help · R restart · M mute'],
  ];
  lines.forEach(([label, line], i) => {
    const ly = y + 92 + i * 29;
    if (label) text(ctx, label, x + 42, ly, 16, '#0b6e8c');
    text(ctx, line, x + 158, ly, 17, INK, 'left', 'normal');
  });
  text(ctx, 'Press H or click to close', x + w / 2, y + h - 28, 16, '#46617f', 'center', 'normal');
}

export function drawPaused(ctx, state) {
  if (!state.paused) return;
  ctx.fillStyle = 'rgba(6,20,38,0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  text(ctx, 'PAUSED — press P to resume', VIEW.width / 2, VIEW.height / 2, 36, '#ffffff', 'center');
}

export function drawTitleHint(ctx, state) {
  if (state.phase !== 'aim') return;
  text(ctx, 'Aim with mouse · Q/E curl · hold SPACE for weight, release to throw · H help',
    VIEW.width / 2, 658, 15, 'rgba(255,255,255,0.85)', 'center', 'normal');
}

// House situation helper for the "counting" readout.
export function countingSummary(state) {
  const inHouse = state.stones.filter(isInHouse)
    .sort((a, b) => distanceToButton(a) - distanceToButton(b));
  if (inHouse.length === 0) return 'House empty — draw to the button!';
  const team = inHouse[0].team;
  let n = 0;
  for (const s of inHouse) { if (s.team !== team) break; n++; }
  return `${TEAMS[team].name} counting ${n}`;
}

export function drawFrame(ctx, state) {
  drawBackdrop(ctx);
  drawSheet(ctx, state);
  drawAimGuide(ctx, state);
  drawBrushTrail(ctx, state);
  drawStones(ctx, state);
  drawHud(ctx, state);
  drawCallout(ctx, state);
  drawWeightMeter(ctx, state);
  drawMessageBar(ctx, state);
  drawScorePanel(ctx, state);
  drawHelpOverlay(ctx, state);
  drawPaused(ctx, state);
}
