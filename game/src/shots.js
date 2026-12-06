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
  if (lowBudget || candidates.length === 0) {
    if (canAfford(state, homePrice)) return 0;
    // Home is out of reach in one burn: hop to the affordable world nearest
    // home and try again from there.
    const hops = state.sector.planets
      .filter((p) => p.id !== state.at && canAfford(state, priceJump(state, p.id)))
      .sort((a, b) => distance(state.sector.home, a) - distance(state.sector.home, b));
    return hops.length ? hops[0].id : 0;
  }
  candidates.sort((a, b) => {
    const bandScore = (c) => (c.known.band === 'near' ? 0 : c.known.band === 'mid' ? 1 : c.known.band === 'far' ? 2 : 3);
    return bandScore(a) - bandScore(b) || a.price.fuel - b.price.fuel;
  });
  return candidates[0].planet.id;
}

function playSteps(state, jumpsWanted, sampleEach, holdHome = false) {
  for (let i = 0; i < jumpsWanted; i += 1) {
    const target = chartistChoice(state);
    // Cover staging holds at the decision: when the chartist would head
    // home, stop there instead of banking the chart mid-scene.
    if (holdHome && target === 0) break;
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
  // play (cover): the late-expedition gamble. Six worlds charted and both special
  // sites banked, budgets thin enough that the home-burn line reads red, and two
  // burns on the chart — a long assisted push to a far world against a cheap
  // direct hop that keeps the way home. No jump is in flight, so the route
  // preview, assist ring, panel costs and the thin home margin all render in
  // one frame: the route is visibly a decision, not a formality.
  playSteps(state, 6, true, true);
  state.card = null;
  const options = state.sector.planets
    .filter((p) => p.id !== state.at && !p.home && !knowledgeOf(state, p.id).charted)
    .map((p) => ({ planet: p, price: priceJump(state, p.id) }))
    .filter((c) => canAfford(state, c.price));
  const assisted = options.filter((c) => c.price.assist).sort((a, b) => b.price.discount - a.price.discount)[0];
  const chosen = assisted || options.sort((a, b) => a.price.fuel - b.price.fuel)[0];
  if (!chosen) {
    // Nothing affordable left to chart: the honest cover is the burn home.
    state.selected = 0;
    state.echoPulse = 0.55;
    state.feedback = `${chartedCount(state)} charted, ${state.samples} samples aboard. Time to burn home and bank the chart.`;
    return { state, time: 4.2 };
  }
  state.selected = chosen.planet.id;
  state.echoPulse = 0.55;
  const alt = options.filter((c) => c.planet.id !== chosen.planet.id).sort((a, b) => a.price.fuel - b.price.fuel)[0];
  const assistText = chosen.price.assist
    ? `via ${chosen.price.assist.planet.name} slingshot (assist -${chosen.price.discount})`
    : 'direct';
  const altText = !alt
    ? ''
    : alt.planet.special === 'derelict'
      ? `or the ${alt.planet.name} derelict direct for ${alt.price.fuel} — rich salvage, hazard unknown`
      : alt.planet.special === 'comet'
        ? `or the ${alt.planet.name} comet cache direct for ${alt.price.fuel}`
        : `or ${alt.planet.name} direct for ${alt.price.fuel}`;
  const homePrice = priceJump(state, 0);
  const thinHome = state.fuel < homePrice.fuel + 15 || state.oxygen < homePrice.oxygen + 10;
  state.feedback = !alt
    ? `${chartedCount(state)} charted, ${state.samples} samples aboard. Next burn: ${chosen.planet.name} ${assistText}.`
    : thinHome
      ? `${state.fuel} fuel left and home wants ${homePrice.fuel}: ${chosen.planet.name} ${assistText} for ${chosen.price.fuel} — or ${alt.planet.name} direct for ${alt.price.fuel} and keep the way home.`
      : `Two burns: ${chosen.planet.name} ${assistText} for ${chosen.price.fuel} fuel — ${altText}.`;
  return { state, time: 4.2 };
}
