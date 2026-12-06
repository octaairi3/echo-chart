// Rendering only: the star map with echo rings and route arcs, the drifting ship,
// gauges, discovery log, planet cards and the debrief. Reads expedition state, never mutates it.

import { VIEW, MAP, PANEL, PALETTE, BUDGETS } from './config.js';
import { planetById, knowledgeOf, priceJump, canAfford, chartedCount, scoreOf, travelPoint, PHASE_BRIEFING, PHASE_DEBRIEF } from './expedition.js';

const FONT = 'Segoe UI, system-ui, sans-serif';

function text(ctx, value, x, y, size, color, weight = 400, align = 'left') {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.fillText(value, x, y);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function panelBox(ctx, x, y, w, h) {
  roundRect(ctx, x, y, w, h, 14);
  ctx.fillStyle = PALETTE.panel;
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function drawBackdrop(ctx, state, time) {
  const grad = ctx.createRadialGradient(430, 330, 60, 430, 330, 720);
  grad.addColorStop(0, '#16264d');
  grad.addColorStop(0.55, '#0b142c');
  grad.addColorStop(1, '#050a1a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  for (const star of state.sector.stars) {
    const tw = 0.55 + 0.45 * Math.sin(time * 1.6 + star.tw);
    ctx.globalAlpha = 0.35 + 0.5 * tw;
    ctx.fillStyle = '#cfe4ff';
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  panelBox(ctx, MAP.x - 8, MAP.y - 8, MAP.width + 16, MAP.height + 16);
  const home = state.sector.home;
  ctx.save();
  ctx.strokeStyle = 'rgba(127,212,255,0.13)';
  ctx.lineWidth = 1.5;
  for (const ring of [0.3, 0.54, 0.78]) {
    ctx.beginPath();
    ctx.ellipse(home.x, home.y, MAP.width * ring * 0.95, MAP.width * ring * 0.57, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  const nebula = (x, y, r, color) => {
    const g = ctx.createRadialGradient(x, y, 4, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };
  nebula(MAP.x + 180, MAP.y + 120, 170, 'rgba(90,169,255,0.10)');
  nebula(MAP.x + 640, MAP.y + 430, 190, 'rgba(217,167,255,0.09)');
  nebula(MAP.x + 520, MAP.y + 110, 130, 'rgba(94,224,192,0.07)');
  ctx.restore();
}

/** The cheapest other burn on the chart, so the route choice reads as a decision. */
function altBurn(state) {
  const options = state.sector.planets
    .filter((p) => p.id !== state.at && p.id !== state.selected && !p.home && !knowledgeOf(state, p.id).charted)
    .map((p) => ({ planet: p, price: priceJump(state, p.id) }))
    .filter((c) => canAfford(state, c.price))
    .sort((a, b) => a.price.fuel - b.price.fuel);
  return options[0] || null;
}

function drawRoutePreview(ctx, state) {
  if (state.travel || state.phase !== 'play') return;
  const from = planetById(state, state.at);
  const to = planetById(state, state.selected);
  if (from.id === to.id) return;
  const price = priceJump(state, to.id);
  const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 - Math.max(26, price.dist * 0.14) };
  ctx.save();
  ctx.strokeStyle = canAfford(state, price) ? PALETTE.echo : PALETTE.danger;
  ctx.lineWidth = 3.2;
  ctx.setLineDash([9, 7]);
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.quadraticCurveTo(mid.x, mid.y, to.x, to.y);
  ctx.stroke();
  ctx.setLineDash([]);
  if (price.assist) {
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(price.assist.planet.x, price.assist.planet.y, price.assist.planet.radius + 12, 0, Math.PI * 2);
    ctx.stroke();
    text(ctx, `assist -${price.discount} fuel`, price.assist.planet.x, price.assist.planet.y - price.assist.planet.radius - 20, 15, PALETTE.gold, 700, 'center');
  }
  const label = `${to.name}: ${price.fuel} fuel · ${price.oxygen} O₂`;
  // Label sits near the target end of the arc (t=0.78 along the quadratic),
  // not at the route midpoint, so a long route's label never floats over an
  // unrelated planet in the middle of the chart.
  const lt = 0.78;
  const lq = (a, b, c) => (1 - lt) * (1 - lt) * a + 2 * (1 - lt) * lt * b + lt * lt * c;
  const lx = Math.max(MAP.x + 90, Math.min(MAP.x + MAP.width - 90, lq(from.x, mid.x, to.x)));
  const ly = lq(from.y, mid.y, to.y);
  roundRect(ctx, lx - 92, ly - 40, 184, 26, 8);
  ctx.fillStyle = 'rgba(8,14,30,0.88)';
  ctx.fill();
  text(ctx, label, lx, ly - 22, 15, PALETTE.ink, 700, 'center');
  const alt = altBurn(state);
  if (alt) {
    const altMid = { x: (from.x + alt.planet.x) / 2, y: (from.y + alt.planet.y) / 2 - Math.max(26, alt.price.dist * 0.14) };
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = PALETTE.dim;
    ctx.lineWidth = 1.8;
    ctx.setLineDash([4, 7]);
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.quadraticCurveTo(altMid.x, altMid.y, alt.planet.x, alt.planet.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    const altLabel = `alt ${alt.planet.name} ${alt.price.fuel}f`;
    // Label sits above the alt arc's far end (t=0.75), clear of the ship
    // parked at the origin world, on a solid chip so band text never peeks.
    const at75 = (a, b, c) => 0.0625 * a + 0.375 * b + 0.5625 * c;
    const ax = Math.max(MAP.x + 62, Math.min(MAP.x + MAP.width - 62, at75(from.x, altMid.x, alt.planet.x)));
    const ay = at75(from.y, altMid.y, alt.planet.y);
    roundRect(ctx, ax - 62, ay - 40, 124, 22, 7);
    ctx.fillStyle = 'rgba(8,14,30,0.9)';
    ctx.fill();
    text(ctx, altLabel, ax, ay - 24, 13, PALETTE.dim, 600, 'center');
  }
  ctx.restore();
}

function drawEchoRings(ctx, state, time) {
  for (const planet of state.sector.planets) {
    const known = knowledgeOf(state, planet.id);
    if (planet.home || known.charted || !known.band) continue;
    const pulse = 1 + 0.08 * Math.sin(time * 2.2 + planet.id);
    ctx.save();
    ctx.strokeStyle = known.band === 'near' ? PALETTE.good : known.band === 'mid' ? PALETTE.echo : PALETTE.faint;
    ctx.globalAlpha = 0.75;
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 6]);
    ctx.beginPath();
    ctx.arc(planet.x, planet.y, (planet.radius + 13) * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    text(ctx, known.band, planet.x, planet.y + planet.radius + 30, 13, PALETTE.dim, 600, 'center');
  }
  if (state.echoPulse > 0) {
    // The scan answers: three echo rings roll outward from the ship's world.
    const at = planetById(state, state.at);
    const radius = (1 - state.echoPulse) * 330;
    ctx.save();
    ctx.strokeStyle = PALETTE.echo;
    for (const [scale, alpha, width] of [[1, 0.85, 3], [0.62, 0.5, 2.5], [0.34, 0.3, 2]]) {
      ctx.globalAlpha = state.echoPulse * alpha;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.arc(at.x, at.y, Math.max(6, radius * scale), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawPlanet(ctx, state, planet, time) {
  const known = knowledgeOf(state, planet.id);
  ctx.save();
  if (planet.home) {
    ctx.fillStyle = '#2b3f66';
    ctx.beginPath();
    ctx.arc(planet.x, planet.y, planet.radius + 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = planet.color;
    ctx.beginPath();
    ctx.arc(planet.x, planet.y, planet.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0b142c';
    ctx.fillRect(planet.x - 2, planet.y - planet.radius - 8, 4, 10);
    text(ctx, 'HEARTH', planet.x, planet.y + planet.radius + 26, 14, PALETTE.gold, 700, 'center');
  } else if (known.charted) {
    const glow = ctx.createRadialGradient(planet.x - planet.radius * 0.35, planet.y - planet.radius * 0.35, 2, planet.x, planet.y, planet.radius * 1.5);
    glow.addColorStop(0, '#ffffff');
    glow.addColorStop(0.35, planet.color);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(planet.x, planet.y, planet.radius * 1.5, 0, Math.PI * 2);
    ctx.fill();
    if (planet.special === 'comet') {
      // A comet cache: bright head, tail streaming away from Hearth's light.
      const home = state.sector.home;
      const away = Math.atan2(planet.y - home.y, planet.x - home.x);
      const tail = ctx.createLinearGradient(planet.x, planet.y, planet.x + Math.cos(away) * 58, planet.y + Math.sin(away) * 58);
      tail.addColorStop(0, 'rgba(191,239,255,0.85)');
      tail.addColorStop(1, 'rgba(191,239,255,0)');
      ctx.fillStyle = tail;
      ctx.beginPath();
      ctx.moveTo(planet.x, planet.y);
      ctx.lineTo(planet.x + Math.cos(away - 0.16) * 58, planet.y + Math.sin(away - 0.16) * 58);
      ctx.lineTo(planet.x + Math.cos(away + 0.16) * 58, planet.y + Math.sin(away + 0.16) * 58);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(planet.x, planet.y, planet.radius * 0.62, 0, Math.PI * 2);
      ctx.fill();
    } else if (planet.special === 'derelict') {
      // A derelict hulk: broken hull, snapped antenna, one blinking beacon.
      ctx.save();
      ctx.translate(planet.x, planet.y);
      ctx.rotate(0.5);
      ctx.fillStyle = planet.color;
      ctx.fillRect(-planet.radius, -5, planet.radius * 2, 10);
      ctx.fillStyle = '#8a6f3c';
      ctx.fillRect(-planet.radius * 0.4, -11, 10, 6);
      ctx.strokeStyle = planet.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(planet.radius * 0.6, -5);
      ctx.lineTo(planet.radius * 0.95, -16);
      ctx.stroke();
      ctx.restore();
      if (Math.sin(time * 3.2) > 0.2) {
        ctx.fillStyle = PALETTE.danger;
        ctx.beginPath();
        ctx.arc(planet.x + planet.radius * 0.95, planet.y - 16, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = planet.color;
      ctx.beginPath();
      ctx.arc(planet.x, planet.y, planet.radius, 0, Math.PI * 2);
      ctx.fill();
      // Surface bands so charted worlds read as places, seeded by planet id.
      ctx.save();
      ctx.beginPath();
      ctx.arc(planet.x, planet.y, planet.radius, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.beginPath();
      ctx.ellipse(planet.x, planet.y - planet.radius * 0.3, planet.radius, planet.radius * 0.28, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(5,10,26,0.22)';
      ctx.beginPath();
      ctx.ellipse(planet.x + planet.radius * 0.2, planet.y + planet.radius * 0.45, planet.radius * 0.8, planet.radius * 0.24, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = 'rgba(5,10,26,0.35)';
    ctx.beginPath();
    ctx.arc(planet.x + planet.radius * 0.45, planet.y + planet.radius * 0.2, planet.radius * 0.72, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, planet.name, planet.x, planet.y + planet.radius + 24, 15, PALETTE.ink, 700, 'center');
    text(ctx, known.sampled ? `${planet.kind} · sampled` : planet.kind, planet.x, planet.y + planet.radius + 42, 12, planet.special ? PALETTE.gold : PALETTE.dim, planet.special ? 700 : 400, 'center');
  } else {
    ctx.fillStyle = known.band ? '#33507f' : '#1b2947';
    ctx.beginPath();
    ctx.arc(planet.x, planet.y, planet.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.faint;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    text(ctx, '?', planet.x, planet.y + 6, 17, PALETTE.dim, 700, 'center');
    if (planet.special && known.band) {
      // A banded special site glints gold: worth the long burn.
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.moveTo(planet.x, planet.y - planet.radius - 18);
      ctx.lineTo(planet.x + 6, planet.y - planet.radius - 11);
      ctx.lineTo(planet.x, planet.y - planet.radius - 4);
      ctx.lineTo(planet.x - 6, planet.y - planet.radius - 11);
      ctx.closePath();
      ctx.fill();
    }
    if (known.hint) text(ctx, known.hint, planet.x, planet.y + planet.radius + 46, 12, planet.special ? PALETTE.gold : PALETTE.echo, 600, 'center');
    if (planet.hazard && known.band === 'near') text(ctx, 'hazard hinted', planet.x, planet.y - planet.radius - 16, 12, PALETTE.danger, 700, 'center');
  }
  if (state.selected === planet.id && state.phase === 'play') {
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(planet.x, planet.y, planet.radius + 9 + 2 * Math.sin(time * 3), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawShip(ctx, state, time) {
  let x;
  let y;
  let angle;
  let thrust = 0;
  if (state.travel) {
    const point = travelPoint(state.travel);
    x = point.x;
    y = point.y;
    angle = point.angle;
    thrust = Math.sin(Math.min(1, state.travel.t) * Math.PI);
    ctx.save();
    ctx.strokeStyle = 'rgba(127,212,255,0.5)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(state.travel.from.x, state.travel.from.y);
    ctx.quadraticCurveTo(state.travel.mid.x, state.travel.mid.y, state.travel.to.x, state.travel.to.y);
    ctx.stroke();
    ctx.restore();
  } else {
    const at = planetById(state, state.at);
    // Park on the side facing the chart's middle, so the ship never crowds
    // the panel when the expedition sits on an outer world.
    const side = at.x < MAP.x + MAP.width / 2 ? 1 : -1;
    x = at.x + side * (at.radius + 20);
    y = at.y - at.radius - 10 + Math.sin(time * 1.8) * 3;
    const to = planetById(state, state.selected);
    angle = Math.atan2(to.y - y, to.x - x);
    thrust = 0.3 + 0.15 * Math.sin(time * 6);
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  // A bigger silhouette with a longer flame: the ship and its thrust stay
  // readable when the whole chart is shrunk to a contact-sheet cover.
  ctx.scale(1.45, 1.45);
  if (thrust > 0.05) {
    const flame = 16 + thrust * 26 + Math.sin(time * 22) * 4;
    const grad = ctx.createLinearGradient(-10, 0, -10 - flame, 0);
    grad.addColorStop(0, 'rgba(255,215,106,0.95)');
    grad.addColorStop(0.5, 'rgba(255,122,89,0.7)');
    grad.addColorStop(1, 'rgba(255,122,89,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-9, -5);
    ctx.lineTo(-10 - flame, 0);
    ctx.lineTo(-9, 5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#eaf2ff';
  ctx.beginPath();
  ctx.moveTo(16, 0);
  ctx.lineTo(-8, -9);
  ctx.lineTo(-13, 0);
  ctx.lineTo(-8, 9);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#5aa9ff';
  ctx.beginPath();
  ctx.arc(5, 0, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ff9a5c';
  ctx.fillRect(-12, -11, 7, 4);
  ctx.fillRect(-12, 7, 7, 4);
  ctx.restore();
  text(ctx, 'SS ECHO', x, y - 32, 13, PALETTE.ink, 700, 'center');
}

function gauge(ctx, x, y, w, label, value, max, color) {
  text(ctx, label, x, y, 15, PALETTE.dim, 700);
  text(ctx, `${Math.round(value)}`, x + w, y, 17, color, 800, 'right');
  roundRect(ctx, x, y + 8, w, 14, 7);
  ctx.fillStyle = '#1b2947';
  ctx.fill();
  const frac = Math.max(0, Math.min(1, value / max));
  roundRect(ctx, x, y + 8, Math.max(10, w * frac), 14, 7);
  ctx.fillStyle = frac < 0.25 ? PALETTE.danger : color;
  ctx.fill();
}

function drawHeader(ctx, state) {
  text(ctx, 'ECHO CHART', 24, 46, 34, PALETTE.ink, 800);
  text(ctx, 'Chart by listening. Let gravity pay for your fuel.', 26, 72, 16, PALETTE.echo, 600);
  text(ctx, `Seed ${state.seed} · Sector K-${state.seed % 90 + 10}`, VIEW.width - 24, 42, 15, PALETTE.dim, 600, 'right');
  const score = scoreOf(state);
  text(ctx, `Charted ${score.charted}/12 · Samples ${state.samples} · Score ${score.total}`, VIEW.width - 24, 66, 16, PALETTE.gold, 700, 'right');
}

function drawSidePanel(ctx, state) {
  panelBox(ctx, PANEL.x, PANEL.y, PANEL.width, PANEL.height);
  const x = PANEL.x + 20;
  const w = PANEL.width - 40;
  gauge(ctx, x, PANEL.y + 34, w, 'FUEL', state.fuel, BUDGETS.fuel, PALETTE.fuel);
  gauge(ctx, x, PANEL.y + 84, w, 'OXYGEN', state.oxygen, BUDGETS.oxygen, PALETTE.oxygen);
  text(ctx, `Jumps ${state.jumps} · Assists ${state.assists}`, x, PANEL.y + 140, 15, PALETTE.dim, 600);
  if (state.at !== 0 && state.phase === 'play') {
    // The price of getting home, always on the chart: every burn is weighed
    // against it, and the line turns red when the margin runs thin.
    const homePrice = priceJump(state, 0);
    const thin = state.fuel < homePrice.fuel + 15 || state.oxygen < homePrice.oxygen + 10;
    text(ctx, `Home burn ${homePrice.fuel}f · ${homePrice.oxygen} O₂${thin ? ' — thin!' : ''}`, x + w, PANEL.y + 140, 14, thin ? PALETTE.danger : PALETTE.gold, 700, 'right');
  }

  let y = PANEL.y + 176;
  if (state.card && !state.travel) {
    const planet = planetById(state, state.card.planetId);
    const known = knowledgeOf(state, planet.id);
    roundRect(ctx, x, y - 22, w, 132, 12);
    ctx.fillStyle = '#16264d';
    ctx.fill();
    ctx.strokeStyle = planet.color;
    ctx.lineWidth = 2;
    ctx.stroke();
    text(ctx, `${planet.name} — ${planet.kind}`, x + 14, y + 6, 20, PALETTE.ink, 800);
    text(ctx, `Trait: ${planet.trait} · Samples: ${planet.samples}`, x + 14, y + 32, 15, PALETTE.dim, 600);
    text(ctx, planet.hazard ? `Hazard: ${planet.hazard.label}` : 'Hazard: none detected', x + 14, y + 54, 15, planet.hazard ? PALETTE.danger : PALETTE.good, 700);
    text(ctx, known.sampled ? 'Samples collected ✓' : '[1] Take samples (4 O₂)', x + 14, y + 80, 15, known.sampled ? PALETTE.good : PALETTE.gold, 700);
    text(ctx, '[Enter] Jump to selected world', x + 14, y + 102, 15, PALETTE.echo, 700);
    y += 126;
  } else if (state.phase === 'play') {
    const target = planetById(state, state.selected);
    const price = priceJump(state, target.id);
    text(ctx, `Selected: ${target.home ? 'Hearth Station (home)' : target.name}`, x, y, 18, PALETTE.ink, 800);
    text(ctx, target.home ? 'Jump home to bank the chart.' : `Cost ${price.fuel} fuel · ${price.oxygen} O₂${price.assist ? ` (assist -${price.discount})` : ''}`, x, y + 26, 15, canAfford(state, price) ? PALETTE.echo : PALETTE.danger, 600);
    const alt = target.home ? null : altBurn(state);
    if (alt) {
      const siteTag = alt.planet.special === 'derelict' ? ' · salvage site' : alt.planet.special === 'comet' ? ' · comet cache' : '';
      text(ctx, `Alt burn: ${alt.planet.name} ${alt.price.fuel} fuel · ${alt.price.oxygen} O₂${alt.price.assist ? ` (assist -${alt.price.discount})` : ' direct'}${siteTag}`, x, y + 50, 14, alt.planet.special ? PALETTE.gold : PALETTE.dim, 600);
    }
    text(ctx, '[Enter] Jump · [←→] Choose · Click a world', x, y + (alt ? 74 : 50), 14, PALETTE.dim, 600);
    y += alt ? 90 : 66;
  }

  text(ctx, 'DISCOVERY LOG', x, y + 14, 15, PALETTE.gold, 800);
  y += 36;
  for (const line of state.log.slice(-6)) {
    const wrapped = wrapLine(line, 42);
    for (const part of wrapped) {
      text(ctx, `· ${part}`, x, y, 13.5, PALETTE.ink, 400);
      y += 19;
    }
  }
}

function wrapLine(value, maxChars) {
  const words = value.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    if ((line + ' ' + word).trim().length > maxChars) {
      lines.push(line.trim());
      line = word;
    } else line += ' ' + word;
  }
  if (line.trim()) lines.push(line.trim());
  return lines.slice(0, 2);
}

function drawFeedback(ctx, state) {
  roundRect(ctx, 24, VIEW.height - 62, VIEW.width - 48, 44, 12);
  ctx.fillStyle = 'rgba(8,14,30,0.92)';
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.stroke();
  // Shrink to fit: a long discovery line must never run off the bar.
  let size = 17;
  ctx.font = `600 ${size}px ${FONT}`;
  while (size > 13 && ctx.measureText(state.feedback).width > VIEW.width - 88) {
    size -= 1;
    ctx.font = `600 ${size}px ${FONT}`;
  }
  text(ctx, state.feedback, 44, VIEW.height - 34, size, PALETTE.ink, 600);
}

function drawBriefing(ctx, state) {
  ctx.fillStyle = 'rgba(4,8,20,0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panelBox(ctx, 290, 120, 700, 470);
  text(ctx, 'ECHO CHART', 640, 190, 44, PALETTE.ink, 800, 'center');
  text(ctx, 'A space exploration game of echoes and gravity', 640, 222, 19, PALETTE.echo, 600, 'center');
  const lines = [
    'You never see the whole sector. Every scan echoes outward:',
    'nearby worlds gain distance bands and one trait hint.',
    '',
    `Fuel ${BUDGETS.fuel} pays for distance. Oxygen ${BUDGETS.oxygen} pays for time.`,
    'Bend a route past a charted planet for a gravity assist.',
    'Blind jumps risk hazards. Samples cost oxygen but score big.',
    'Echoes can catch salvage: derelicts and comet caches pay big.',
    '',
    'Click a world or use ← →, then Enter to jump.',
    'Press 1 on a planet to take samples. Return home to bank the chart.',
  ];
  let y = 262;
  for (const line of lines) {
    text(ctx, line, 640, y, 18, PALETTE.ink, 400, 'center');
    y += 26;
  }
  roundRect(ctx, 540, 516, 200, 46, 12);
  ctx.fillStyle = PALETTE.gold;
  ctx.fill();
  text(ctx, 'LAUNCH  [Enter]', 640, 546, 19, '#14213d', 800, 'center');
  text(ctx, `Sector seed ${state.seed} · 12 worlds · one way home`, 640, 584, 14, PALETTE.dim, 600, 'center');
}

function drawDebrief(ctx, state) {
  ctx.fillStyle = 'rgba(4,8,20,0.66)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panelBox(ctx, 330, 104, 620, 500);
  const score = scoreOf(state);
  text(ctx, state.returned ? 'CHART BANKED' : 'RESCUED', 640, 168, 38, PALETTE.ink, 800, 'center');
  text(ctx, `Grade ${score.grade.grade} — ${score.grade.label}`, 640, 202, 20, PALETTE.gold, 700, 'center');
  const rows = [
    ['Planets charted', `${score.charted}/12`, score.parts.charted],
    ['Samples collected', `${state.samples}`, score.parts.samples],
    ['Special sites', `${score.sites}/2`, score.parts.sites],
    ['Gravity assists', `${state.assists}`, score.parts.assists],
    ['Return bonus', state.returned ? `${Math.round(state.fuel)} fuel + ${Math.round(state.oxygen)} O₂ left` : 'did not return', score.parts.returnBonus],
  ];
  let y = 246;
  for (const [label, detail, points] of rows) {
    text(ctx, label, 400, y, 18, PALETTE.ink, 600);
    text(ctx, detail, 640, y, 15, PALETTE.dim, 400, 'center');
    text(ctx, `+${points}`, 880, y, 18, PALETTE.echo, 700, 'right');
    y += 37;
  }
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.beginPath();
  ctx.moveTo(400, y - 8);
  ctx.lineTo(880, y - 8);
  ctx.stroke();
  text(ctx, 'TOTAL SCORE', 400, y + 30, 20, PALETTE.ink, 800);
  text(ctx, `${score.total}`, 880, y + 30, 26, PALETTE.gold, 800, 'right');
  roundRect(ctx, 520, 486, 240, 48, 12);
  ctx.fillStyle = PALETTE.gold;
  ctx.fill();
  text(ctx, 'NEW SECTOR  [Enter]', 640, 517, 18, '#14213d', 800, 'center');
  text(ctx, `Jumps ${state.jumps} · Seed ${state.seed}`, 640, 562, 14, PALETTE.dim, 600, 'center');
}

export function drawGame(ctx, state, time) {
  drawBackdrop(ctx, state, time);
  drawEchoRings(ctx, state, time);
  drawRoutePreview(ctx, state);
  for (const planet of state.sector.planets) drawPlanet(ctx, state, planet, time);
  drawShip(ctx, state, time);
  drawHeader(ctx, state);
  drawSidePanel(ctx, state);
  drawFeedback(ctx, state);
  if (state.phase === PHASE_BRIEFING) drawBriefing(ctx, state);
  if (state.phase === PHASE_DEBRIEF) drawDebrief(ctx, state);
}
