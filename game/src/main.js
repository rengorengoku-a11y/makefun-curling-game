// main.js — match state machine for Polished Ice: aim, charge, slide and
// sweep, AI turns, end scoring, hammer passing, win/lose and restart.
// 6 ends, 6 stones per team per end, hammer throws last.

import { VIEW, SHEET, TEAMS, MATCH, weightToSpeed } from './config.js';
import {
  makeStone, makePolishGrid, stepAllStones, anyStoneMoving, applyRestRules,
  scoreEnd, simulateThrow, sweepPolish, isGuard, stoneSpeed,
} from './physics.js';
import { chooseAiShot, aiShouldSweep, makeSeededRandom } from './ai.js';
import { drawFrame, countingSummary } from './render.js';
import { createInput } from './input.js';
import { ensureAudio, playThrowSound, playStoneClick, playScoreChime, playButtonSound, setSweepingSound } from './audio.js';
import { applyDemoScene } from './demo.js';

const canvas = document.getElementById('rink');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const random = makeSeededRandom((Date.now() % 2147483647) || 12345);

export function newMatchState() {
  return {
    phase: 'aim', // aim | charge | slide | aiThink | score | matchOver
    end: 1,
    scores: [0, 0],
    endHistory: [],
    hammerTeam: 1, // TEAL starts with hammer; player throws first in end 1
    stonesPerEnd: MATCH.stonesPerTeamPerEnd,
    stonesLeft: [MATCH.stonesPerTeamPerEnd, MATCH.stonesPerTeamPerEnd],
    stonesThrownThisEnd: 0,
    currentTeam: 0,
    stones: [],
    polish: makePolishGrid(), // persists across ends — the whole point
    aimAngle: 0,
    aimOffsetY: 0,
    weight: 0.52,
    spin: 1,
    chargeDirection: 1,
    aimPath: null,
    brush: { visible: false, x: 0, y: 0, angle: 0 },
    brushTrail: [],
    sweeping: false,
    slidingStone: null,
    message: '',
    callout: '',
    countingStones: [],
    showHelp: false,
    paused: false,
    muted: false,
    timer: 0,
    preShotGuards: [],
  };
}

let state = newMatchState();
const demoName = new URLSearchParams(location.search).get('demo');
const isDemo = ['cover', 'aim', 'sweep', 'score'].includes(demoName);
if (isDemo) {
  applyDemoScene(state, demoName);
  if (demoName === 'aim') refreshAimPath();
}

function teamToThrow() {
  // Non-hammer throws first, then teams alternate; hammer throws last.
  const first = 1 - state.hammerTeam;
  return state.stonesThrownThisEnd % 2 === 0 ? first : state.hammerTeam;
}

function refreshAimPath() {
  const sim = simulateThrow(state.polish, state.aimAngle, weightToSpeed(state.weight), state.spin);
  state.aimPath = sim.path;
}

function beginTurn() {
  state.currentTeam = teamToThrow();
  state.countingStones = [];
  state.callout = '';
  if (state.currentTeam === 0) {
    state.phase = 'aim';
    state.weight = 0.52;
    state.message = '';
    refreshAimPath();
  } else {
    state.phase = 'aiThink';
    state.timer = 0.9;
    state.message = 'TEAL skip is reading the polished lanes…';
  }
}

function throwStone(team, aimAngle, weight, spin) {
  const stone = makeStone(team, SHEET.hackX, SHEET.centreY);
  const speed = weightToSpeed(weight);
  stone.vx = Math.cos(aimAngle) * speed;
  stone.vy = Math.sin(aimAngle) * speed;
  stone.spin = spin;
  stone.moving = true;
  stone.delivered = true;
  state.stones.push(stone);
  state.slidingStone = stone;
  state.stonesLeft[team]--;
  state.stonesThrownThisEnd++;
  state.preShotGuards = state.stones
    .filter((s) => s !== stone && isGuard(s))
    .map((s) => ({ stone: s, x: s.x, y: s.y }));
  state.phase = 'slide';
  state.aimPath = null;
  state.brushTrail = [];
  if (!state.muted) playThrowSound(weight);
}

function finishShot() {
  setSweepingSound(false);
  state.sweeping = false;
  state.brush.visible = false;
  const delivered = state.slidingStone;
  applyRestRules(state.stones, delivered);

  // Free guard zone: before the 5th stone, an opponent guard knocked out
  // is replaced and the delivered stone is removed instead.
  if (state.stonesThrownThisEnd <= MATCH.freeGuardStones && delivered && !delivered.removed) {
    for (const guard of state.preShotGuards) {
      if (guard.stone.team !== delivered.team
        && (guard.stone.removed || Math.hypot(guard.stone.x - guard.x, guard.stone.y - guard.y) > 60)
        && !isGuard(guard.stone)) {
        guard.stone.removed = false;
        guard.stone.x = guard.x; guard.stone.y = guard.y;
        guard.stone.vx = 0; guard.stone.vy = 0; guard.stone.moving = false;
        delivered.removed = true;
        state.message = 'Free guard zone! Guard replaced, shooter removed.';
        break;
      }
    }
  }
  state.slidingStone = null;

  const totalStones = state.stonesPerEnd * 2;
  if (state.stonesThrownThisEnd >= totalStones) {
    scoreCurrentEnd();
  } else {
    if (!state.message.includes('Free guard')) state.message = countingSummary(state);
    beginTurn();
    if (state.phase === 'aim') state.callout = countingSummary(state);
  }
}

function scoreCurrentEnd() {
  const result = scoreEnd(state.stones);
  state.countingStones = result.counting;
  const endScores = [0, 0];
  if (result.team >= 0) {
    endScores[result.team] = result.points;
    state.scores[result.team] += result.points;
  }
  state.endHistory.push({ scores: endScores, hammer: state.hammerTeam });
  // Hammer passes to the team that did not score; a blank end keeps it.
  const nextHammer = result.team >= 0 ? 1 - result.team : state.hammerTeam;
  if (!state.muted && result.points > 0) playScoreChime(result.points);

  if (state.end >= MATCH.ends) {
    state.phase = 'matchOver';
    state.message = state.scores[0] === state.scores[1]
      ? 'A tied match — honours even on polished ice!'
      : state.scores[0] > state.scores[1]
        ? 'GOLD wins the match! Press R to play again.'
        : 'TEAL wins the match. Press R for revenge.';
    state.callout = `FINAL: GOLD ${state.scores[0]} — ${state.scores[1]} TEAL`;
  } else {
    state.phase = 'score';
    state.timer = 4.2;
    state.message = result.team < 0
      ? `Blank end — ${TEAMS[state.hammerTeam].name} keeps the hammer`
      : `${TEAMS[result.team].name} scores ${result.points} — hammer to ${TEAMS[nextHammer].name}`;
    state.callout = state.message.toUpperCase();
  }
  state.nextHammer = nextHammer;
}

function startNextEnd() {
  state.end++;
  state.hammerTeam = state.nextHammer ?? state.hammerTeam;
  state.stones = [];
  state.stonesLeft = [state.stonesPerEnd, state.stonesPerEnd];
  state.stonesThrownThisEnd = 0;
  state.countingStones = [];
  state.brushTrail = [];
  // NOTE: state.polish is deliberately NOT reset. Lanes swept in earlier
  // ends stay polished, so the sheet itself is the match's memory.
  beginTurn();
}

function updateSlide(dt) {
  const stone = state.slidingStone;
  const hit = stepAllStones(state.stones, state.polish, dt);
  if (hit > 40 && !state.muted) playStoneClick(hit);

  // Sweeping: player holds press (brush at mouse), AI sweeps its own stone
  // when it looks short. Either way the brush polishes real ice cells.
  let sweeping = false;
  let brushX = input.mouseX, brushY = input.mouseY;
  if (stone && stone.moving && stoneSpeed(stone) > 12) {
    if (state.currentTeam === 0 && input.isPressing()) {
      sweeping = true;
      // Keep the brush near the stone's nose, where sweeping works.
      brushX = Math.max(stone.x - 10, Math.min(stone.x + 90, input.mouseX));
      brushY = Math.max(stone.y - 70, Math.min(stone.y + 70, input.mouseY));
    } else if (state.currentTeam === 1 && aiShouldSweep(stone)) {
      sweeping = true;
      brushX = stone.x + 52;
      brushY = stone.y + Math.sin(performance.now() / 90) * 26;
    }
  }
  state.sweeping = sweeping;
  if (sweeping) {
    sweepPolish(state.polish, brushX, brushY, dt);
    state.brush = { visible: true, x: brushX, y: brushY, angle: Math.sin(performance.now() / 70) * 0.18 };
    state.brushTrail.push({ x: brushX, y: brushY });
    if (state.brushTrail.length > 42) state.brushTrail.shift();
    if (!state.muted) setSweepingSound(true);
  } else {
    setSweepingSound(false);
    state.brush.visible = !!(stone && stone.moving);
    if (state.brush.visible) {
      state.brush.x = stone.x + 52;
      state.brush.y = stone.y;
    }
    if (state.brushTrail.length > 0 && Math.random() < 0.3) state.brushTrail.shift();
  }
  state.message = sweeping
    ? 'SWEEP! Polishing this lane for every later stone…'
    : `${TEAMS[state.currentTeam].name} stone sliding — hold SPACE to sweep!`;

  if (!anyStoneMoving(state.stones)) finishShot();
}

function update(dt) {
  if (state.paused || state.showHelp || isDemo) return;
  if (state.phase === 'aim') {
    // Mouse aims at a point on the sheet; arrows nudge the line.
    const mouseAngle = Math.atan2(input.mouseY - SHEET.centreY, Math.max(120, input.mouseX - SHEET.hackX));
    state.aimAngle = Math.max(-0.16, Math.min(0.16, mouseAngle)) + state.aimOffsetY;
    state.aimOffsetY = Math.max(-0.05, Math.min(0.05, state.aimOffsetY + input.aimAdjust() * dt * 0.03));
    refreshAimPath();
  } else if (state.phase === 'charge') {
    state.weight += state.chargeDirection * dt * 0.85;
    if (state.weight >= 1) { state.weight = 1; state.chargeDirection = -1; }
    if (state.weight <= 0) { state.weight = 0; state.chargeDirection = 1; }
    refreshAimPath();
  } else if (state.phase === 'slide') {
    // Sub-step so fast take-outs collide cleanly.
    const steps = 3;
    for (let i = 0; i < steps && state.phase === 'slide'; i++) updateSlide(dt / steps);
  } else if (state.phase === 'aiThink') {
    state.timer -= dt;
    if (state.timer <= 0) {
      const shot = chooseAiShot({
        stones: state.stones, polish: state.polish,
        stonesThrownThisEnd: state.stonesThrownThisEnd,
        stonesPerEnd: state.stonesPerEnd,
      }, random);
      state.callout = shot.reason.toUpperCase();
      throwStone(1, shot.aimAngle, shot.weight, shot.spin);
    }
  } else if (state.phase === 'score') {
    state.timer -= dt;
    if (state.timer <= 0) startNextEnd();
  }
}

const input = createInput(canvas, {
  onPress() {
    ensureAudio();
    if (state.showHelp) { state.showHelp = false; return; }
    if (state.phase === 'aim' && !state.paused) {
      state.phase = 'charge';
      state.weight = 0.05;
      state.chargeDirection = 1;
    } else if (state.phase === 'score') {
      startNextEnd();
    }
  },
  onRelease() {
    if (state.phase === 'charge') {
      throwStone(0, state.aimAngle, state.weight, state.spin);
    }
  },
  onKey(key) {
    ensureAudio();
    if (key === 'q') { state.spin = -1; if (!state.muted) playButtonSound(); }
    if (key === 'e') { state.spin = 1; if (!state.muted) playButtonSound(); }
    if (key === 'h') state.showHelp = !state.showHelp;
    if (key === 'p') state.paused = !state.paused;
    if (key === 'm') { state.muted = !state.muted; if (state.muted) setSweepingSound(false); }
    if (key === 'r') { state = newMatchState(); beginTurn(); }
    if (state.phase === 'aim') refreshAimPath();
  },
});

if (!isDemo) beginTurn();

let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  update(dt);
  drawFrame(ctx, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
