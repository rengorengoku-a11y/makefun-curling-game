// demo.js — deterministic seeded scenes for screenshots (?demo=cover|aim|
// sweep|score). Each scene is real game state rendered by the real renderer:
// stones placed mid-end, polish lanes swept in earlier shots, brush trail
// behind a sliding stone, HUD showing end, hammer and score.

import { SHEET, POLISH_GRID } from './config.js';
import { makeStone, makePolishGrid, scoreEnd } from './physics.js';

function polishLane(grid, fromX, toX, centreY, halfWidthCells = 1) {
  const cellW = (SHEET.right - SHEET.left) / POLISH_GRID.cols;
  const cellH = (SHEET.bottom - SHEET.top) / POLISH_GRID.rows;
  for (let row = 0; row < POLISH_GRID.rows; row++) {
    for (let col = 0; col < POLISH_GRID.cols; col++) {
      const cx = SHEET.left + (col + 0.5) * cellW;
      const cy = SHEET.top + (row + 0.5) * cellH;
      if (cx < fromX || cx > toX) continue;
      const wobble = Math.sin(col * 0.55) * 26;
      const dist = Math.abs(cy - (centreY + wobble));
      if (dist < cellH * (halfWidthCells + 0.4)) {
        grid[row * POLISH_GRID.cols + col] = Math.max(grid[row * POLISH_GRID.cols + col], dist < cellH * 0.6 ? 1 : 0.72);
      }
    }
  }
}

function placeStones(state, placements) {
  state.stones = placements.map(([team, x, y, angle]) => {
    const stone = makeStone(team, x, y);
    stone.angle = angle || 0;
    stone.delivered = true;
    stone.crossedHog = true;
    return stone;
  });
}

function brushTrailTo(state, endX, endY) {
  state.brushTrail = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    state.brushTrail.push({
      x: endX - 300 + t * 300,
      y: endY + Math.sin(t * Math.PI * 3) * 34 * (1 - t * 0.5) - (1 - t) * 26,
    });
  }
  state.brush = { visible: true, x: endX + 34, y: endY - 6, angle: 0.12 };
  state.sweeping = true;
}

function baseDemoState(state) {
  state.end = 4;
  state.scores = [5, 4];
  state.hammerTeam = 0;
  state.stonesPerEnd = 6;
  state.stonesLeft = [2, 2];
  state.polish = makePolishGrid();
  // Lanes polished by sweeping in ends 1–3, still on the ice in end 4.
  polishLane(state.polish, 130, 1020, SHEET.centreY - 58, 1);
  polishLane(state.polish, 130, 880, SHEET.centreY + 96, 1);
  polishLane(state.polish, 420, 1080, SHEET.centreY + 8, 1);
  state.endHistory = [
    { scores: [2, 0], hammer: 1 },
    { scores: [0, 2], hammer: 0 },
    { scores: [3, 2], hammer: 0 },
  ];
  state.showHelp = false;
  state.paused = false;
  state.countingStones = [];
  state.aimPath = null;
  state.callout = '';
}

export function applyDemoScene(state, name) {
  baseDemoState(state);
  if (name === 'cover') {
    // Mid-end: house contested by both teams, a GOLD stone sliding in with
    // the brush on it, polished lanes glowing from earlier ends.
    state.phase = 'slide';
    placeStones(state, [
      [0, SHEET.houseX - 18, SHEET.centreY - 44, 0.4],
      [1, SHEET.houseX + 52, SHEET.centreY + 30, 1.2],
      [0, SHEET.houseX - 86, SHEET.centreY + 62, 2.1],
      [1, SHEET.houseX - 128, SHEET.centreY - 96, 0.9],
      [0, SHEET.houseX - 196, SHEET.centreY - 30, 1.7], // guard
      [1, SHEET.houseX + 108, SHEET.centreY - 74, 2.8],
      [0, SHEET.houseX + 24, SHEET.centreY + 104, 0.2],
      [1, SHEET.houseX - 240, SHEET.centreY + 88, 1.4],
    ]);
    const sliding = makeStone(0, 618, SHEET.centreY - 52);
    sliding.moving = true; sliding.spin = 1; sliding.angle = 0.7;
    state.stones.push(sliding);
    brushTrailTo(state, 618, SHEET.centreY - 52);
    state.message = 'GOLD sliding — sweep the polished lane home!';
    state.callout = 'POLISHED LANES STAY ALL MATCH — 82 CELLS GLOWING';
  } else if (name === 'aim') {
    state.phase = 'aim';
    state.stonesLeft = [3, 2];
    placeStones(state, [
      [1, SHEET.houseX - 6, SHEET.centreY - 20, 1.1],
      [0, SHEET.houseX - 74, SHEET.centreY + 70, 0.3],
      [1, SHEET.houseX - 205, SHEET.centreY + 6, 2.2],
      [0, SHEET.houseX + 66, SHEET.centreY + 58, 1.9],
      [1, SHEET.houseX + 92, SHEET.centreY - 66, 0.6],
    ]);
    state.brush = { visible: false, x: 0, y: 0, angle: 0 };
    state.brushTrail = [];
    state.sweeping = false;
    state.spin = 1;
    state.weight = 0.37;
    state.aimAngle = -0.028;
    state.message = '';
    state.callout = 'AIM THE CURL — DOTTED LINE IS THE REAL PHYSICS';
  } else if (name === 'sweep') {
    state.phase = 'slide';
    state.stonesLeft = [1, 1];
    placeStones(state, [
      [1, SHEET.houseX + 8, SHEET.centreY + 12, 0.8],
      [0, SHEET.houseX - 58, SHEET.centreY - 66, 2.4],
      [1, SHEET.houseX - 150, SHEET.centreY + 74, 1.5],
      [0, SHEET.houseX - 228, SHEET.centreY - 96, 0.1],
      [1, SHEET.houseX + 104, SHEET.centreY - 40, 2.9],
    ]);
    const sliding = makeStone(0, 560, SHEET.centreY + 44);
    sliding.moving = true; sliding.spin = -1; sliding.angle = 2.2;
    state.stones.push(sliding);
    brushTrailTo(state, 560, SHEET.centreY + 44);
    state.message = 'Sweeping polishes the lane: less curl, runs farther!';
    state.callout = 'SWEEP! THIS LANE NOW BENDS EVERY LATER STONE LESS';
  } else if (name === 'score') {
    state.phase = 'score';
    state.stonesLeft = [0, 0];
    placeStones(state, [
      [0, SHEET.houseX - 14, SHEET.centreY - 26, 0.5],
      [0, SHEET.houseX + 44, SHEET.centreY + 40, 1.8],
      [1, SHEET.houseX - 96, SHEET.centreY + 58, 0.9],
      [1, SHEET.houseX + 116, SHEET.centreY - 52, 2.6],
      [0, SHEET.houseX - 178, SHEET.centreY - 44, 1.3],
      [1, SHEET.houseX - 236, SHEET.centreY + 66, 0.2],
    ]);
    const result = scoreEnd(state.stones);
    state.countingStones = result.counting;
    state.endHistory = [
      { scores: [2, 0], hammer: 1 },
      { scores: [0, 2], hammer: 0 },
      { scores: [3, 2], hammer: 0 },
      { scores: [2, 0], hammer: 0 },
    ];
    state.scores = [7, 4];
    state.brush = { visible: false, x: 0, y: 0, angle: 0 };
    state.brushTrail = [];
    state.sweeping = false;
    state.message = 'GOLD scores 2 — hammer passes to TEAL';
    state.callout = 'GOLD COUNTS 2 — CLOSEST STONES WIN THE END';
  }
  return state;
}
