// ai.js — the TEAL skip's brain: reads the house, picks draw / guard /
// take-out, and aims with human error. It also reads the polished lanes:
// a shot crossing polished ice needs less weight and less curl allowance.

import { SHEET, drawWeightToX, weightToSpeed } from './config.js';
import { isInHouse, isGuard, distanceToButton, simulateThrow, polishAtPoint } from './physics.js';

export function makeSeededRandom(seed) {
  let state = seed >>> 0 || 1;
  return function nextRandom() {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

// Aim angle + weight that lands a draw near (targetX, targetY) on this ice,
// found by simulating candidate shots against the real polish grid.
export function solveDraw(grid, targetX, targetY, spin) {
  let best = null;
  for (let aimDeg = -7; aimDeg <= 7; aimDeg += 0.7) {
    for (let weight = 0.3; weight <= 0.85; weight += 0.035) {
      const sim = simulateThrow(grid, aimDeg * Math.PI / 180, weightToSpeed(weight), spin, 8);
      const err = Math.hypot(sim.restX - targetX, sim.restY - targetY);
      if (!best || err < best.err) best = { err, aimAngle: aimDeg * Math.PI / 180, weight };
    }
  }
  return best;
}

function solveTakeOut(grid, target, spin) {
  // Aim slightly wide of the target so the curl brings the stone onto it,
  // with take-out weight: the shooter should drive through, not stop dead.
  const dx = target.x - SHEET.hackX;
  // Curl allowance at take-out weight: ~20px of bend by the button on rough
  // ice, ~8px polished — aim that wide and let the curl bring it back.
  const polish = polishAtPoint(grid, (SHEET.hackX + target.x) / 2, target.y);
  const aimAngle = Math.atan2((target.y - spin * 22 * (1 - 0.6 * polish)) - SHEET.centreY, dx);
  const drawWeight = drawWeightToX(target.x);
  return { aimAngle, weight: Math.min(0.97, drawWeight + 0.3) };
}

// Decide TEAL's shot. Returns { kind, aimAngle, weight, spin, reason }.
export function chooseAiShot(state, random) {
  const aiTeam = 1;
  const stones = state.stones.filter((s) => !s.removed);
  const inHouse = stones.filter(isInHouse)
    .sort((a, b) => distanceToButton(a) - distanceToButton(b));
  const shot = state.stonesThrownThisEnd;
  const lastStone = shot === state.stonesPerEnd * 2 - 1;
  const spin = random() < 0.5 ? 1 : -1;
  const jitter = (amount) => (random() * 2 - 1) * amount;

  // Opponent counting: take it out (unless a guard blocks the line early).
  if (inHouse.length > 0 && inHouse[0].team !== aiTeam) {
    const target = inHouse[0];
    const guardBlocking = stones.some((s) => s.team !== aiTeam && isGuard(s)
      && Math.abs(s.y - target.y) < 42 && s.x < target.x);
    if (!guardBlocking || shot >= 4) {
      const solved = solveTakeOut(state.polish, target, spin);
      return {
        kind: 'takeout', spin, reason: 'TEAL calls the take-out!',
        aimAngle: solved.aimAngle + jitter(0.004),
        weight: Math.min(1, Math.max(0, solved.weight + jitter(0.02))),
      };
    }
  }

  // We are counting: protect it with a guard in front of the house.
  if (inHouse.length > 0 && inHouse[0].team === aiTeam && !lastStone) {
    const guardX = SHEET.houseX - SHEET.houseRadius - 46;
    const solved = solveDraw(state.polish, guardX, SHEET.centreY + jitter(26), spin);
    return {
      kind: 'guard', spin, reason: 'TEAL lays a guard.',
      aimAngle: solved.aimAngle + jitter(0.005),
      weight: Math.min(1, Math.max(0, solved.weight + jitter(0.025))),
    };
  }

  // Otherwise draw toward the button, favouring the open side of the house.
  const side = inHouse.length ? Math.sign(SHEET.centreY - inHouse[0].y) || 1 : (random() < 0.5 ? 1 : -1);
  const solved = solveDraw(state.polish,
    SHEET.houseX + jitter(30), SHEET.centreY + side * (18 + random() * 34), spin);
  return {
    kind: 'draw', spin, reason: lastStone ? 'TEAL draws for the end…' : 'TEAL draws to the house.',
    aimAngle: solved.aimAngle + jitter(0.005),
    weight: Math.min(1, Math.max(0, solved.weight + jitter(0.025))),
  };
}

// Should the AI sweep its sliding stone? Sweep when it looks short of the
// hog line or dying before the house — sweeping polishes its own lane.
export function aiShouldSweep(stone) {
  const speed = Math.hypot(stone.vx, stone.vy);
  if (stone.x < SHEET.hogLineX) return speed < 300;
  return stone.x < SHEET.houseX - 120 && speed < 150;
}
