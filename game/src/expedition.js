// Expedition rules: jumps priced by distance, gravity assists that refund fuel,
// scans that echo outward and band the unknown, blind-jump hazards, samples and scoring.

import { BUDGETS, COSTS, SCORE, GRADES } from './config.js';
import { makeSector, distance, segmentDistance } from './sector.js';

export const PHASE_BRIEFING = 'briefing';
export const PHASE_PLAY = 'play';
export const PHASE_DEBRIEF = 'debrief';

export function makeExpedition(seed) {
  const sector = makeSector(seed);
  const state = {
    seed,
    sector,
    phase: PHASE_BRIEFING,
    at: 0,
    selected: 1,
    fuel: BUDGETS.fuel,
    oxygen: BUDGETS.oxygen,
    samples: 0,
    assists: 0,
    jumps: 0,
    returned: false,
    stranded: false,
    travel: null,
    echoPulse: 0,
    knowledge: new Map(),
    log: [],
    feedback: 'Chart the sector and come home. Every scan echoes outward.',
    card: null,
  };
  state.knowledge.set(0, { charted: true, band: 'home', hint: 'home port', scanned: true, sampled: false });
  const nearest = [...sector.planets.slice(1)].sort((a, b) => distance(sector.home, a) - distance(sector.home, b));
  for (const planet of nearest.slice(0, 3)) {
    state.knowledge.set(planet.id, { charted: false, band: 'near', hint: planet.trait, scanned: false, sampled: false });
  }
  state.selected = nearest[0].id;
  pushLog(state, `Expedition chart opened. Seed ${seed}. Fuel ${state.fuel}, oxygen ${state.oxygen}.`);
  pushLog(state, `Echoes from Hearth Station banded ${Math.min(3, nearest.length)} nearby worlds.`);
  return state;
}

export function pushLog(state, text) {
  state.log.push(text);
  if (state.log.length > 9) state.log.splice(0, state.log.length - 9);
}

export function planetById(state, id) {
  return state.sector.planets[id];
}

export function knowledgeOf(state, id) {
  return state.knowledge.get(id) || { charted: false, band: null, hint: null, scanned: false, sampled: false };
}

/** Price a jump: base fuel by distance, minus the best gravity assist past a charted planet. */
export function priceJump(state, targetId) {
  const from = planetById(state, state.at);
  const to = planetById(state, targetId);
  const dist = distance(from, to);
  const baseFuel = Math.max(COSTS.minFuel, Math.round(dist * COSTS.fuelPerUnit));
  let assist = null;
  for (const planet of state.sector.planets) {
    if (planet.id === from.id || planet.id === to.id) continue;
    if (!knowledgeOf(state, planet.id).charted) continue;
    const near = segmentDistance(planet, from, to);
    if (near < COSTS.assistRadius && (assist === null || near < assist.near)) assist = { planet, near };
  }
  const discount = assist ? Math.round(baseFuel * COSTS.assistDiscount) : 0;
  const oxygen = COSTS.oxygenPerJump + Math.round(dist * COSTS.oxygenPerUnit);
  return { dist: Math.round(dist), fuel: baseFuel - discount, baseFuel, discount, assist, oxygen };
}

export function canAfford(state, price) {
  return state.fuel >= price.fuel && state.oxygen >= price.oxygen;
}

export function startExpedition(state) {
  state.phase = PHASE_PLAY;
  state.feedback = 'Pick a world. Near worlds are echo-banded; far ones are a gamble.';
  pushLog(state, 'Undocked from Hearth Station. The chart is listening.');
}

/** Begin a jump: the ship flies the arc in render time, then arrive() settles the rules. */
export function beginJump(state, targetId) {
  if (state.phase !== PHASE_PLAY || state.travel || targetId === state.at) return false;
  const price = priceJump(state, targetId);
  if (!canAfford(state, price)) {
    state.feedback = `Not enough budget for ${planetById(state, targetId).name}: needs ${price.fuel} fuel, ${price.oxygen} oxygen.`;
    return false;
  }
  state.fuel -= price.fuel;
  state.oxygen -= price.oxygen;
  state.jumps += 1;
  if (price.assist) state.assists += 1;
  const from = planetById(state, state.at);
  const to = planetById(state, targetId);
  const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 - Math.max(26, price.dist * 0.14) };
  state.travel = { from: { x: from.x, y: from.y }, mid, to: { x: to.x, y: to.y }, targetId, price, t: 0 };
  state.card = null;
  state.feedback = price.assist
    ? `Burning for ${to.name}. ${price.assist.planet.name} slingshot refunds ${price.discount} fuel.`
    : `Burning for ${to.name}. Fuel -${price.fuel}, oxygen -${price.oxygen}.`;
  return true;
}

export function arrive(state) {
  const targetId = state.travel.targetId;
  const planet = planetById(state, targetId);
  const wasKnown = knowledgeOf(state, targetId).band !== null;
  state.at = targetId;
  state.travel = null;
  state.selected = targetId;
  if (planet.home) {
    state.returned = true;
    finishExpedition(state, 'Returned to Hearth Station. Chart banked.');
    return;
  }
  let hazardText = '';
  if (planet.hazard && !wasKnown) {
    state.oxygen = Math.max(0, state.oxygen - planet.hazard.oxygen);
    state.fuel = Math.max(0, state.fuel - planet.hazard.fuel);
    hazardText = ` Blind jump: ${planet.hazard.text}.`;
  }
  const scan = scanPlanet(state, planet);
  state.card = { planetId: targetId };
  const signature = scan.hinted && scan.hinted.special
    ? ` Echo caught a ${scan.hinted.special === 'derelict' ? 'salvage' : 'comet'} signature: ${scan.hinted.name}.`
    : '';
  state.feedback = `${planet.name} scanned: ${planet.kind}, ${planet.trait}.${hazardText}${signature}`;
  if (state.fuel <= 0 || state.oxygen <= 0) {
    state.stranded = true;
    finishExpedition(state, 'Budgets spent. Rescue tug recovered the chart.');
    return;
  }
  // No burn can reach any other world (home included): the expedition is
  // stranded even with budget left, so the rescue ending always lands.
  const anyBurn = state.sector.planets.some((p) => p.id !== state.at && canAfford(state, priceJump(state, p.id)));
  if (!anyBurn) {
    state.stranded = true;
    finishExpedition(state, 'No burn can reach another world. Rescue tug recovered the chart.');
  }
}

/** A scan charts this planet and echoes outward: neighbours gain distance bands and one hint. */
export function scanPlanet(state, planet) {
  const known = knowledgeOf(state, planet.id);
  const firstScan = !known.scanned;
  state.knowledge.set(planet.id, { ...known, charted: true, band: 'here', hint: planet.trait, scanned: true });
  state.oxygen = Math.max(0, state.oxygen - COSTS.scanOxygen);
  state.echoPulse = 1;
  let banded = 0;
  let hinted = null;
  const neighbours = state.sector.planets
    .filter((p) => p.id !== planet.id && !p.home)
    .sort((a, b) => distance(planet, a) - distance(planet, b));
  // One trait hint per scan; a special site in range takes the hint, so a
  // discovery can change the next move.
  const inRange = neighbours.filter((p) => distance(planet, p) <= COSTS.echoRadius && !knowledgeOf(state, p.id).charted);
  hinted = inRange.find((p) => p.special) || inRange[0] || null;
  for (const other of inRange) {
    const d = distance(planet, other);
    const prev = knowledgeOf(state, other.id);
    const band = d < 150 ? 'near' : d < 240 ? 'mid' : 'far';
    const hint = other === hinted ? other.trait : prev.hint;
    state.knowledge.set(other.id, { ...prev, band, hint });
    banded += 1;
  }
  pushLog(state, `Scanned ${planet.name} (${planet.kind}). Echo banded ${banded} worlds${hinted ? `, hinted ${hinted.trait}` : ''}.`);
  return { firstScan, banded, hinted };
}

export function takeSamples(state) {
  const planet = planetById(state, state.at);
  const known = knowledgeOf(state, planet.id);
  if (planet.home || known.sampled || state.travel) return false;
  if (state.oxygen < COSTS.sampleOxygen) {
    state.feedback = 'Not enough oxygen to work the surface. Head home.';
    return false;
  }
  state.oxygen -= COSTS.sampleOxygen;
  state.samples += planet.samples;
  state.knowledge.set(planet.id, { ...known, sampled: true });
  state.feedback = `Collected ${planet.samples} samples of ${planet.trait} on ${planet.name}. Oxygen -${COSTS.sampleOxygen}.`;
  pushLog(state, `${planet.name}: +${planet.samples} samples (${planet.trait}).`);
  return true;
}

export function chartedCount(state) {
  let count = 0;
  for (const planet of state.sector.planets) {
    if (!planet.home && knowledgeOf(state, planet.id).charted) count += 1;
  }
  return count;
}

export function sitesCharted(state) {
  return state.sector.planets.filter((p) => p.special && knowledgeOf(state, p.id).charted).length;
}

export function scoreOf(state) {
  const charted = chartedCount(state);
  const sites = sitesCharted(state);
  const parts = {
    charted: charted * SCORE.charted,
    samples: state.samples * SCORE.sample,
    assists: state.assists * SCORE.assist,
    sites: sites * SCORE.site,
    returnBonus: state.returned ? Math.round((state.fuel + state.oxygen) * SCORE.returnPerBudget) : 0,
  };
  const total = parts.charted + parts.samples + parts.assists + parts.sites + parts.returnBonus;
  const grade = GRADES.find((g) => total >= g.min) || GRADES[GRADES.length - 1];
  return { charted, sites, parts, total, grade };
}

export function finishExpedition(state, reason) {
  state.phase = PHASE_DEBRIEF;
  state.feedback = reason;
  pushLog(state, reason);
}

/** Advance travel and pulses; called once per frame with elapsed seconds. */
export function stepExpedition(state, dt) {
  if (state.echoPulse > 0) state.echoPulse = Math.max(0, state.echoPulse - dt * 0.45);
  if (!state.travel) return;
  state.travel.t += dt / 1.15;
  if (state.travel.t >= 1) arrive(state);
}

/** Point along the jump arc with a gentle ease, for the drifting ship. */
export function travelPoint(travel) {
  const t = Math.max(0, Math.min(1, travel.t));
  const e = t * t * (3 - 2 * t);
  const a = travel.from;
  const m = travel.mid;
  const b = travel.to;
  const x = (1 - e) * (1 - e) * a.x + 2 * (1 - e) * e * m.x + e * e * b.x;
  const y = (1 - e) * (1 - e) * a.y + 2 * (1 - e) * e * m.y + e * e * b.y;
  const dx = 2 * (1 - e) * (m.x - a.x) + 2 * e * (b.x - m.x);
  const dy = 2 * (1 - e) * (m.y - a.y) + 2 * e * (b.y - m.y);
  return { x, y, angle: Math.atan2(dy, dx), e };
}
