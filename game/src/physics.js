// physics.js — stone motion on ice: friction, spin curl, the polished-ice
// effect, stone-on-stone collisions, hog-line and out-of-play rules, scoring.
// Pure logic with no DOM, so Node tests can import it directly.

import { SHEET, PHYSICS, POLISH_GRID, POLISH_FRICTION_CUT, POLISH_CURL_CUT } from './config.js';

let nextStoneId = 1;

export function makeStone(team, x, y) {
  return {
    id: nextStoneId++, team, x, y, vx: 0, vy: 0,
    spin: 0, moving: false, delivered: false, touchedStone: false,
    crossedHog: false, removed: false, angle: Math.random() * Math.PI * 2,
  };
}

export function stoneSpeed(stone) {
  return Math.hypot(stone.vx, stone.vy);
}

export function distanceToButton(stone) {
  return Math.hypot(stone.x - SHEET.houseX, stone.y - SHEET.centreY);
}

export function isInHouse(stone) {
  return !stone.removed && distanceToButton(stone) <= SHEET.houseRadius + SHEET.stoneRadius * 0.4;
}

export function isGuard(stone) {
  // Between hog line and house, not in the house: a stone shielding the rings.
  return !stone.removed && stone.x > SHEET.hogLineX && !isInHouse(stone)
    && Math.abs(stone.y - SHEET.centreY) < SHEET.houseRadius;
}

// ---- the polished-ice grid -------------------------------------------------

export function makePolishGrid() {
  return new Float32Array(POLISH_GRID.cols * POLISH_GRID.rows);
}

export function polishCellAt(grid, x, y) {
  const col = Math.floor((x - SHEET.left) / (SHEET.right - SHEET.left) * POLISH_GRID.cols);
  const row = Math.floor((y - SHEET.top) / (SHEET.bottom - SHEET.top) * POLISH_GRID.rows);
  if (col < 0 || row < 0 || col >= POLISH_GRID.cols || row >= POLISH_GRID.rows) return -1;
  return row * POLISH_GRID.cols + col;
}

export function polishAtPoint(grid, x, y) {
  const cell = polishCellAt(grid, x, y);
  return cell < 0 ? 0 : grid[cell];
}

// Sweeping: polish every cell under the brush. Returns cells newly polished.
export function sweepPolish(grid, brushX, brushY, seconds) {
  let newlyPolished = 0;
  const cellW = (SHEET.right - SHEET.left) / POLISH_GRID.cols;
  const cellH = (SHEET.bottom - SHEET.top) / POLISH_GRID.rows;
  for (let row = 0; row < POLISH_GRID.rows; row++) {
    for (let col = 0; col < POLISH_GRID.cols; col++) {
      const cx = SHEET.left + (col + 0.5) * cellW;
      const cy = SHEET.top + (row + 0.5) * cellH;
      if (Math.hypot(cx - brushX, cy - brushY) > PHYSICS.brushRadius) continue;
      const i = row * POLISH_GRID.cols + col;
      const before = grid[i];
      grid[i] = Math.min(1, grid[i] + PHYSICS.sweepPolishRate * seconds);
      if (before < 0.5 && grid[i] >= 0.5) newlyPolished++;
    }
  }
  return newlyPolished;
}

export function countPolishedCells(grid) {
  let n = 0;
  for (const v of grid) if (v >= 0.5) n++;
  return n;
}

// ---- stone motion ----------------------------------------------------------

export function stepStone(stone, grid, dt) {
  if (!stone.moving || stone.removed) return;
  const speed = stoneSpeed(stone);
  if (speed <= PHYSICS.stopSpeed) {
    stone.vx = 0; stone.vy = 0; stone.moving = false;
    return;
  }
  const polish = polishAtPoint(grid, stone.x, stone.y);
  const ux = stone.vx / speed, uy = stone.vy / speed;

  // Curl: lateral acceleration from spin, growing as the stone slows.
  // Polished ice grips the running band less, so the curl mostly vanishes.
  const curlAccel = stone.spin * PHYSICS.curlStrength / (speed + 70)
    * (1 - POLISH_CURL_CUT * polish);
  stone.vx += -uy * curlAccel * dt;
  stone.vy += ux * curlAccel * dt;

  // Friction opposes motion; polished ice is slicker, so the stone runs on.
  const drag = PHYSICS.friction * (1 - POLISH_FRICTION_CUT * polish) * dt;
  const newSpeed = Math.max(0, stoneSpeed(stone) - drag);
  const scale = stoneSpeed(stone) > 0 ? newSpeed / stoneSpeed(stone) : 0;
  stone.vx *= scale; stone.vy *= scale;

  stone.x += stone.vx * dt;
  stone.y += stone.vy * dt;
  stone.angle += stone.spin * dt * 1.6;
  if (stone.x > SHEET.hogLineX) stone.crossedHog = true;
  if (newSpeed <= PHYSICS.stopSpeed) {
    stone.vx = 0; stone.vy = 0; stone.moving = false;
  }
}

// Elastic-ish collision between equal stones; returns impact speed or 0.
export function collideStones(a, b) {
  if (a.removed || b.removed) return 0;
  const dx = b.x - a.x, dy = b.y - a.y;
  const minDist = SHEET.stoneRadius * 2;
  const dist = Math.hypot(dx, dy);
  if (dist === 0 || dist >= minDist) return 0;
  const nx = dx / dist, ny = dy / dist;
  const overlap = (minDist - dist) / 2;
  a.x -= nx * overlap; a.y -= ny * overlap;
  b.x += nx * overlap; b.y += ny * overlap;
  const relNormal = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  if (relNormal <= 0) return 0;
  const impulse = relNormal * (1 + PHYSICS.restitution) / 2;
  a.vx -= impulse * nx; a.vy -= impulse * ny;
  b.vx += impulse * nx; b.vy += impulse * ny;
  // A struck stone picks up a whisper of the shooter's spin.
  b.spin = a.spin * 0.35;
  a.touchedStone = true; b.touchedStone = true;
  for (const s of [a, b]) {
    s.moving = stoneSpeed(s) > PHYSICS.stopSpeed;
    if (!s.moving) { s.vx = 0; s.vy = 0; }
  }
  return relNormal;
}

export function stepAllStones(stones, grid, dt) {
  let hardestHit = 0;
  for (const stone of stones) stepStone(stone, grid, dt);
  for (let i = 0; i < stones.length; i++) {
    for (let j = i + 1; j < stones.length; j++) {
      hardestHit = Math.max(hardestHit, collideStones(stones[i], stones[j]));
    }
  }
  return hardestHit;
}

export function anyStoneMoving(stones) {
  return stones.some((s) => s.moving && !s.removed);
}

// After everything rests: remove stones out of play and hog-line failures.
export function applyRestRules(stones, deliveredStone) {
  const removedNow = [];
  for (const s of stones) {
    if (s.removed) continue;
    const outSide = s.y < SHEET.top + 6 || s.y > SHEET.bottom - 6;
    const outBack = s.x > SHEET.right - 4;
    const shortOfHog = s === deliveredStone && !s.crossedHog && !s.touchedStone
      && s.x <= SHEET.hogLineX;
    if (outSide || outBack || shortOfHog) {
      s.removed = true; s.moving = false; s.vx = 0; s.vy = 0;
      removedNow.push(s);
    }
  }
  return removedNow;
}

// ---- scoring ---------------------------------------------------------------
// Only the team with the stone closest to the button scores: one point for
// each of its stones in the house closer than the opponent's best.
export function scoreEnd(stones) {
  const inHouse = stones.filter(isInHouse)
    .sort((a, b) => distanceToButton(a) - distanceToButton(b));
  if (inHouse.length === 0) return { team: -1, points: 0, counting: [] };
  const scoringTeam = inHouse[0].team;
  const counting = [];
  for (const s of inHouse) {
    if (s.team !== scoringTeam) break;
    counting.push(s);
  }
  return { team: scoringTeam, points: counting.length, counting };
}

// Simulate a throw on a copy of the ice (for the aim guide and the AI).
export function simulateThrow(grid, aimAngle, speed, spin, seconds = 9) {
  const ghost = makeStone(-1, SHEET.hackX, SHEET.centreY);
  ghost.vx = Math.cos(aimAngle) * speed;
  ghost.vy = Math.sin(aimAngle) * speed;
  ghost.spin = spin; ghost.moving = true;
  const path = [{ x: ghost.x, y: ghost.y }];
  const dt = 1 / 60;
  for (let t = 0; t < seconds && ghost.moving; t += dt) {
    stepStone(ghost, grid, dt);
    if (path.length === 0 || Math.hypot(ghost.x - path[path.length - 1].x, ghost.y - path[path.length - 1].y) > 26) {
      path.push({ x: ghost.x, y: ghost.y });
    }
    if (ghost.x > SHEET.right) break;
  }
  path.push({ x: ghost.x, y: ghost.y });
  return { path, restX: ghost.x, restY: ghost.y };
}
