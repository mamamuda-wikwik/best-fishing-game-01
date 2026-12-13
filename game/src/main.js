import { SPECIES, SPOTS, SHOP, RARITY_COLOR, pickSpecies, rollWeight, priceOf } from './data.js';
import { sfx, setMuted, isMuted } from './audio.js';

const W = 1280, H = 720, SURFACE = 438;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const $ = (id) => document.getElementById(id);
const els = {
  spot: $('hudSpot'), catch: $('hudCatch'), coins: $('hudCoins'), day: $('hudDay'),
  hint: $('hint'), banner: $('banner'), bannerKicker: $('bannerKicker'),
  bannerName: $('bannerName'), bannerMeta: $('bannerMeta'),
  title: $('titlePanel'), log: $('logPanel'), end: $('endPanel'),
  logBody: $('logBody'), logTotal: $('logTotal'), logSub: $('logSub'),
  shopList: $('shopList'), bestLine: $('bestLine'),
  endSub: $('endSub'), endBody: $('endBody'),
};

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
let seed = Number(params.get('seed') || 7) >>> 0;
function rng() {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const rand = (a, b) => a + rng() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

const G = {
  state: 'title', // title aim charging flying waiting bite reeling caught message
  t: 0, spotIdx: 0, dayProgress: 0.08, paused: false,
  aimAngle: -0.72, power: 0, powerDir: 1, holding: false,
  bobber: { x: 0, y: 0, vx: 0, vy: 0, dip: 0 },
  hook: { x: 0, y: 0 },
  target: null, biteAt: 0, biteEnds: 0, nibbleAt: 0,
  tension: 0, distance: 100, danger: 0, slack: 0, surge: 0,
  catches: [], coins: 0, levels: { bait: 0, rod: 0, line: 0, coffee: 0 },
  fish: [], particles: [], rings: [], floaters: [],
  message: '', messageUntil: 0, caughtFish: null, caughtAt: 0,
  best: Number(localStorage.getItem('tideglass-best') || 0),
};
const spot = () => SPOTS[G.spotIdx];
const rodBase = { x: 302, y: 332 };
function rodTip() {
  const bend = G.state === 'reeling' ? G.tension / 100 * 0.34
    : (G.state === 'waiting' || G.state === 'bite') ? 0.1 : 0.03;
  const a = G.aimAngle + bend;
  return { x: rodBase.x + Math.cos(a) * 225, y: rodBase.y + Math.sin(a) * 225 };
}

function spawnFish() {
  G.fish = [];
  for (let i = 0; i < 10; i++) {
    const s = pickSpecies(rng, spot(), G.levels.bait);
    G.fish.push({
      species: s, x: rand(470, 1240), y: SURFACE + 34 + s.depth * 205 + rand(-16, 16),
      dir: rng() < 0.5 ? -1 : 1, speed: rand(14, 34) * (1.25 - s.size * 0.25),
      phase: rand(0, Math.PI * 2), hero: false,
    });
  }
}

function clockText() {
  const mins = 9 * 60 + G.dayProgress * 10 * 60;
  const h = Math.floor(mins / 60), m = Math.floor(mins % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function syncHud() {
  els.spot.textContent = spot().name;
  els.catch.textContent = String(G.catches.length);
  els.coins.textContent = String(G.coins);
  els.day.textContent = clockText();
  const hints = {
    title: 'A quiet pier, clear water, and ten hours of daylight.',
    aim: '<b>Mouse / ← →</b> aim &nbsp;·&nbsp; <b>hold Space</b> to charge the cast &nbsp;·&nbsp; <b>1 2 3</b> spots &nbsp;·&nbsp; <b>L</b> logbook &nbsp;·&nbsp; <b>B</b> shop',
    charging: 'Release to cast — fuller meter, farther splash.',
    flying: '…',
    waiting: 'Watch the bobber. Strike with <b>Space / click</b> when <b>!</b> flashes.',
    bite: '<b>STRIKE NOW!</b>',
    reeling: '<b>Hold</b> to reel, <b>release</b> to ease off — keep tension in the green.',
    caught: 'Counted, weighed, priced. Lovely.',
    message: G.message,
  };
  els.hint.innerHTML = G.paused ? '<b>Paused</b> — press P to resume' : (hints[G.state] || '');
}

function floater(text, x, y, color = '#ffd166') {
  G.floaters.push({ text, x, y, color, born: G.t });
}
function splash(x, y, n = 22, power = 1) {
  for (let i = 0; i < n; i++) {
    G.particles.push({
      x, y, vx: rand(-70, 70) * power, vy: rand(-190, -40) * power,
      r: rand(1.6, 4.2), born: G.t, life: rand(0.4, 0.85),
    });
  }
  G.rings.push({ x, y: SURFACE + 3, born: G.t });
}

function showBanner(kicker, name, meta) {
  els.bannerKicker.textContent = kicker;
  els.bannerName.textContent = name;
  els.bannerMeta.innerHTML = meta;
  els.banner.classList.add('show');
}
function hideBanner() { els.banner.classList.remove('show'); }

function startDay() {
  G.catches = []; G.coins = 0; G.dayProgress = 0.02;
  G.levels = { bait: 0, rod: 0, line: 0, coffee: 0 };
  G.state = 'aim'; G.paused = false;
  els.title.classList.remove('show'); els.log.classList.remove('show'); els.end.classList.remove('show');
  hideBanner(); spawnFish(); syncHud();
}

function cast() {
  const tip = rodTip();
  const dist = lerp(150, 790, G.power);
  G.bobber = { x: tip.x, y: tip.y, vx: 0, vy: 0, dip: 0 };
  G.castTargetX = clamp(rodBase.x + 130 + dist, 500, 1215);
  G.castFrom = { ...tip };
  G.castAt = G.t;
  G.castDur = 0.55 + G.power * 0.45;
  G.state = 'flying';
  sfx.cast(); syncHud();
}

function landBobber() {
  G.bobber.x = G.castTargetX; G.bobber.y = SURFACE;
  G.hook = { x: G.bobber.x, y: SURFACE + 92 };
  splash(G.bobber.x, SURFACE, 26, 1);
  sfx.splash();
  const species = pickSpecies(rng, spot(), G.levels.bait);
  const kg = rollWeight(rng, species);
  G.target = {
    species, kg, value: priceOf(species, kg),
    x: clamp(G.bobber.x + rand(150, 260) * (rng() < 0.5 ? -1 : 1), 500, 1230),
    y: G.hook.y + rand(-8, 26), dir: 1, phase: rand(0, 6), hero: true,
  };
  G.biteAt = G.t + rand(2.6, 5.2) / (1 + G.levels.bait * 0.22);
  G.nibbleAt = G.t + rand(0.9, 1.6);
  G.state = 'waiting';
  syncHud();
}

function strike() {
  if (G.state !== 'bite') return;
  G.state = 'reeling';
  G.tension = 46; G.distance = 100; G.danger = 0; G.slack = 0;
  splash(G.bobber.x, SURFACE, 30, 1.25);
  sfx.strike(); syncHud();
}

function loseFish(kind) {
  G.state = 'message';
  G.message = kind === 'snap'
    ? 'The line snapped! Ease off when tension runs red.'
    : 'It slipped the hook… keep some tension on.';
  G.messageUntil = G.t + 2.1;
  if (kind === 'snap') sfx.snap(); else sfx.escape();
  splash(G.bobber.x, SURFACE, 18, 0.9);
  G.target = null;
  syncHud();
}

function landCatch() {
  const { species, kg, value } = G.target;
  G.catches.push({ species, kg, value });
  G.coins += value;
  G.caughtFish = G.target;
  G.caughtAt = G.t;
  G.caughtFromX = G.bobber.x;
  G.state = 'caught';
  showBanner(
    `CATCH #${G.catches.length} COUNTED · ${species.rarity.toUpperCase()}`,
    species.name,
    `${kg.toFixed(2)} kg &nbsp;·&nbsp; worth <b>${value} coins</b> &nbsp;·&nbsp; day total <b>${G.coins}</b>`,
  );
  splash(G.bobber.x, SURFACE, 42, 1.5);
  sfx.catchJingle(species.rarity === 'legendary' || species.rarity === 'rare');
  setTimeout(() => sfx.coin(), 420);
  syncHud();
}

function endDay() {
  G.state = 'title';
  const worth = G.catches.reduce((a, c) => a + c.value, 0);
  if (worth > G.best) {
    G.best = worth;
    localStorage.setItem('tideglass-best', String(worth));
  }
  const biggest = [...G.catches].sort((a, b) => b.kg - a.kg)[0];
  els.endSub.innerHTML = G.catches.length
    ? `You counted <b>${G.catches.length} catch${G.catches.length === 1 ? '' : 'es'}</b> worth <b>${worth} coins</b>.` +
      (biggest ? ` Biggest: ${biggest.species.name}, ${biggest.kg.toFixed(2)} kg.` : '') +
      ` Best day on record: <b>${G.best} coins</b>.`
    : 'An empty bucket, but the sunset was worth the walk. Best day: <b>' + G.best + ' coins</b>.';
  els.endBody.innerHTML = logTableHtml();
  els.end.classList.add('show');
  syncHud();
}

function logTableHtml() {
  if (!G.catches.length) return '<p class="sub">No catches yet — the logbook page is blank and hopeful.</p>';
  const rows = G.catches.map((c, i) =>
    `<tr><td>${i + 1}</td><td><span class="dot" style="background:${c.species.body}"></span>${c.species.name}` +
    ` <span class="rare" style="color:${RARITY_COLOR[c.species.rarity]}">${c.species.rarity}</span></td>` +
    `<td class="r">${c.kg.toFixed(2)} kg</td><td class="r"><b>${c.value}</b></td></tr>`).join('');
  return `<table><thead><tr><th>#</th><th>Species</th><th class="r">Weight</th><th class="r">Value</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function renderLog() {
  const worth = G.catches.reduce((a, c) => a + c.value, 0);
  els.logBody.innerHTML = G.catches.length
    ? G.catches.map((c, i) =>
      `<tr><td>${i + 1}</td><td><span class="dot" style="background:${c.species.body}"></span>${c.species.name}` +
      ` <span class="rare" style="color:${RARITY_COLOR[c.species.rarity]}">${c.species.rarity}</span></td>` +
      `<td class="r">${c.kg.toFixed(2)} kg</td><td class="r"><b>${c.value}</b></td></tr>`).join('')
    : '<tr><td colspan="4" style="color:#bfe6fa">Nothing counted yet. Cast first, brag later.</td></tr>';
  els.logTotal.textContent = `${worth} coins · ${G.catches.length} caught`;
  els.logSub.textContent = `What the day was worth at ${spot().name} — spend coins, keep fishing till dusk (${clockText()} now).`;
  els.shopList.innerHTML = SHOP.map((item) => {
    const lvl = G.levels[item.id];
    const maxed = lvl >= item.max;
    const afford = G.coins >= item.price;
    return `<div class="shop-item"><div><div class="t">${item.name}` +
      (item.id !== 'coffee' ? ` <span style="color:#8fd8ff">${'●'.repeat(lvl)}${'○'.repeat(item.max - lvl)}</span>` : '') +
      `</div><div class="d">${item.desc}</div></div>` +
      `<button class="buy" data-buy="${item.id}" ${maxed || !afford ? 'disabled' : ''}>` +
      `${maxed ? 'Maxed' : item.price + ' coins'}</button></div>`;
  }).join('');
  els.shopList.querySelectorAll('[data-buy]').forEach((btn) => {
    btn.addEventListener('click', () => buy(btn.dataset.buy));
  });
}

function buy(id) {
  const item = SHOP.find((s) => s.id === id);
  if (!item || G.coins < item.price || G.levels[id] >= item.max) { sfx.denied(); return; }
  G.coins -= item.price;
  G.levels[id] += 1;
  if (id === 'coffee') G.dayProgress = Math.max(0.02, G.dayProgress - 0.2);
  sfx.buy();
  renderLog(); syncHud();
}

function openLog() {
  if (G.state === 'title' && !els.end.classList.contains('show')) return;
  renderLog();
  els.end.classList.remove('show');
  els.log.classList.add('show');
}
function closePanels() {
  els.log.classList.remove('show'); els.end.classList.remove('show');
  if (G.state === 'title' && G.dayProgress >= 1) startDay();
  else if (G.state === 'title') { els.title.classList.add('show'); }
}

// ---------- update ----------
function update(dt) {
  if (G.paused) return;
  G.t += dt;
  const inDay = !['title'].includes(G.state) && !shot;
  if (inDay && G.dayProgress < 1) {
    G.dayProgress = Math.min(1, G.dayProgress + dt / 240);
    if (G.dayProgress >= 1 && ['aim', 'message'].includes(G.state)) endDay();
    syncHud();
  }

  for (const f of G.fish) {
    f.x += f.dir * f.speed * dt;
    f.phase += dt * (2.2 + f.speed * 0.05);
    if (f.x > 1265) f.dir = -1;
    if (f.x < 455) f.dir = 1;
  }
  G.particles = G.particles.filter((p) => G.t - p.born < p.life);
  for (const p of G.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 520 * dt; }
  G.rings = G.rings.filter((r) => G.t - r.born < 1.1);
  G.floaters = G.floaters.filter((f) => G.t - f.born < 1.8);

  if (G.state === 'charging') {
    G.power += G.powerDir * dt * 0.85;
    if (G.power >= 1) { G.power = 1; G.powerDir = -1; }
    if (G.power <= 0) { G.power = 0; G.powerDir = 1; }
  } else if (G.state === 'flying') {
    const k = clamp((G.t - G.castAt) / G.castDur, 0, 1);
    G.bobber.x = lerp(G.castFrom.x, G.castTargetX, k);
    G.bobber.y = lerp(G.castFrom.y, SURFACE, k) - Math.sin(k * Math.PI) * (120 + G.power * 90);
    if (k >= 1) landBobber();
  } else if (G.state === 'waiting' && G.target) {
    const f = G.target;
    const tx = G.hook.x - 34, ty = G.hook.y + 4;
    f.dir = tx >= f.x ? 1 : -1;
    f.x += clamp(tx - f.x, -1, 1) * Math.min(Math.abs(tx - f.x), 95 * dt);
    f.y += clamp(ty - f.y, -1, 1) * Math.min(Math.abs(ty - f.y), 60 * dt);
    f.phase += dt * 5;
    if (G.t >= G.nibbleAt && G.t < G.biteAt - 0.4) {
      G.bobber.dip = 7; G.nibbleAt = G.t + rand(0.7, 1.3); sfx.plip();
    }
    G.bobber.dip = Math.max(0, G.bobber.dip - dt * 26);
    if (G.t >= G.biteAt) {
      G.state = 'bite'; G.biteEnds = G.t + 0.95; G.bobber.dip = 16;
      sfx.plip(); splash(G.bobber.x, SURFACE, 12, 0.7); syncHud();
    }
  } else if (G.state === 'bite') {
    G.bobber.dip = 14 + Math.sin(G.t * 30) * 3;
    if (G.t > G.biteEnds) loseFish('escape');
  } else if (G.state === 'reeling' && G.target) {
    const f = G.target;
    G.surge = Math.max(0, Math.sin(G.t * 1.7 + f.phase)) ** 2;
    const pull = f.species.pull * (0.55 + G.surge * 0.9);
    if (G.holding) {
      G.tension += (26 + pull * 46 - G.levels.rod * 5) * dt;
      const gain = (13 + G.levels.rod * 3.2) * (G.tension > 78 ? 0.45 : 1);
      G.distance -= gain * dt;
      if (Math.random() < dt * 14) sfx.reel();
    } else {
      G.tension -= 42 * dt;
      G.distance += pull * 7.5 * dt;
    }
    G.tension = clamp(G.tension, 0, 112);
    G.distance = clamp(G.distance, 0, 118);
    const snapAt = 96 + G.levels.line * 5;
    G.danger = G.tension > snapAt ? G.danger + dt : Math.max(0, G.danger - dt * 2);
    G.slack = G.tension < 12 ? G.slack + dt : Math.max(0, G.slack - dt * 2);
    const k = 1 - G.distance / 100;
    f.x = lerp(G.hook.x, 468, clamp(k, 0, 1)) + Math.sin(G.t * 6) * 7;
    f.y = lerp(G.hook.y, SURFACE + 42, clamp(k, 0, 1)) + Math.cos(G.t * 7.3) * 6;
    f.dir = -1; f.phase += dt * 11;
    G.bobber.x = f.x + 40; G.bobber.y = SURFACE;
    if (Math.random() < dt * 5) splash(f.x, SURFACE, 5, 0.55);
    if (G.danger > 0.55) loseFish('snap');
    else if (G.slack > 1.5 || G.distance >= 118) loseFish('escape');
    else if (G.distance <= 0) landCatch();
  } else if (G.state === 'caught') {
    if (G.t - G.caughtAt > 2.6 && !shot) {
      hideBanner(); G.target = null; G.caughtFish = null;
      G.state = G.dayProgress >= 1 ? 'aim' : 'aim';
      if (G.dayProgress >= 1) endDay(); else syncHud();
    }
  } else if (G.state === 'message') {
    if (G.t > G.messageUntil && !shot) {
      G.state = 'aim';
      if (G.dayProgress >= 1) endDay(); else syncHud();
    }
  }
}

// ---------- drawing ----------
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
function grad(x0, y0, x1, y1, stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}

function drawSky() {
  const p = G.dayProgress;
  const dusk = clamp((p - 0.72) / 0.28, 0, 1);
  ctx.fillStyle = grad(0, 0, 0, SURFACE, [
    [0, spot().sky[0]], [0.55, spot().sky[1]], [1, dusk > 0.4 ? '#f9c784' : spot().sky[2]],
  ]);
  ctx.fillRect(0, 0, W, SURFACE + 2);
  // sun on its arc
  const sx = lerp(180, 1120, p), sy = 330 - Math.sin(p * Math.PI) * 235;
  const glow = ctx.createRadialGradient(sx, sy, 8, sx, sy, 150);
  glow.addColorStop(0, 'rgba(255,236,170,.95)');
  glow.addColorStop(0.25, 'rgba(255,214,120,.55)');
  glow.addColorStop(1, 'rgba(255,214,120,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sx - 160, sy - 160, 320, 320);
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath(); ctx.arc(sx, sy, 34, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.arc(sx, sy, 27, 0, Math.PI * 2); ctx.fill();
  // clouds
  ctx.fillStyle = 'rgba(255,255,255,.88)';
  const clouds = [[150, 92, 1], [520, 64, 0.75], [860, 118, 1.15], [1140, 70, 0.8], [680, 168, 0.55]];
  for (const [cx, cy, s] of clouds) {
    const x = ((cx + G.t * 6 * s) % (W + 260)) - 130;
    ctx.beginPath();
    ctx.ellipse(x, cy, 62 * s, 20 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(x - 38 * s, cy + 7 * s, 40 * s, 15 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 42 * s, cy + 6 * s, 44 * s, 16 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // distant headland + lighthouse
  ctx.fillStyle = 'rgba(84,128,128,.55)';
  ctx.beginPath();
  ctx.moveTo(760, SURFACE); ctx.quadraticCurveTo(950, 352, 1105, 398);
  ctx.quadraticCurveTo(1200, 420, 1280, 408); ctx.lineTo(1280, SURFACE); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(50,88,118,.65)';
  ctx.beginPath();
  ctx.moveTo(0, SURFACE); ctx.quadraticCurveTo(150, 384, 330, 420);
  ctx.lineTo(430, SURFACE); ctx.closePath(); ctx.fill();
  const lx = 1086, ly = 426;
  ctx.fillStyle = '#f4f1e8'; ctx.fillRect(lx - 9, ly - 64, 18, 64);
  ctx.fillStyle = '#d9534f'; ctx.fillRect(lx - 9, ly - 52, 18, 11); ctx.fillRect(lx - 9, ly - 30, 18, 11);
  ctx.fillStyle = '#33424f'; ctx.fillRect(lx - 11, ly - 74, 22, 11);
  ctx.fillStyle = '#ffe9a3'; ctx.fillRect(lx - 6, ly - 71, 12, 6);
  // gulls
  ctx.strokeStyle = 'rgba(40,70,95,.75)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const gx = ((i * 263 + G.t * (14 + i * 3)) % (W + 120)) - 60;
    const gy = 120 + i * 34 + Math.sin(G.t * 1.4 + i * 2) * 9;
    const flap = Math.sin(G.t * 6 + i * 1.7) * 6;
    ctx.beginPath();
    ctx.moveTo(gx - 13, gy + flap); ctx.quadraticCurveTo(gx - 4, gy - 4, gx, gy);
    ctx.quadraticCurveTo(gx + 4, gy - 4, gx + 13, gy + flap);
    ctx.stroke();
  }
}

function drawWater() {
  ctx.fillStyle = grad(0, SURFACE, 0, H, [
    [0, spot().water[0]], [0.45, spot().water[1]], [1, spot().water[2]],
  ]);
  ctx.fillRect(0, SURFACE, W, H - SURFACE);
  // god rays
  ctx.save();
  ctx.globalAlpha = 0.1;
  ctx.fillStyle = '#dff6ff';
  for (let i = 0; i < 6; i++) {
    const x = 520 + i * 130 + Math.sin(G.t * 0.4 + i) * 18;
    ctx.beginPath();
    ctx.moveTo(x, SURFACE); ctx.lineTo(x + 46, SURFACE);
    ctx.lineTo(x + 120, H); ctx.lineTo(x + 30, H); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // sand + rocks + coral + weed
  ctx.fillStyle = spot().sand;
  ctx.beginPath();
  ctx.moveTo(0, H); ctx.lineTo(0, 692);
  for (let x = 0; x <= W; x += 80) ctx.quadraticCurveTo(x + 40, 678 + Math.sin(x * 0.02) * 7, x + 80, 690);
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(90,80,70,.55)';
  for (const [x, y, r] of [[560, 694, 26], [820, 700, 34], [1090, 692, 24], [700, 706, 18]]) {
    ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.45, 0, 0, Math.PI * 2); ctx.fill();
  }
  const weedColors = ['#2e8b6e', '#37a37c', '#22755e'];
  for (let i = 0; i < 16; i++) {
    const x = 480 + i * 52 + ((i * 37) % 23);
    const hgt = 44 + ((i * 29) % 46);
    ctx.strokeStyle = weedColors[i % 3]; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, 700);
    ctx.quadraticCurveTo(x + Math.sin(G.t * 1.3 + i) * 10, 700 - hgt * 0.6,
      x + Math.sin(G.t * 1.3 + i + 0.7) * 16, 700 - hgt);
    ctx.stroke();
  }
  if (G.spotIdx === 1) {
    for (const [x, c] of [[620, '#ff8fa3'], [760, '#ffb26b'], [980, '#ff8fa3'], [1140, '#c39bff']]) {
      ctx.strokeStyle = c; ctx.lineWidth = 7; ctx.lineCap = 'round';
      for (const dx of [-16, 0, 16]) {
        ctx.beginPath(); ctx.moveTo(x, 698);
        ctx.quadraticCurveTo(x + dx * 0.4, 664, x + dx, 640 + Math.abs(dx)); ctx.stroke();
      }
    }
  }
  // bubbles
  ctx.fillStyle = 'rgba(220,245,255,.5)';
  for (let i = 0; i < 26; i++) {
    const x = 470 + ((i * 173) % 790);
    const y = H - ((G.t * (14 + (i % 5) * 5) + i * 61) % 250);
    ctx.beginPath(); ctx.arc(x + Math.sin(G.t * 2 + i) * 4, y, 1.6 + (i % 3), 0, Math.PI * 2); ctx.fill();
  }
  // surface waves + sparkle
  ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 2.6;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 8) {
    const y = SURFACE + Math.sin(x * 0.045 + G.t * 2.4) * 2.6 + Math.sin(x * 0.013 - G.t * 1.3) * 2;
    if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,244,200,.45)';
  for (let i = 0; i < 18; i++) {
    const x = 450 + ((i * 211 + Math.floor(G.t * 2) * 37) % 810);
    const y = SURFACE + 6 + ((i * 53) % 44);
    ctx.fillRect(x, y, 8 + (i % 4) * 4, 2);
  }
  // depth ticks
  ctx.fillStyle = 'rgba(220,245,255,.55)';
  ctx.font = '600 12px system-ui, sans-serif'; ctx.textAlign = 'left';
  for (const [label, y] of [['2 m', SURFACE + 72], ['5 m', SURFACE + 150], ['9 m', SURFACE + 224]]) {
    ctx.fillRect(1246, y, 18, 1.6);
    ctx.fillText(label, 1206, y + 4);
  }
}

function drawFish(f, alpha = 1, scaleBoost = 1) {
  const s = f.species;
  const len = 74 * s.size * scaleBoost;
  const wag = Math.sin(f.phase) * 0.32;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(f.x, f.y);
  ctx.scale(f.dir, 1);
  if (s.glow) {
    const g = ctx.createRadialGradient(0, 0, 4, 0, 0, len * 0.95);
    g.addColorStop(0, 'rgba(220,210,255,.55)'); g.addColorStop(1, 'rgba(220,210,255,0)');
    ctx.fillStyle = g; ctx.fillRect(-len, -len * 0.7, len * 2, len * 1.4);
  }
  if (s.eel) {
    ctx.strokeStyle = s.body; ctx.lineWidth = len * 0.17; ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i <= 10; i++) {
      const x = len * 0.5 - (i / 10) * len * 1.25;
      const y = Math.sin(f.phase + i * 0.85) * len * 0.13;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.fillStyle = s.body;
    ctx.beginPath(); ctx.ellipse(len * 0.52, Math.sin(f.phase) * len * 0.13, len * 0.17, len * 0.12, 0, 0, Math.PI * 2); ctx.fill();
  } else {
    // tail
    ctx.save();
    ctx.translate(-len * 0.42, 0); ctx.rotate(wag);
    ctx.fillStyle = s.fin;
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(-len * 0.34, -len * 0.26);
    ctx.quadraticCurveTo(-len * 0.2, 0, -len * 0.34, len * 0.26);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    // body
    const bodyPath = new Path2D();
    bodyPath.moveTo(len * 0.52, 0);
    bodyPath.quadraticCurveTo(len * 0.18, -len * 0.3, -len * 0.34, -len * 0.1);
    bodyPath.quadraticCurveTo(-len * 0.46, 0, -len * 0.34, len * 0.1);
    bodyPath.quadraticCurveTo(len * 0.18, len * 0.3, len * 0.52, 0);
    ctx.fillStyle = grad(0, -len * 0.3, 0, len * 0.3, [[0, s.body], [0.62, s.body], [1, s.belly]]);
    ctx.fill(bodyPath);
    ctx.save(); ctx.clip(bodyPath);
    if (s.pattern === 'stripes') {
      ctx.strokeStyle = s.fin; ctx.lineWidth = len * 0.055; ctx.globalAlpha = alpha * 0.75;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(len * (0.28 - i * 0.17), -len * 0.3);
        ctx.quadraticCurveTo(len * (0.2 - i * 0.17), 0, len * (0.28 - i * 0.17), len * 0.3);
        ctx.stroke();
      }
    } else if (s.pattern === 'bands') {
      ctx.fillStyle = s.fin; ctx.globalAlpha = alpha * 0.55;
      for (let i = 0; i < 3; i++) ctx.fillRect(len * (0.16 - i * 0.2), -len * 0.3, len * 0.09, len * 0.6);
    } else if (s.pattern === 'spots') {
      ctx.fillStyle = s.fin; ctx.globalAlpha = alpha * 0.6;
      for (let i = 0; i < 7; i++) {
        const x = len * (0.3 - (i % 4) * 0.18), y = len * (((i * 37) % 30) / 100 - 0.15);
        ctx.beginPath(); ctx.arc(x, y, len * 0.055, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
    ctx.globalAlpha = alpha;
    // dorsal + pectoral fins
    ctx.fillStyle = s.fin;
    ctx.beginPath();
    ctx.moveTo(-len * 0.05, -len * 0.24);
    ctx.quadraticCurveTo(len * 0.08, -len * 0.44, len * 0.24, -len * 0.2);
    ctx.quadraticCurveTo(len * 0.08, -len * 0.16, -len * 0.05, -len * 0.24);
    ctx.fill();
    ctx.save(); ctx.translate(len * 0.12, len * 0.1); ctx.rotate(0.7 + wag * 0.5);
    ctx.beginPath(); ctx.ellipse(0, len * 0.1, len * 0.07, len * 0.15, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    if (s.bill) {
      ctx.strokeStyle = s.fin; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(len * 0.5, -2); ctx.lineTo(len * 0.95, -len * 0.06); ctx.stroke();
    }
  }
  // eye + mouth
  ctx.fillStyle = '#10222e';
  ctx.beginPath(); ctx.arc(len * 0.36, -len * 0.07, Math.max(2.6, len * 0.045), 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(len * 0.375, -len * 0.085, Math.max(1, len * 0.016), 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(16,34,46,.65)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(len * 0.46, len * 0.03, len * 0.055, 0.4, 2.4); ctx.stroke();
  ctx.restore();
}

function drawPier() {
  const deckY = 402;
  // posts
  ctx.fillStyle = '#5d4630';
  for (const x of [36, 150, 264, 392]) ctx.fillRect(x, deckY, 17, 250);
  ctx.fillStyle = 'rgba(0,0,0,.18)';
  for (const x of [36, 150, 264, 392]) ctx.fillRect(x + 11, deckY, 6, 250);
  // cross braces
  ctx.strokeStyle = '#4c3826'; ctx.lineWidth = 9;
  ctx.beginPath(); ctx.moveTo(44, 520); ctx.lineTo(400, 640); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(44, 640); ctx.lineTo(400, 520); ctx.stroke();
  // deck planks
  for (let i = 0; i < 9; i++) {
    ctx.fillStyle = i % 2 ? '#8a6844' : '#966f47';
    ctx.fillRect(i * 52, deckY - 14, 50, 16);
  }
  ctx.fillStyle = '#6e5233'; ctx.fillRect(0, deckY + 2, 446, 10);
  ctx.strokeStyle = 'rgba(60,40,20,.5)'; ctx.lineWidth = 1.6;
  for (let i = 0; i <= 9; i++) { ctx.beginPath(); ctx.moveTo(i * 52, deckY - 14); ctx.lineTo(i * 52, deckY + 2); ctx.stroke(); }
  // railing behind
  ctx.strokeStyle = '#7a5a38'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(6, 330); ctx.lineTo(196, 330); ctx.stroke();
  for (const x of [14, 76, 138, 190]) { ctx.beginPath(); ctx.moveTo(x, 330); ctx.lineTo(x, deckY - 12); ctx.stroke(); }
  // sign
  ctx.fillStyle = '#4c3826'; ctx.fillRect(52, 268, 8, 66);
  ctx.fillStyle = '#f7ead2'; rr(8, 232, 150, 40, 8); ctx.fill();
  ctx.strokeStyle = '#8a6844'; ctx.lineWidth = 2.4; rr(8, 232, 150, 40, 8); ctx.stroke();
  ctx.fillStyle = '#5d4630'; ctx.font = '800 16px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('TIDEGLASS PIER', 83, 258);
  // lantern post
  ctx.fillStyle = '#3d4a54'; ctx.fillRect(424, 292, 7, 98);
  const lampGlow = ctx.createRadialGradient(428, 284, 2, 428, 284, 52);
  lampGlow.addColorStop(0, 'rgba(255,220,140,.9)'); lampGlow.addColorStop(1, 'rgba(255,220,140,0)');
  ctx.fillStyle = lampGlow; ctx.fillRect(372, 228, 112, 112);
  ctx.fillStyle = '#2e3a42'; rr(414, 266, 28, 34, 5); ctx.fill();
  ctx.fillStyle = '#ffe1a0'; rr(419, 271, 18, 24, 3); ctx.fill();
  // crate + bucket with tails
  ctx.fillStyle = '#a87c4f'; ctx.fillRect(96, 356, 56, 34);
  ctx.strokeStyle = '#7a5a38'; ctx.lineWidth = 3; ctx.strokeRect(96, 356, 56, 34);
  ctx.beginPath(); ctx.moveTo(96, 356); ctx.lineTo(152, 390); ctx.moveTo(152, 356); ctx.lineTo(96, 390); ctx.stroke();
  ctx.fillStyle = '#b8452f';
  ctx.beginPath(); ctx.moveTo(196, 356); ctx.lineTo(238, 356); ctx.lineTo(232, 392); ctx.lineTo(202, 392); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#d95f43'; ctx.fillRect(194, 350, 46, 9);
  if (G.catches.length) {
    ctx.fillStyle = G.catches[G.catches.length - 1].species.fin;
    ctx.save(); ctx.translate(217, 348); ctx.rotate(-0.5 + Math.sin(G.t * 7) * 0.14);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-13, -19); ctx.lineTo(4, -15); ctx.lineTo(13, -21); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  // coiled rope
  ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = 4;
  for (const r of [15, 10, 5]) { ctx.beginPath(); ctx.ellipse(372, 390, r + 6, r * 0.45 + 3, 0, 0, Math.PI * 2); ctx.stroke(); }
}

function drawFisher() {
  const bob = Math.sin(G.t * 1.8) * 1.6;
  const x = 268, feet = 390;
  ctx.save(); ctx.translate(0, bob * 0.3);
  // legs + boots
  ctx.strokeStyle = '#33475b'; ctx.lineWidth = 15; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x - 4, 336); ctx.lineTo(x - 12, feet - 6); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 8, 336); ctx.lineTo(x + 20, feet - 6); ctx.stroke();
  ctx.fillStyle = '#24313d';
  rr(x - 26, feet - 8, 28, 10, 4); ctx.fill();
  rr(x + 10, feet - 8, 28, 10, 4); ctx.fill();
  // coat
  ctx.fillStyle = grad(x - 26, 258, x + 30, 350, [[0, '#1f7a8c'], [1, '#155e6e']]);
  ctx.beginPath();
  ctx.moveTo(x - 24, 346); ctx.quadraticCurveTo(x - 30, 284, x - 14, 262);
  ctx.quadraticCurveTo(x + 4, 250, x + 20, 262);
  ctx.quadraticCurveTo(x + 32, 300, x + 26, 346); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd166'; ctx.fillRect(x - 24, 330, 50, 7);
  // scarf
  ctx.fillStyle = '#e4572e';
  rr(x - 15, 252, 38, 13, 6); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x - 12, 262); ctx.lineTo(x - 26, 296); ctx.lineTo(x - 8, 298); ctx.lineTo(x - 2, 264); ctx.closePath(); ctx.fill();
  // head + straw hat
  ctx.fillStyle = '#f2c29b';
  ctx.beginPath(); ctx.arc(x + 3, 238, 19, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#5b3a29';
  ctx.beginPath(); ctx.arc(x + 12, 236, 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#8a5a3b'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x + 11, 244, 6, 0.3, 1.9); ctx.stroke();
  ctx.fillStyle = 'rgba(244,140,110,.55)';
  ctx.beginPath(); ctx.arc(x + 16, 243, 4.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e9c46a';
  ctx.beginPath(); ctx.ellipse(x + 2, 224, 36, 9, -0.06, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(x + 2, 218, 20, 13, 0, Math.PI, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e4572e'; ctx.fillRect(x - 18, 218, 40, 6);
  // arms to rod
  ctx.strokeStyle = '#1a6a7a'; ctx.lineWidth = 13;
  ctx.beginPath(); ctx.moveTo(x + 14, 278); ctx.quadraticCurveTo(x + 34, 306, rodBase.x - 6, rodBase.y + 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 6, 292); ctx.quadraticCurveTo(x + 22, 318, rodBase.x - 26, rodBase.y + 14); ctx.stroke();
  ctx.fillStyle = '#f2c29b';
  ctx.beginPath(); ctx.arc(rodBase.x - 6, rodBase.y + 2, 7, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(rodBase.x - 26, rodBase.y + 14, 7, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawRodAndLine() {
  const tip = rodTip();
  const butt = { x: rodBase.x - 34, y: rodBase.y + 20 };
  ctx.strokeStyle = '#7a4a26'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(butt.x, butt.y); ctx.lineTo(rodBase.x, rodBase.y); ctx.stroke();
  ctx.strokeStyle = '#a9713d'; ctx.lineWidth = 4.4;
  ctx.beginPath();
  ctx.moveTo(rodBase.x, rodBase.y);
  ctx.quadraticCurveTo((rodBase.x + tip.x) / 2, (rodBase.y + tip.y) / 2 - 8, tip.x, tip.y);
  ctx.stroke();
  // reel
  ctx.fillStyle = '#33424f';
  ctx.beginPath(); ctx.arc(rodBase.x - 12, rodBase.y + 16, 10, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.arc(rodBase.x - 12, rodBase.y + 16, 4, 0, Math.PI * 2); ctx.fill();
  // guides
  ctx.strokeStyle = 'rgba(240,248,255,.8)'; ctx.lineWidth = 1.6;
  for (const k of [0.35, 0.6, 0.85]) {
    const gx = lerp(rodBase.x, tip.x, k), gy = lerp(rodBase.y, tip.y, k) - Math.sin(k * Math.PI) * 6;
    ctx.beginPath(); ctx.arc(gx, gy + 4, 3.4, 0, Math.PI * 2); ctx.stroke();
  }

  const active = ['flying', 'waiting', 'bite', 'reeling', 'caught'].includes(G.state);
  if (!active) {
    // dangling lure
    const lx = tip.x + Math.sin(G.t * 2) * 5, ly = tip.y + 44;
    ctx.strokeStyle = 'rgba(245,252,255,.85)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(tip.x, tip.y); ctx.lineTo(lx, ly); ctx.stroke();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.ellipse(lx, ly + 7, 5, 9, 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e4572e';
    ctx.beginPath(); ctx.arc(lx, ly + 1, 4, 0, Math.PI * 2); ctx.fill();
    return;
  }
  // line tip -> bobber (with sag), then bobber -> hook/fish mouth
  const bx = G.bobber.x, by = G.bobber.y + (G.bobber.dip || 0);
  ctx.strokeStyle = 'rgba(245,252,255,.92)'; ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y);
  const sag = G.state === 'reeling' ? 4 : 34;
  ctx.quadraticCurveTo((tip.x + bx) / 2, Math.max(tip.y, by) + sag, bx, by);
  ctx.stroke();
  if (G.state !== 'flying') {
    let hx = G.hook.x, hy = G.hook.y;
    if ((G.state === 'reeling' || G.state === 'caught') && G.target) {
      hx = G.target.x + 34 * G.target.species.size * G.target.dir;
      hy = G.target.y;
    } else if (G.target && (G.state === 'waiting' || G.state === 'bite')) {
      hx = G.hook.x; hy = G.hook.y;
    }
    ctx.strokeStyle = 'rgba(245,252,255,.75)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(hx, hy); ctx.stroke();
    // hook + bait
    ctx.strokeStyle = '#e8f2f8'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(hx, hy + 5, 6, Math.PI * 0.9, Math.PI * 2.15); ctx.stroke();
    ctx.fillStyle = G.levels.bait ? '#b8ff9e' : '#ff9d76';
    ctx.beginPath(); ctx.ellipse(hx - 3, hy - 2, 6, 4, 0.6, 0, Math.PI * 2); ctx.fill();
  }
  // bobber
  if (G.state !== 'caught') {
    ctx.save(); ctx.translate(bx, by); ctx.rotate(Math.sin(G.t * 3) * 0.12);
    ctx.fillStyle = '#f4f1e8';
    ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#d9534f';
    ctx.beginPath(); ctx.arc(0, 0, 10, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillRect(-1.6, -19, 3.2, 11);
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(0, -20, 3.6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  if (G.state === 'bite') {
    const pulse = 1 + Math.sin(G.t * 16) * 0.12;
    ctx.save(); ctx.translate(bx, by - 62); ctx.scale(pulse, pulse);
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(0, 0, 24, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#b96f1e'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#43300a'; ctx.font = '900 34px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('!', 0, 2);
    ctx.restore();
  }
}

function drawMeters() {
  if (G.state === 'aim' || G.state === 'charging') {
    // trajectory preview
    const tip = rodTip();
    const power = G.state === 'charging' ? G.power : 0.45;
    const targetX = clamp(rodBase.x + 130 + lerp(150, 790, power), 500, 1215);
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    for (let i = 1; i < 16; i++) {
      const k = i / 16;
      const x = lerp(tip.x, targetX, k);
      const y = lerp(tip.y, SURFACE, k) - Math.sin(k * Math.PI) * (120 + power * 90);
      ctx.globalAlpha = 0.25 + k * 0.6;
      ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(255,209,102,.9)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.ellipse(targetX, SURFACE + 4, 26, 7, 0, 0, Math.PI * 2); ctx.stroke();
  }
  if (G.state === 'charging') {
    const x = 470, y = 84, w = 340, h = 20;
    ctx.fillStyle = 'rgba(6,32,48,.66)'; rr(x - 8, y - 26, w + 16, h + 40, 14); ctx.fill();
    ctx.fillStyle = '#d9f2ff'; ctx.font = '700 13px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('CAST POWER', x, y - 8);
    ctx.fillStyle = 'rgba(255,255,255,.18)'; rr(x, y, w, h, 10); ctx.fill();
    ctx.fillStyle = grad(x, y, x + w, y, [[0, '#7fe0a8'], [0.65, '#ffd166'], [1, '#ff7b54']]);
    rr(x, y, Math.max(14, w * G.power), h, 10); ctx.fill();
  }
  if (G.state === 'reeling' && G.target) {
    const x = 430, y = 78, w = 420;
    ctx.fillStyle = 'rgba(6,32,48,.7)'; rr(x - 12, y - 30, w + 24, 96, 16); ctx.fill();
    ctx.fillStyle = '#d9f2ff'; ctx.font = '700 13px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(`REELING · ${G.target.species.name.toUpperCase()}`, x, y - 10);
    // tension bar with green zone 35-78
    ctx.fillStyle = 'rgba(255,255,255,.16)'; rr(x, y, w, 18, 9); ctx.fill();
    ctx.fillStyle = 'rgba(127,224,168,.85)';
    rr(x + w * 0.35, y, w * 0.43, 18, 6); ctx.fill();
    ctx.fillStyle = 'rgba(255,90,70,.9)';
    rr(x + w * 0.92, y, w * 0.08, 18, 6); ctx.fill();
    const tx = x + w * clamp(G.tension / 112, 0, 1);
    ctx.fillStyle = '#fff'; rr(tx - 4, y - 5, 8, 28, 4); ctx.fill();
    ctx.strokeStyle = '#123a52'; ctx.lineWidth = 2; rr(tx - 4, y - 5, 8, 28, 4); ctx.stroke();
    // distance bar
    ctx.fillStyle = '#d9f2ff'; ctx.font = '600 12px system-ui, sans-serif';
    ctx.fillText('FISH DISTANCE', x, y + 38);
    ctx.fillStyle = 'rgba(255,255,255,.16)'; rr(x, y + 44, w, 10, 5); ctx.fill();
    ctx.fillStyle = '#8fd8ff'; rr(x, y + 44, w * clamp(G.distance / 100, 0, 1), 10, 5); ctx.fill();
    if (G.danger > 0.05) {
      ctx.fillStyle = '#ff8a70'; ctx.font = '800 15px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('LINE STRAINING — RELEASE!', x + w / 2, y + 78);
    } else if (G.slack > 0.4) {
      ctx.fillStyle = '#ffd166'; ctx.font = '800 15px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('TOO SLACK — REEL!', x + w / 2, y + 78);
    }
  }
}

function draw() {
  drawSky();
  drawWater();
  for (const f of G.fish) drawFish(f, 0.82);
  if (G.target && ['waiting', 'bite', 'reeling'].includes(G.state)) drawFish(G.target, 1, 1.12);
  drawPier();
  drawFisher();
  if (G.state === 'caught' && G.caughtFish) {
    const k = clamp((G.t - G.caughtAt) / 1.15, 0, 1);
    const jump = shot ? 0.52 : k;
    const fx = lerp(G.caughtFromX || 812, 520, jump);
    const fy = SURFACE - Math.sin(jump * Math.PI) * 185 - 6;
    const f = { ...G.caughtFish, x: fx, y: fy, dir: -1, phase: G.t * 14 };
    ctx.save();
    ctx.translate(fx, fy); ctx.rotate(-0.5 + jump * 0.9); ctx.translate(-fx, -fy);
    drawFish(f, 1, 1.55);
    ctx.restore();
    G.target = { ...G.caughtFish, x: fx, y: fy, dir: -1 };
    G.bobber.x = fx - 52 * G.caughtFish.species.size;
    G.bobber.y = fy - 6;
  }
  drawRodAndLine();
  // particles + rings + floaters
  for (const r of G.rings) {
    const k = (G.t - r.born) / 1.1;
    ctx.strokeStyle = `rgba(255,255,255,${0.75 * (1 - k)})`; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.ellipse(r.x, r.y, 14 + k * 66, 4 + k * 15, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(235,250,255,.92)';
  for (const p of G.particles) {
    ctx.globalAlpha = 1 - (G.t - p.born) / p.life;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.font = '800 21px system-ui, sans-serif'; ctx.textAlign = 'center';
  for (const f of G.floaters) {
    const k = (G.t - f.born) / 1.8;
    ctx.globalAlpha = 1 - k;
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y - k * 52);
  }
  ctx.globalAlpha = 1;
  drawMeters();
  if (G.paused) {
    ctx.fillStyle = 'rgba(4,24,38,.45)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff'; ctx.font = '900 54px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('PAUSED', W / 2, H / 2);
  }
}

// ---------- input ----------
function press() {
  if (els.log.classList.contains('show') || els.end.classList.contains('show')) return;
  if (G.state === 'title') return;
  if (G.state === 'aim') { G.state = 'charging'; G.power = 0; G.powerDir = 1; G.holding = true; syncHud(); }
  else if (G.state === 'bite') strike();
  else if (G.state === 'reeling') G.holding = true;
}
function release() {
  if (G.state === 'charging') { G.holding = false; cast(); }
  else G.holding = false;
}
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const k = e.key.toLowerCase();
  if (k === ' ' || k === 'arrowup') { e.preventDefault(); press(); }
  else if (k === 'arrowleft') G.aimAngle = clamp(G.aimAngle - 0.07, -1.15, -0.28);
  else if (k === 'arrowright') G.aimAngle = clamp(G.aimAngle + 0.07, -1.15, -0.28);
  else if (k === 'enter' && G.state === 'title' && !els.end.classList.contains('show')) startDay();
  else if (k === 'p') { G.paused = !G.paused; syncHud(); }
  else if (k === 'm') { setMuted(!isMuted()); floater(isMuted() ? 'Muted' : 'Sound on', 640, 130); }
  else if (k === 'r') startDay();
  else if (k === 'l' || k === 'b') {
    if (els.log.classList.contains('show')) closePanels(); else openLog();
  } else if (k === 'escape') closePanels();
  else if (['1', '2', '3'].includes(k) && ['aim', 'title'].includes(G.state)) {
    G.spotIdx = Number(k) - 1;
    spawnFish(); syncHud();
    floater(`${spot().name} — ${spot().note}`, 640, 150, '#bfe6fa');
  }
});
window.addEventListener('keyup', (e) => {
  if (e.key === ' ' || e.key === 'ArrowUp') release();
});
canvas.addEventListener('mousemove', (e) => {
  const rect = canvas.getBoundingClientRect();
  const mx = (e.clientX - rect.left) / rect.width * W;
  const my = (e.clientY - rect.top) / rect.height * H;
  if (G.state === 'aim' || G.state === 'charging') {
    const a = Math.atan2(my - rodBase.y, Math.max(60, mx - rodBase.x));
    G.aimAngle = clamp(a, -1.15, -0.28);
  }
});
canvas.addEventListener('mousedown', press);
window.addEventListener('mouseup', release);
canvas.addEventListener('touchstart', (e) => { e.preventDefault(); press(); }, { passive: false });
canvas.addEventListener('touchend', (e) => { e.preventDefault(); release(); }, { passive: false });

$('startBtn').addEventListener('click', startDay);
$('againBtn').addEventListener('click', startDay);
$('newDayBtn').addEventListener('click', startDay);
$('logClose').addEventListener('click', closePanels);
$('endLogBtn').addEventListener('click', openLog);

// ---------- staged screenshots ----------
function presetCatches() {
  const picks = [
    ['sardine', 0.24], ['mackerel', 0.82], ['perch', 1.24], ['snapper', 2.31],
    ['grouper', 3.94], ['tuna', 5.62], ['koi', 2.86],
  ];
  G.catches = picks.map(([id, kg]) => {
    const species = SPECIES.find((s) => s.id === id);
    return { species, kg, value: priceOf(species, kg) };
  });
  G.coins = G.catches.reduce((a, c) => a + c.value, 0);
}
function stageShot() {
  els.title.style.left = 'auto';
  els.title.style.right = '34px';
  els.title.style.width = '640px';
  els.title.style.transform = 'translateY(-50%)';
  spawnFish();
  if (shot === 'title') {
    G.dayProgress = 0.3; G.state = 'title';
    els.title.classList.add('show');
    els.bestLine.textContent = 'Best day: 486 coins';
  } else if (shot === 'cast') {
    G.dayProgress = 0.34; presetCatches();
    G.catches = G.catches.slice(0, 4);
    G.coins = G.catches.reduce((a, c) => a + c.value, 0);
    G.state = 'waiting';
    G.bobber = { x: 884, y: SURFACE, vx: 0, vy: 0, dip: 5 };
    G.hook = { x: 884, y: SURFACE + 96 };
    const species = SPECIES.find((s) => s.id === 'snapper');
    G.target = { species, kg: 2.31, value: priceOf(species, 2.31), x: 838, y: SURFACE + 104, dir: 1, phase: 1.2, hero: true };
    G.fish = G.fish.filter((f) => Math.abs(f.x - 884) > 200 || f.y > SURFACE + 160);
    G.biteAt = G.t + 999; G.nibbleAt = G.t + 999;
    splash(884, SURFACE, 10, 0.6);
  } else if (shot === 'catch') {
    G.dayProgress = 0.52; presetCatches();
    G.state = 'caught'; G.caughtAt = G.t; G.caughtFromX = 812;
    G.bobber = { x: 812, y: SURFACE, vx: 0, vy: 0, dip: 0 };
    const species = SPECIES.find((s) => s.id === 'koi');
    G.caughtFish = { species, kg: 2.86, value: priceOf(species, 2.86), x: 812, y: SURFACE - 90, dir: -1, phase: 2 };
    G.target = G.caughtFish;
    showBanner('CATCH #7 COUNTED · RARE', 'Golden Koi',
      `2.86 kg &nbsp;·&nbsp; worth <b>${priceOf(species, 2.86)} coins</b> &nbsp;·&nbsp; day total <b>${G.coins}</b>`);
    splash(812, SURFACE, 34, 1.35);
  } else if (shot === 'log') {
    G.dayProgress = 0.78; presetCatches();
    G.levels = { bait: 1, rod: 1, line: 0, coffee: 0 };
    G.state = 'aim';
    G.bobber = { x: 884, y: SURFACE, vx: 0, vy: 0, dip: 0 };
    renderLog();
    els.log.classList.add('show');
  }
  syncHud();
}

if (shot) stageShot();
else {
  els.title.style.left = 'auto';
  els.title.style.right = '34px';
  els.title.style.width = '640px';
  els.title.style.transform = 'translateY(-50%)';
  els.title.classList.add('show');
  els.bestLine.textContent = G.best ? `Best day: ${G.best} coins` : 'Ten hours. Ten species. One pier.';
  spawnFish();
  syncHud();
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
