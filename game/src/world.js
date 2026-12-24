// world.js — the Vale itself: geography, roads, landmarks, people and quests.
// Everything here is data plus a seeded scatter, so the map the player reads
// is exactly the world the renderer draws and the minimap summarises.

export const WORLD_W = 5200;
export const WORLD_H = 3600;

// A tiny deterministic generator: the same Vale grows on every machine.
export function makeRng(seed) {
  let s = seed >>> 0;
  return function next() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// The river Sarn runs north to south in a lazy S; bridges carry the roads.
export const RIVER = [
  [2620, -80], [2480, 420], [2660, 900], [2820, 1400],
  [2680, 1950], [2500, 2450], [2620, 3000], [2560, 3680],
];

export function riverXAt(y) {
  for (let i = 0; i < RIVER.length - 1; i++) {
    const [x1, y1] = RIVER[i];
    const [x2, y2] = RIVER[i + 1];
    if (y >= y1 && y <= y2) return x1 + (x2 - x1) * ((y - y1) / (y2 - y1));
  }
  return RIVER[RIVER.length - 1][0];
}

// Roads are polylines the renderer strokes and the route-finder can follow.
export const ROADS = [
  { name: 'Millbrook Road', pts: [[620, 2980], [1180, 2720], [1780, 2380], [2280, 2050], [2680, 1950], [3300, 1780], [3980, 1620], [4560, 1500]] },
  { name: 'North Causeway', pts: [[1780, 2380], [1720, 1750], [1900, 1150], [2250, 700], [2480, 420], [3050, 380], [3720, 520], [4300, 760]] },
  { name: 'Lighthouse Track', pts: [[4560, 1500], [4720, 2050], [4650, 2620], [4400, 3080]] },
  { name: 'Fenwick Lane', pts: [[1180, 2720], [1050, 2050], [900, 1450], [980, 900], [1450, 620], [2250, 700]] },
  { name: 'Quarry Spur', pts: [[3300, 1780], [3450, 2300], [3320, 2850], [3650, 3200]] },
  { name: 'Ember Steps', pts: [[3720, 520], [4050, 980], [3980, 1620]] },
];

export const BRIDGES = [
  { x: 2680, y: 1950, name: 'Sarn Bridge' },
  { x: 2480, y: 420, name: 'North Ford Bridge' },
  { x: 2620, y: 3000, name: 'Lowwater Bridge' },
];

// Seven bell towers ring the Vale. Ringing all seven is the long task;
// each one is also a landmark you can navigate by from half the map away.
export const LANDMARKS = [
  { id: 'millbrook', name: 'Millbrook', kind: 'village', x: 620, y: 2980, bell: true,
    blurb: 'A mill, a market green and the Vale\u2019s best plum jam.' },
  { id: 'fenwick', name: 'Fenwick', kind: 'village', x: 980, y: 900, bell: true,
    blurb: 'Reed-cutters and eel traps on the edge of the mist fen.' },
  { id: 'thornkeep', name: 'Thornkeep', kind: 'castle', x: 1900, y: 1150, bell: true,
    blurb: 'A thorn-hedged keep whose bell has not rung in forty years.' },
  { id: 'highmere', name: 'Highmere', kind: 'village', x: 3050, y: 380, bell: true,
    blurb: 'Terraced gardens above the river\u2019s cold northern bend.' },
  { id: 'emberfall', name: 'Emberfall', kind: 'forge', x: 4300, y: 760, bell: true,
    blurb: 'A forge-town under the cinder cone; the air smells of iron.' },
  { id: 'saltspire', name: 'Saltspire Lighthouse', kind: 'lighthouse', x: 4400, y: 3080, bell: true,
    blurb: 'Its lamp turns for ships that stopped coming a generation ago.' },
  { id: 'quarry', name: 'The Old Quarry', kind: 'quarry', x: 3650, y: 3200, bell: true,
    blurb: 'Flooded benches of white stone, and one very patient crane.' },
  { id: 'standing', name: 'The Standing Sisters', kind: 'stones', x: 1450, y: 620, bell: false,
    blurb: 'Nine stones that hum when the wind is from the east.' },
  { id: 'windmill', name: 'Gorse Windmill', kind: 'windmill', x: 2280, y: 2050, bell: false,
    blurb: 'Sails patched with sailcloth, flour dust on every fence.' },
  { id: 'falls', name: 'Sarn Falls', kind: 'falls', x: 2660, y: 900, bell: false,
    blurb: 'The river throws itself off a shelf of black rock.' },
  { id: 'market', name: 'Crossroads Market', kind: 'market', x: 3300, y: 1780, bell: false,
    blurb: 'Stalls, gossip and the Vale\u2019s only honest dice game.' },
  { id: 'grove', name: 'The Lantern Grove', kind: 'grove', x: 1050, y: 2050, bell: false,
    blurb: 'Paper lanterns hang here all year for travellers who lost the road.' },
];

export const landmarkById = (id) => LANDMARKS.find((l) => l.id === id);

// People live at landmarks and wander a small patch of it. Talking to them
// opens dialogue; some hand out the tasks that pull you across the Vale.
export const PEOPLE = [
  { id: 'maren', name: 'Maren the Miller', home: 'millbrook', dx: 60, dy: 40, hue: '#c94f4f',
    lines: ['Mind the millrace, Wren. It took my good hat in spring.',
            'Ring our bell first. The others will hear and remember the tune.'] },
  { id: 'tomas', name: 'Old Tomas', home: 'millbrook', dx: -90, dy: 90, hue: '#4f7ac9',
    lines: ['Seven bells, one valley. My grandfather rang the round in a day.',
            'On horseback, mind. Nobody walks the round in a day.'] },
  { id: 'sella', name: 'Sella Reed', home: 'fenwick', dx: 50, dy: 30, hue: '#4fc98a',
    lines: ['The fen mist eats landmarks. Follow the lantern posts, not your nose.',
            'If you find my lost eel trap by the falls, I will pay in smoked eel.'] },
  { id: 'brant', name: 'Ser Brant', home: 'thornkeep', dx: 0, dy: 120, hue: '#8a8f98',
    lines: ['The keep bell is rusted silent. Oil, patience, and a strong arm.',
            'Ring it and the thorn hedge flowers. It did when I was a squire.'] },
  { id: 'yuki', name: 'Yuki of Highmere', home: 'highmere', dx: -70, dy: 60, hue: '#c9a44f',
    lines: ['Our terraces grow the earliest peas in the Vale. Take some for the road.',
            'From the bell tower you can see Emberfall smoke. That is your next mark.'] },
  { id: 'dain', name: 'Dain the Smith', home: 'emberfall', dx: 70, dy: 50, hue: '#c96a2e',
    lines: ['Forge bell, forge heart. Ring it true or not at all.',
            'Your horse throws a shoe, you come to me. Fair price, no haggling.'] },
  { id: 'ines', name: 'Ines the Keeper', home: 'saltspire', dx: -60, dy: 40, hue: '#e8e3d5',
    lines: ['I keep the lamp for ships and the bell for the shore.',
            'Ring it at dusk and the whole coast answers in gulls.'] },
  { id: 'pavel', name: 'Pavel the Crane-Man', home: 'quarry', dx: 40, dy: -60, hue: '#7a5fc9',
    lines: ['The quarry bell hangs from my crane. Mind the counterweight.',
            'White stone, blue water. Best swimming in the Vale, if you dare.'] },
  { id: 'rook', name: 'Rook the Dice-Player', home: 'market', dx: 30, dy: 30, hue: '#333a45',
    lines: ['Honest dice, friend. The dishonest ones are at the next stall.',
            'Roads meet here, so news meets here. Ask me where anything is.'] },
];

// The task chain: each step names a place, and the compass points at it.
// Side tasks reward detours; the bell round is the spine of the game.
export const QUESTS = [
  { id: 'q1', title: 'The First Bell', giver: 'maren', target: 'millbrook',
    text: 'Ring the Millbrook bell to begin the round.', reward: 10 },
  { id: 'q2', title: 'Mist over Fenwick', giver: 'sella', target: 'fenwick',
    text: 'Follow Fenwick Lane north and ring the fen bell.', reward: 15 },
  { id: 'q3', title: 'The Silent Keep', giver: 'brant', target: 'thornkeep',
    text: 'Wake Thornkeep\u2019s rusted bell.', reward: 20 },
  { id: 'q4', title: 'Terraces of Highmere', giver: 'yuki', target: 'highmere',
    text: 'Cross the North Ford and ring Highmere\u2019s bell.', reward: 20 },
  { id: 'q5', title: 'Forge-Heart', giver: 'dain', target: 'emberfall',
    text: 'Ride the Ember Steps and ring the forge bell.', reward: 25 },
  { id: 'q6', title: 'The Shore Bell', giver: 'ines', target: 'saltspire',
    text: 'Take the Lighthouse Track south to Saltspire.', reward: 25 },
  { id: 'q7', title: 'Stone and Water', giver: 'pavel', target: 'quarry',
    text: 'Ring the last bell at the Old Quarry.', reward: 30 },
];

// Collectibles reward leaving the road: waystones, plum trees, lost letters.
export function scatterCollectibles(rng) {
  const items = [];
  const kinds = ['waystone', 'plum', 'letter', 'herb'];
  for (let i = 0; i < 42; i++) {
    const x = 180 + rng() * (WORLD_W - 360);
    const y = 180 + rng() * (WORLD_H - 360);
    if (Math.abs(x - riverXAt(y)) < 90) continue;
    items.push({ id: 'c' + i, kind: kinds[i % kinds.length], x, y, taken: false });
  }
  return items;
}

// Trees, rocks and flowers, scattered once with the same seed every run.
// Density follows the land: thick in the west woods, sparse on the cinder.
export function scatterNature(rng) {
  const trees = [];
  const rocks = [];
  const flowers = [];
  for (let i = 0; i < 2600; i++) {
    const x = rng() * WORLD_W;
    const y = rng() * WORLD_H;
    const west = 1 - x / WORLD_W;
    const nearRiver = Math.abs(x - riverXAt(y)) < 110;
    if (nearRiver) continue;
    const roll = rng();
    if (roll < 0.16 + west * 0.3) trees.push({ x, y, s: 0.7 + rng() * 0.8, tone: rng() });
    else if (roll < 0.2) rocks.push({ x, y, s: 0.6 + rng() * 1.1, tone: rng() });
    else if (roll < 0.34) flowers.push({ x, y, tone: rng() });
  }
  // The Lantern Grove gets a deliberate ring of old trees.
  const grove = landmarkById('grove');
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    trees.push({ x: grove.x + Math.cos(a) * 190, y: grove.y + Math.sin(a) * 150,
                 s: 1.25, tone: 0.85 });
  }
  return { trees, rocks, flowers };
}

// Houses cluster around village landmarks; each is a solid little obstacle.
export function scatterHouses(rng) {
  const houses = [];
  for (const lm of LANDMARKS) {
    if (!['village', 'market', 'forge'].includes(lm.kind)) continue;
    const count = lm.kind === 'market' ? 7 : 9;
    for (let i = 0; i < count; i++) {
      const a = rng() * Math.PI * 2;
      const d = 120 + rng() * 210;
      houses.push({
        x: lm.x + Math.cos(a) * d, y: lm.y + Math.sin(a) * d * 0.8,
        w: 64 + rng() * 36, h: 48 + rng() * 26, tone: rng(),
        roof: ['#a24b38', '#7a4a2e', '#5d6e7e', '#8c5a7a'][i % 4],
      });
    }
  }
  return houses;
}

// Sheep drift in three pastures and scatter when you ride through them.
export function makeSheep(rng) {
  const flocks = [[1500, 2600], [3600, 1200], [2100, 500]];
  const sheep = [];
  for (const [fx, fy] of flocks) {
    for (let i = 0; i < 9; i++) {
      sheep.push({ x: fx + (rng() - 0.5) * 420, y: fy + (rng() - 0.5) * 300,
                   vx: 0, vy: 0, phase: rng() * 9 });
    }
  }
  return sheep;
}

// Birds cross the sky on slow circles; pure life, no gameplay weight.
export function makeBirds(rng) {
  const birds = [];
  for (let i = 0; i < 14; i++) {
    birds.push({ cx: rng() * WORLD_W, cy: rng() * WORLD_H,
                 r: 140 + rng() * 320, speed: 0.05 + rng() * 0.06,
                 phase: rng() * 9 });
  }
  return birds;
}
