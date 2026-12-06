// Echo Chart constants: budgets, jump pricing, scoring and the palette every module shares.
// One expedition is a route-planning puzzle under two budgets: fuel pays for distance,
// oxygen pays for time, and gravity assists refund fuel when a route bends past a charted planet.

export const VIEW = { width: 1280, height: 720 };
export const MAP = { x: 24, y: 92, width: 828, height: 548 };
export const PANEL = { x: 872, y: 92, width: 384, height: 548 };

export const BUDGETS = { fuel: 100, oxygen: 100 };
export const COSTS = {
  fuelPerUnit: 0.07,
  minFuel: 3,
  oxygenPerJump: 3,
  oxygenPerUnit: 0.012,
  sampleOxygen: 4,
  scanOxygen: 1,
  assistRadius: 74,
  assistDiscount: 0.45,
  echoRadius: 330,
};

export const SCORE = {
  charted: 12,
  sample: 15,
  assist: 6,
  firstScan: 8,
  site: 30,
  returnPerBudget: 0.5,
};

// Special sites: two outer worlds per sector are worth the long burn — a derelict
// with a rich salvage vault and a comet cache. Echoes can catch their signatures.
export const SITE_KINDS = [
  { special: 'derelict', kind: 'Derelict', color: '#d8b26a', trait: 'salvage vault', samples: 8 },
  { special: 'comet', kind: 'Comet', color: '#bfefff', trait: 'comet ice', samples: 6 },
];

export const GRADES = [
  { min: 340, grade: 'S', label: 'Master cartographer' },
  { min: 260, grade: 'A', label: 'Seasoned chartist' },
  { min: 180, grade: 'B', label: 'Careful explorer' },
  { min: 100, grade: 'C', label: 'Lucky drifter' },
  { min: 0, grade: 'D', label: 'Rescued, barely' },
];

export const PALETTE = {
  ink: '#eaf2ff',
  dim: '#93a7c9',
  faint: '#5b6f94',
  panel: '#101a30',
  panelEdge: '#2b3f66',
  fuel: '#ffb347',
  oxygen: '#5ee0c0',
  echo: '#7fd4ff',
  danger: '#ff7a7a',
  good: '#9be15d',
  gold: '#ffd76a',
};

export const PLANET_KINDS = [
  { kind: 'Verdant', color: '#7ed491', trait: 'algae seas', samples: 3 },
  { kind: 'Ember', color: '#ff9a5c', trait: 'lava vents', samples: 2 },
  { kind: 'Frozen', color: '#bfe9ff', trait: 'ice crystals', samples: 3 },
  { kind: 'Ocean', color: '#5aa9ff', trait: 'deep currents', samples: 3 },
  { kind: 'Crystal', color: '#d9a7ff', trait: 'singing shards', samples: 4 },
  { kind: 'Dune', color: '#f2d38a', trait: 'glass dunes', samples: 2 },
  { kind: 'Storm', color: '#9fd0ff', trait: 'perpetual storms', samples: 2 },
  { kind: 'Garden', color: '#a8e063', trait: 'spore forests', samples: 4 },
];

export const HAZARDS = [
  { id: 'storm', label: 'ion storm', oxygen: 8, fuel: 0, text: 'Ion storm drained oxygen' },
  { id: 'ice', label: 'ice sheath', oxygen: 0, fuel: 7, text: 'Ice sheath burned extra fuel' },
  { id: 'void', label: 'quiet void', oxygen: 5, fuel: 4, text: 'Quiet void taxed both budgets' },
];
