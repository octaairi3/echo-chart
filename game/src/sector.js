// Sector generation: twelve seeded planets around the home station, each with a kind,
// a trait worth sampling, and sometimes a hidden hazard that only an echo can warn about.

import { MAP, PLANET_KINDS, HAZARDS, SITE_KINDS } from './config.js';
import { makeRng, rngInt, rngPick } from './random.js';

const NAME_HEADS = ['Kess', 'Orin', 'Vel', 'Tarn', 'Mira', 'Sol', 'Bran', 'Echo', 'Nym', 'Hal', 'Ivo', 'Rhea'];
const NAME_TAILS = ['ara', 'une', 'is', 'ora', 'ek', 'ia', 'os', 'ane', 'ur', 'et', 'a', 'on'];

export function planetName(rng, index) {
  return NAME_HEADS[index % NAME_HEADS.length] + NAME_TAILS[rngInt(rng, 0, NAME_TAILS.length - 1)];
}

export function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Distance from point p to the segment a-b; gravity assists price off this. */
export function segmentDistance(p, a, b) {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const lengthSq = vx * vx + vy * vy || 1;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / lengthSq));
  return Math.hypot(p.x - (a.x + vx * t), p.y - (a.y + vy * t));
}

export function makeSector(seed) {
  const rng = makeRng(seed);
  const home = {
    id: 0,
    name: 'Hearth Station',
    x: MAP.x + MAP.width * 0.5,
    y: MAP.y + MAP.height * 0.54,
    radius: 13,
    kind: 'Station',
    color: '#ffd76a',
    trait: 'home port',
    samples: 0,
    hazard: null,
    home: true,
  };
  const planets = [home];
  for (let index = 1; index <= 12; index += 1) {
    const ring = index <= 4 ? 0.3 : index <= 8 ? 0.54 : 0.78;
    const angle = (index / 12) * Math.PI * 2 + (rng() - 0.5) * 0.5;
    const radius = MAP.width * ring * (0.82 + rng() * 0.3);
    const x = Math.max(MAP.x + 52, Math.min(MAP.x + MAP.width - 52, home.x + Math.cos(angle) * radius));
    const y = Math.max(MAP.y + 52, Math.min(MAP.y + MAP.height - 52, home.y + Math.sin(angle) * radius * 0.6));
    const kind = rngPick(rng, PLANET_KINDS);
    planets.push({
      id: index,
      name: planetName(rng, index),
      x,
      y,
      radius: rngInt(rng, 11, 19),
      kind: kind.kind,
      color: kind.color,
      trait: kind.trait,
      samples: kind.samples,
      hazard: rng() < 0.34 ? rngPick(rng, HAZARDS) : null,
      home: false,
    });
  }
  // The two outermost worlds become special sites (no RNG spent, so every
  // seeded map keeps its layout): the derelict pays rich salvage but always
  // hides a hazard an echo can warn about; the comet cache is clean profit.
  SITE_KINDS.forEach((site, i) => {
    const planet = planets[11 + i];
    if (!planet) return;
    planet.special = site.special;
    planet.kind = site.kind;
    planet.color = site.color;
    planet.trait = site.trait;
    planet.samples = site.samples;
    planet.hazard = site.special === 'derelict' ? HAZARDS[0] : null;
  });
  const stars = [];
  for (let i = 0; i < 240; i += 1) {
    stars.push({
      x: MAP.x + rng() * MAP.width,
      y: MAP.y + rng() * MAP.height,
      r: 0.6 + rng() * 1.9,
      tw: rng() * Math.PI * 2,
    });
  }
  return { seed, home, planets, stars };
}
