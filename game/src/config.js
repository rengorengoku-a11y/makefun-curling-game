// config.js — every constant of Polished Ice in one place: sheet geometry,
// teams, match shape, and the 144-cell polished-ice grid that remembers sweeping.

export const VIEW = { width: 1152, height: 720 };

export const SHEET = {
  left: 46, right: 1106, top: 118, bottom: 648,
  centreY: 383,
  hackX: 118,            // delivery point
  hogLineX: 712,         // a delivered stone must cross this or be removed
  houseX: 936, houseY: 383,
  houseRadius: 148,      // outer ring; stone centre within this + radius counts
  ringRadii: [148, 98, 50, 16],
  stoneRadius: 17,
};

export const MATCH = {
  ends: 6,
  stonesPerTeamPerEnd: 6,
  freeGuardStones: 4,    // first 4 stones of an end: guards cannot be removed
};

// The state-transforming mechanic: the sheet is 18 x 8 = 144 ice cells.
// Sweeping polishes cells under the brush; polish persists for the whole
// match, across ends. A stone on polished ice feels less friction and far
// less curl, so every swept pass redraws the line for every later stone.
export const POLISH_GRID = { cols: 18, rows: 8 };
export const POLISH_CELL_COUNT = POLISH_GRID.cols * POLISH_GRID.rows; // 144
export const POLISH_FRICTION_CUT = 0.22;  // up to 22% less friction when polished
export const POLISH_CURL_CUT = 0.55;      // up to 55% less curl when polished

export const PHYSICS = {
  friction: 86,          // px/s^2 of ice drag on rough ice
  curlStrength: 4500,    // lateral accel = spin * this / (speed + 70); a draw-weight
                         // stone bends ~72px on rough ice, ~38px fully polished
  restitution: 0.92,     // stone-on-stone bounciness
  stopSpeed: 4,          // below this a stone is at rest
  minThrowSpeed: 235,    // weight 0
  maxThrowSpeed: 545,    // weight 1 (a firm take-out)
  sweepPolishRate: 1.5,  // polish added per second under the brush
  brushRadius: 46,
};

export const TEAMS = [
  { id: 0, name: 'GOLD', colour: '#ffb020', dark: '#8a5a00', light: '#ffe1a1', isPlayer: true },
  { id: 1, name: 'TEAL', colour: '#12b5a5', dark: '#065f57', light: '#a7f0e8', isPlayer: false },
];

export function weightToSpeed(weight) {
  return PHYSICS.minThrowSpeed + weight * (PHYSICS.maxThrowSpeed - PHYSICS.minThrowSpeed);
}

export function speedToWeight(speed) {
  return (speed - PHYSICS.minThrowSpeed) / (PHYSICS.maxThrowSpeed - PHYSICS.minThrowSpeed);
}

// Weight that (on rough ice, no sweeping) slides from the hack to a target x.
export function drawWeightToX(targetX) {
  const distance = Math.max(0, targetX - SHEET.hackX);
  const speed = Math.sqrt(2 * PHYSICS.friction * distance);
  return Math.min(1, Math.max(0, speedToWeight(speed)));
}
