// Echo Chart boot and input: mouse picks worlds, arrows cycle them, Enter burns,
// 1 takes samples. Screenshot mode (?shot=) stages a deterministic scene instead of live play.

import { VIEW } from './config.js';
import { makeExpedition, startExpedition, beginJump, takeSamples, stepExpedition, PHASE_BRIEFING, PHASE_PLAY, PHASE_DEBRIEF } from './expedition.js';
import { drawGame } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const ctx = canvas.getContext('2d');

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  canvas.style.width = `${Math.floor(VIEW.width * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW.height * scale)}px`;
}

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || 7) || 7;
const shotName = params.get('shot');

let state;
let shotTime = null;
if (shotName) {
  const staged = stageShot(shotName, seed);
  state = staged.state;
  shotTime = staged.time;
} else {
  state = makeExpedition(seed);
}

let last = performance.now();
let clock = shotTime ?? 0;

function announce() {
  if (status) status.textContent = state.feedback;
}

function cycleSelection(direction) {
  const ids = state.sector.planets.map((p) => p.id);
  const index = ids.indexOf(state.selected);
  state.selected = ids[(index + direction + ids.length) % ids.length];
}

function confirm() {
  if (state.phase === PHASE_BRIEFING) {
    startExpedition(state);
  } else if (state.phase === PHASE_DEBRIEF) {
    state = makeExpedition(seed + state.jumps + 11);
    startExpedition(state);
  } else if (state.phase === PHASE_PLAY) {
    beginJump(state, state.selected);
  }
  announce();
}

function planetAt(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const x = ((clientX - rect.left) / rect.width) * VIEW.width;
  const y = ((clientY - rect.top) / rect.height) * VIEW.height;
  let best = null;
  let bestDist = 46;
  for (const planet of state.sector.planets) {
    const d = Math.hypot(planet.x - x, planet.y - y);
    if (d < bestDist) {
      bestDist = d;
      best = planet;
    }
  }
  return best;
}

canvas.addEventListener('pointerdown', (event) => {
  if (shotName) return;
  if (state.phase !== PHASE_PLAY) {
    confirm();
    return;
  }
  const planet = planetAt(event.clientX, event.clientY);
  if (!planet) return;
  if (planet.id === state.selected && planet.id !== state.at) beginJump(state, planet.id);
  else state.selected = planet.id;
  announce();
});

window.addEventListener('keydown', (event) => {
  if (shotName) return;
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    confirm();
  } else if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
    event.preventDefault();
    cycleSelection(1);
  } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
    event.preventDefault();
    cycleSelection(-1);
  } else if (event.key === '1') {
    takeSamples(state);
    announce();
  } else if (event.key === 'h' || event.key === 'H') {
    state.selected = 0;
  }
});

window.addEventListener('resize', fitCanvas);
fitCanvas();
announce();

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (shotTime === null) {
    clock += dt;
    stepExpedition(state, dt);
  }
  drawGame(ctx, state, clock);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
