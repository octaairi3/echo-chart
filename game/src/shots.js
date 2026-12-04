// Screenshot scenes: each ?shot= name plays the real expedition rules forward with a
// greedy chartist autopilot, so every frame is a true mid-game state from the same seed.

import { makeExpedition, startExpedition, beginJump, arrive, takeSamples, priceJump, canAfford, knowledgeOf, planetById, chartedCount } from './expedition.js';
import { distance } from './sector.js';

/** The chartist: prefers banded worlds it can afford, samples once, heads home when budgets thin. */
function chartistChoice(state) {
  const homePrice = priceJump(state, 0);
  const lowBudget = state.fuel < homePrice.fuel + 18 || state.oxygen < homePrice.oxygen + 14;
  const candidates = state.sector.planets
    .filter((p) => p.id !== state.at && !p.home && !knowledgeOf(state, p.id).charted)
    .map((p) => ({ planet: p, price: priceJump(state, p.id), known: knowledgeOf(state, p.id) }))
    .filter((c) => canAfford(state, c.price));
  if (lowBudget || candidates.length === 0) return 0;
  candidates.sort((a, b) => {
    const bandScore = (c) => (c.known.band === 'near' ? 0 : c.known.band === 'mid' ? 1 : c.known.band === 'far' ? 2 : 3);
    return bandScore(a) - bandScore(b) || a.price.fuel - b.price.fuel;
  });
  return candidates[0].planet.id;
}

function playSteps(state, jumpsWanted, sampleEach) {
  for (let i = 0; i < jumpsWanted; i += 1) {
    const target = chartistChoice(state);
    if (!beginJump(state, target)) break;
    arrive(state);
    if (state.phase !== 'play') break;
    if (sampleEach) takeSamples(state);
    if (target === 0) break;
  }
}

export function stageShot(name, seed) {
  const state = makeExpedition(seed);
  if (name === 'briefing') return { state, time: 1.2 };
  startExpedition(state);
  if (name === 'scan') {
    playSteps(state, 2, true);
    const target = chartistChoice(state);
    if (beginJump(state, target)) arrive(state);
    state.echoPulse = 0.72;
    return { state, time: 2.4 };
  }
  if (name === 'end') {
    let guard = 0;
    while (state.phase === 'play' && guard < 14) {
      guard += 1;
      const target = chartistChoice(state);
      if (!beginJump(state, target)) {
        if (beginJump(state, 0)) arrive(state);
        break;
      }
      arrive(state);
      if (state.phase === 'play') takeSamples(state);
    }
    return { state, time: 3.1 };
  }
  // play (cover): several worlds charted, samples aboard, ship mid-jump with thrust showing.
  playSteps(state, 3, true);
  const target = chartistChoice(state);
  state.selected = target;
  if (beginJump(state, target)) {
    state.travel.t = 0.52;
  }
  state.echoPulse = 0.55;
  const from = planetById(state, state.at);
  state.feedback = `Mid-jump to ${planetById(state, target).name}: ${chartedCount(state)} worlds charted, ${state.samples} samples aboard. Echo bands guide the next burn.`;
  void from;
  void distance;
  return { state, time: 4.2 };
}
