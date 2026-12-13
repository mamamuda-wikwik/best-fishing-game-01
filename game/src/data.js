// Species table, spots and shop stock for TIDEGLASS.
// weight: [minKg, maxKg]; value: coins per kg; pull: reel fight strength 0..1;
// depth: preferred band 0 (surface) .. 1 (bottom); rarity drives spawn weight.
export const SPECIES = [
  { id: 'sardine',  name: 'Silver Sardine',  rarity: 'common',    weight: [0.08, 0.35], value: 14,  pull: 0.12, depth: 0.18, body: '#c9d8e2', fin: '#7fa6bd', belly: '#f2f8fb', pattern: 'plain',   size: 0.55 },
  { id: 'mackerel', name: 'Blue Mackerel',   rarity: 'common',    weight: [0.3, 1.1],   value: 22,  pull: 0.28, depth: 0.32, body: '#3f7fbf', fin: '#24507e', belly: '#dceef8', pattern: 'stripes', size: 0.8 },
  { id: 'perch',    name: 'Amber Perch',     rarity: 'common',    weight: [0.4, 1.6],   value: 26,  pull: 0.34, depth: 0.45, body: '#e8a33d', fin: '#b96f1e', belly: '#fde8c4', pattern: 'bands',   size: 0.85 },
  { id: 'snapper',  name: 'Coral Snapper',   rarity: 'uncommon',  weight: [0.8, 3.2],   value: 38,  pull: 0.48, depth: 0.55, body: '#e4572e', fin: '#a83a1c', belly: '#ffd9c9', pattern: 'plain',   size: 1.0 },
  { id: 'grouper',  name: 'Moss Grouper',    rarity: 'uncommon',  weight: [1.5, 6.0],   value: 44,  pull: 0.62, depth: 0.8,  body: '#5d7a4e', fin: '#3c5531', belly: '#cfdcbb', pattern: 'spots',   size: 1.2 },
  { id: 'tuna',     name: 'Comet Tuna',      rarity: 'rare',      weight: [3.0, 11.0],  value: 58,  pull: 0.78, depth: 0.4,  body: '#2e5f8a', fin: '#173c5c', belly: '#e8f4fa', pattern: 'stripes', size: 1.35 },
  { id: 'koi',      name: 'Golden Koi',      rarity: 'rare',      weight: [1.2, 4.5],   value: 95,  pull: 0.55, depth: 0.28, body: '#f2b234', fin: '#d97e1e', belly: '#fff0cf', pattern: 'spots',   size: 1.05 },
  { id: 'eel',      name: 'Violet Eel',      rarity: 'rare',      weight: [0.9, 3.8],   value: 72,  pull: 0.7,  depth: 0.88, body: '#6c4fa1', fin: '#46306e', belly: '#cdbcf0', pattern: 'plain',   size: 1.15, eel: true },
  { id: 'marlin',   name: 'Glass Marlin',    rarity: 'legendary', weight: [8.0, 26.0],  value: 110, pull: 0.95, depth: 0.5,  body: '#7fd4e8', fin: '#2b7f9e', belly: '#eefcff', pattern: 'stripes', size: 1.7, bill: true },
  { id: 'moon',     name: 'Moonfish',        rarity: 'legendary', weight: [2.0, 7.5],   value: 150, pull: 0.66, depth: 0.65, body: '#d9d4f5', fin: '#8d84c9', belly: '#ffffff', pattern: 'spots',   size: 1.25, glow: true },
];

export const RARITY_WEIGHT = { common: 46, uncommon: 26, rare: 11, legendary: 3 };
export const RARITY_COLOR = { common: '#bfe6fa', uncommon: '#7fe0a8', rare: '#ffd166', legendary: '#ff9de2' };

export const SPOTS = [
  { name: 'Old Pier',   sky: ['#7ec8e3', '#cdeef7', '#fdf3d8'], water: ['#2e8fb8', '#14607f', '#0a3d57'], sand: '#c9b083',
    bias: { common: 1.4, uncommon: 1, rare: 0.7, legendary: 0.4 }, note: 'calm, friendly fish' },
  { name: 'Coral Reef', sky: ['#6fc3d8', '#c2f0e4', '#fff2cf'], water: ['#25a79b', '#0f6e74', '#083f52'], sand: '#d8c493',
    bias: { common: 0.9, uncommon: 1.5, rare: 1.3, legendary: 0.8 }, note: 'snapper & koi country' },
  { name: 'The Deep',   sky: ['#5b8fc4', '#bcd9ee', '#f7e3c2'], water: ['#1d6f9e', '#0d4668', '#062a44'], sand: '#9d8a68',
    bias: { common: 0.6, uncommon: 1, rare: 1.7, legendary: 2.2 }, note: 'big pull, big prices' },
];

export const SHOP = [
  { id: 'bait',   name: 'Glow Bait',     desc: 'Rarer fish notice your hook sooner', price: 60,  max: 3 },
  { id: 'rod',    name: 'Bamboo Rod +',  desc: 'Reel faster, gentler tension spikes', price: 90,  max: 3 },
  { id: 'line',   name: 'Silk Line',     desc: 'Tension can run hotter before it snaps', price: 75, max: 3 },
  { id: 'coffee', name: 'Pier Coffee',   desc: 'Adds two hours to the fishing day', price: 40,  max: 9 },
];

export function pickSpecies(rng, spot, baitLevel) {
  let total = 0;
  const weights = SPECIES.map((s) => {
    let w = RARITY_WEIGHT[s.rarity] * (spot.bias[s.rarity] || 1);
    if (s.rarity === 'rare' || s.rarity === 'legendary') w *= 1 + baitLevel * 0.55;
    total += w;
    return w;
  });
  let roll = rng() * total;
  for (let i = 0; i < SPECIES.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return SPECIES[i];
  }
  return SPECIES[0];
}

export function rollWeight(rng, species) {
  const [lo, hi] = species.weight;
  // Skew toward small fish; the monsters stay special.
  const t = Math.pow(rng(), 1.6);
  return Math.round((lo + (hi - lo) * t) * 100) / 100;
}

export function priceOf(species, kg) {
  return Math.max(2, Math.round(species.value * kg));
}
