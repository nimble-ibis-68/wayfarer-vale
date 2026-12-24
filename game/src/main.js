// main.js — game state, input, movement, quests and the frame loop.
// Wayfarer Vale is an open-world courier tale: walk or ride a horse across
// a 5.2 km valley, follow roads or cut cross-country, talk to its people,
// and ring the seven bell towers in whatever order the road suggests.

import {
  WORLD_W, WORLD_H, LANDMARKS, PEOPLE, QUESTS, ROADS, landmarkById, riverXAt,
  makeRng, scatterCollectibles, scatterNature, scatterHouses,
  makeSheep, makeBirds,
} from './world.js';
import {
  VIEW_W, VIEW_H, drawWorld, drawHud, drawFullMap, drawDialogue,
  drawTitle, drawVictory,
} from './render.js';
import {
  initAudio, toggleMute, updateAmbience, updateMusic, ringBell,
  playStep, playPickup, playQuest, playTalk, playSplash, playWhistle,
} from './audio.js';

const canvas = document.getElementById('game');
const g = canvas.getContext('2d');

// Fit the 1280x720 stage into the window, keeping its shape.
function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  canvas.style.width = Math.floor(VIEW_W * scale) + 'px';
  canvas.style.height = Math.floor(VIEW_H * scale) + 'px';
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

const params = new URLSearchParams(location.search);
const shot = params.get('shot');

const rng = makeRng(20261224);
const state = {
  mode: 'title',           // title | play | map | victory
  time: 0,
  playTime: 0,
  dayT: 0.36,              // fraction of the day; dawn start
  daylight: 1,
  player: { x: 700, y: 3060, vx: 0, vy: 0, dir: 1 },
  horse: { x: 790, y: 3010, dir: -1 },
  mounted: false,
  heading: -0.6,
  cam: { x: 0, y: 0 },
  stamina: 1,
  coins: 0,
  found: 0,
  bells: new Set(),
  questIndex: 0,
  quest: QUESTS[0],
  questTarget: landmarkById(QUESTS[0].target),
  dialogue: null,
  toast: null,
  hintAlpha: 1,
  trail: [],
  nature: scatterNature(rng),
  houses: scatterHouses(rng),
  collectibles: scatterCollectibles(rng),
  sheep: makeSheep(rng),
  birds: makeBirds(rng),
  people: PEOPLE.map((p) => {
    const home = landmarkById(p.home);
    return { ...p, x: home.x + p.dx, y: home.y + p.dy,
             homeX: home.x + p.dx, homeY: home.y + p.dy,
             tx: home.x + p.dx, ty: home.y + p.dy,
             phase: rng() * 9, walking: false, wait: rng() * 4 };
  }),
  shot: Boolean(shot),
  stepTimer: 0,
  trailTimer: 0,
  discovered: new Set(['millbrook']),
};

const keys = new Set();
let interactQueued = false;
let mountQueued = false;

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
    e.preventDefault();
  }
  if (e.repeat) return;
  keys.add(k);
  initAudio();
  if (state.mode === 'title' && (k === 'enter' || k === ' ')) startPlay();
  else if (state.mode === 'victory' && k === 'enter') state.mode = 'play';
  else if (k === 'm' && (state.mode === 'play' || state.mode === 'map')) {
    state.mode = state.mode === 'map' ? 'play' : 'map';
  } else if (k === 'escape' && state.mode === 'map') state.mode = 'play';
  else if (k === 'n') toast(toggleMute() ? 'Sound off' : 'Sound on');
  else if (k === 'e') interactQueued = true;
  else if (k === 'f') mountQueued = true;
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
canvas.addEventListener('pointerdown', () => {
  initAudio();
  if (state.mode === 'title') startPlay();
  else if (state.mode === 'victory') state.mode = 'play';
});

function startPlay() {
  state.mode = 'play';
  if (!state.started) {
    state.started = true;
    toast('Ring the Millbrook bell — follow the golden marker');
    playWhistle();
  }
}

function toast(text, seconds = 3.6) {
  state.toast = { text, until: state.time + seconds };
}

// ---- Persistence: the round survives a closed tab ------------------------

const SAVE_KEY = 'wayfarer-vale-save-v1';
function save() {
  if (shot) return;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      x: state.player.x, y: state.player.y, coins: state.coins,
      found: state.found, bells: [...state.bells],
      questIndex: state.questIndex, dayT: state.dayT,
      taken: state.collectibles.filter((c) => c.taken).map((c) => c.id),
      discovered: [...state.discovered],
    }));
  } catch { /* private mode: the Vale simply forgets */ }
}
function load() {
  if (shot) return;
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return;
    const s = JSON.parse(raw);
    state.player.x = s.x; state.player.y = s.y;
    state.coins = s.coins; state.found = s.found;
    state.bells = new Set(s.bells);
    state.questIndex = s.questIndex;
    state.dayT = s.dayT;
    state.discovered = new Set(s.discovered || ['millbrook']);
    for (const c of state.collectibles) {
      if (s.taken.includes(c.id)) c.taken = true;
    }
    advanceQuest(true);
  } catch { /* a corrupt save starts a fresh round */ }
}

// ---- Quests ----------------------------------------------------------------

function advanceQuest(silent = false) {
  while (state.questIndex < QUESTS.length &&
         state.bells.has(QUESTS[state.questIndex].target)) {
    state.questIndex++;
  }
  state.quest = QUESTS[state.questIndex] || null;
  state.questTarget = state.quest ? landmarkById(state.quest.target) : null;
  if (!silent && state.quest) {
    toast(`New task: ${state.quest.title} — ${state.questTarget.name}`);
  }
}

function ringTower(lm) {
  const step = LANDMARKS.filter((l) => l.bell).findIndex((l) => l.id === lm.id);
  state.bells.add(lm.id);
  ringBell(step * 2);
  const quest = QUESTS.find((q) => q.target === lm.id);
  const reward = quest ? quest.reward : 10;
  state.coins += reward;
  playQuest();
  if (state.bells.size >= 7) {
    state.quest = null;
    state.questTarget = null;
    setTimeout(() => { if (state.mode === 'play') state.mode = 'victory'; }, 2600);
    toast('The seventh bell! The whole Vale is ringing.', 5);
  } else {
    toast(`${lm.name} bell rung (${state.bells.size}/7) · +${reward} coins`, 4.2);
    advanceQuest();
  }
  save();
}

// ---- Interaction -------------------------------------------------------------

function nearestPerson() {
  let best = null, bestD = 120;
  for (const p of state.people) {
    const d = Math.hypot(state.player.x - p.x, state.player.y - p.y);
    if (d < bestD) { best = p; bestD = d; }
  }
  return best;
}

function nearestBellTower() {
  let best = null, bestD = 190;
  for (const lm of LANDMARKS) {
    if (!lm.bell) continue;
    const d = Math.hypot(state.player.x - lm.x, state.player.y - lm.y);
    if (d < bestD) { best = lm; bestD = d; }
  }
  return best;
}

function interact() {
  if (state.dialogue) {
    state.dialogue.index++;
    playTalk();
    if (state.dialogue.index >= state.dialogue.lines.length) {
      state.dialogue = null;
    }
    return;
  }
  const person = nearestPerson();
  if (person && !state.mounted) {
    state.dialogue = { name: person.name, lines: person.lines, index: 0 };
    playTalk();
    return;
  }
  const tower = nearestBellTower();
  if (tower) {
    if (state.bells.has(tower.id)) {
      // Re-ringing is allowed: it is the best sound in the game.
      const step = LANDMARKS.filter((l) => l.bell).findIndex((l) => l.id === tower.id);
      ringBell(step * 2);
      toast(`${tower.name} answers again.`);
    } else {
      ringTower(tower);
    }
    return;
  }
  const lm = LANDMARKS.find((l) =>
    Math.hypot(state.player.x - l.x, state.player.y - l.y) < 220);
  if (lm) toast(`${lm.name} — ${lm.blurb}`, 4.6);
}

function toggleMount() {
  if (state.mounted) {
    state.mounted = false;
    state.horse.x = state.player.x + 46;
    state.horse.y = state.player.y + 10;
    state.horse.dir = state.player.dir;
    toast('Bramble waits, cropping the grass.');
    return;
  }
  const d = Math.hypot(state.player.x - state.horse.x,
                       state.player.y - state.horse.y);
  if (d < 130) {
    state.mounted = true;
    playWhistle();
    toast('Mounted. Shift to gallop — roads are fastest.');
  } else {
    // Whistle: Bramble comes trotting from wherever you left him.
    playWhistle();
    state.horseComing = true;
    toast('You whistle. Hooves answer from the distance…');
  }
}

// ---- Movement and collision --------------------------------------------------

// The river blocks wading except at bridges; houses and towers are solid;
// the Vale's edge hills turn you back with a nudge of flavour text.
function collide(nx, ny) {
  const p = state.player;
  const inRiver = Math.abs(nx - riverXAt(ny)) < 62;
  const onBridge = Math.abs(ny - 1950) < 44 || Math.abs(ny - 420) < 44 ||
                   Math.abs(ny - 3000) < 44;
  if (inRiver && !onBridge) {
    if (!state.splashed || state.time - state.splashed > 2.5) {
      state.splashed = state.time;
      playSplash();
      toast('Too deep to wade — find a bridge.');
    }
    return true;
  }
  for (const h of state.houses) {
    if (Math.abs(nx - h.x) < h.w / 2 + 12 && Math.abs(ny - h.y) < h.h / 2 + 12) {
      return true;
    }
  }
  for (const lm of LANDMARKS) {
    if (lm.kind === 'lighthouse' &&
        Math.hypot(nx - lm.x, ny - lm.y) < 44) return true;
    if (lm.kind === 'castle' &&
        Math.abs(nx - lm.x) < 130 && ny > lm.y - 60 && ny < lm.y + 80) return true;
  }
  void p;
  return false;
}

function onRoad(x, y) {
  // Cheap road test: distance to each road's segments, early-out by bounds.
  for (const road of roadSegments) {
    const dx = road.x2 - road.x1, dy = road.y2 - road.y1;
    const len2 = dx * dx + dy * dy;
    let t = ((x - road.x1) * dx + (y - road.y1) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const px = road.x1 + dx * t, py = road.y1 + dy * t;
    if (Math.hypot(x - px, y - py) < 30) return true;
  }
  return false;
}
const roadSegments = [];
for (const road of ROADS) {
  for (let i = 0; i < road.pts.length - 1; i++) {
    roadSegments.push({ x1: road.pts[i][0], y1: road.pts[i][1],
                        x2: road.pts[i + 1][0], y2: road.pts[i + 1][1] });
  }
}

function updatePlayer(dt) {
  const p = state.player;
  let ix = 0, iy = 0;
  if (keys.has('a') || keys.has('arrowleft')) ix -= 1;
  if (keys.has('d') || keys.has('arrowright')) ix += 1;
  if (keys.has('w') || keys.has('arrowup')) iy -= 1;
  if (keys.has('s') || keys.has('arrowdown')) iy += 1;
  const moving = ix !== 0 || iy !== 0;
  const sprinting = (keys.has('shift')) && moving && state.stamina > 0.02;
  if (sprinting) state.stamina = Math.max(0, state.stamina - dt * 0.16);
  else state.stamina = Math.min(1, state.stamina + dt * 0.11);

  const road = onRoad(p.x, p.y);
  let top = state.mounted ? (sprinting ? 560 : 350) : (sprinting ? 300 : 185);
  if (!road) top *= state.mounted ? 0.78 : 0.88; // cross-country is slower
  if (moving) {
    const len = Math.hypot(ix, iy);
    const accel = state.mounted ? 2.1 : 5.2;   // the horse has weight
    p.vx += ((ix / len) * top - p.vx) * Math.min(1, accel * dt);
    p.vy += ((iy / len) * top - p.vy) * Math.min(1, accel * dt);
    state.heading = Math.atan2(p.vy, p.vx);
    if (Math.abs(p.vx) > 12) p.dir = p.vx > 0 ? 1 : -1;
  } else {
    const drag = state.mounted ? 1.7 : 6.5;
    p.vx -= p.vx * Math.min(1, drag * dt);
    p.vy -= p.vy * Math.min(1, drag * dt);
  }
  const nx = p.x + p.vx * dt;
  const ny = p.y + p.vy * dt;
  if (!collide(nx, p.y)) p.x = nx; else p.vx *= 0.25;
  if (!collide(p.x, ny)) p.y = ny; else p.vy *= 0.25;
  p.x = Math.max(50, Math.min(WORLD_W - 50, p.x));
  p.y = Math.max(50, Math.min(WORLD_H - 60, p.y));

  const speed = Math.hypot(p.vx, p.vy);
  if (speed > 40) {
    state.stepTimer -= dt * speed / 130;
    if (state.stepTimer <= 0) {
      state.stepTimer = state.mounted ? 0.62 : 1;
      playStep(road, state.mounted);
    }
    state.hintAlpha = Math.max(0, state.hintAlpha - dt * 0.12);
  }
  // The travelled route, dotted onto the map.
  state.trailTimer -= dt;
  if (state.trailTimer <= 0 && speed > 30) {
    state.trailTimer = 1.4;
    state.trail.push({ x: p.x, y: p.y });
    if (state.trail.length > 900) state.trail.shift();
  }
  // Discovering a landmark names it, once.
  for (const lm of LANDMARKS) {
    if (!state.discovered.has(lm.id) &&
        Math.hypot(p.x - lm.x, p.y - lm.y) < 330) {
      state.discovered.add(lm.id);
      toast(`${lm.name} — ${lm.blurb}`, 4.6);
      save();
    }
  }
  // Collectibles.
  for (const item of state.collectibles) {
    if (item.taken) continue;
    if (Math.hypot(p.x - item.x, p.y - item.y) < 44) {
      item.taken = true;
      state.found++;
      const gain = item.kind === 'waystone' ? 8 : 4;
      state.coins += gain;
      playPickup(item.kind);
      const label = { waystone: 'An old waystone, still pointing true',
                      plum: 'Wild plums, warm from the sun',
                      letter: 'A lost letter — you will deliver it',
                      herb: 'Feverfew, gathered for the road' }[item.kind];
      toast(`${label} · +${gain} coins`);
      save();
    }
  }
  return speed;
}

function updatePeople(dt) {
  for (const p of state.people) {
    const d = Math.hypot(p.tx - p.x, p.ty - p.y);
    if (d < 8) {
      p.walking = false;
      p.wait -= dt;
      if (p.wait <= 0) {
        p.wait = 2 + Math.random() * 5;
        p.tx = p.homeX + (Math.random() - 0.5) * 260;
        p.ty = p.homeY + (Math.random() - 0.5) * 190;
      }
    } else {
      p.walking = true;
      p.x += ((p.tx - p.x) / d) * 42 * dt;
      p.y += ((p.ty - p.y) / d) * 42 * dt;
    }
  }
}

function updateSheep(dt) {
  const p = state.player;
  for (const s of state.sheep) {
    const dx = s.x - p.x, dy = s.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 150 && Math.hypot(p.vx, p.vy) > 90) {
      s.vx += (dx / d) * 260 * dt;
      s.vy += (dy / d) * 260 * dt;
    }
    s.vx *= Math.pow(0.12, dt);
    s.vy *= Math.pow(0.12, dt);
    s.x += s.vx * dt;
    s.y += s.vy * dt;
  }
}

function updateHorse(dt) {
  if (state.mounted || !state.horseComing) return;
  const h = state.horse;
  const dx = state.player.x - h.x, dy = state.player.y - h.y;
  const d = Math.hypot(dx, dy);
  if (d < 84) {
    state.horseComing = false;
    toast('Bramble trots up, ready. F to mount.');
    return;
  }
  h.x += (dx / d) * 430 * dt;
  h.y += (dy / d) * 430 * dt;
  h.dir = dx > 0 ? 1 : -1;
}

// ---- Camera and day ------------------------------------------------------------

function updateCamera(dt) {
  const p = state.player;
  // Look ahead in the direction of travel so landmarks pull you forward.
  const lookX = p.x + p.vx * 0.42 - VIEW_W / 2;
  const lookY = p.y + p.vy * 0.42 - VIEW_H / 2;
  const k = Math.min(1, dt * 3.4);
  state.cam.x += (lookX - state.cam.x) * k;
  state.cam.y += (lookY - state.cam.y) * k;
  state.cam.x = Math.max(-160, Math.min(WORLD_W - VIEW_W + 160, state.cam.x));
  state.cam.y = Math.max(-160, Math.min(WORLD_H - VIEW_H + 160, state.cam.y));
}

function updateDay(dt) {
  state.dayT = (state.dayT + dt / 420) % 1; // a full day in seven minutes
  const sun = Math.sin((state.dayT - 0.25) * Math.PI * 2);
  state.daylight = Math.max(0.12, Math.min(1, sun * 1.25 + 0.42));
}

// ---- Screenshot staging ---------------------------------------------------------
// ?shot=title|ride|map|bell places the courier in a composed scene so the
// entry screenshots are real renders of the game itself.

function stageShot() {
  if (!shot) return;
  state.hintAlpha = 0;
  state.discovered = new Set(LANDMARKS.map((l) => l.id));
  if (shot === 'title') {
    state.mode = 'title';
    state.player.x = 2060; state.player.y = 2230;
    state.horse.x = 2140; state.horse.y = 2190;
    state.dayT = 0.34;
  } else if (shot === 'ride') {
    state.mode = 'play';
    state.mounted = true;
    state.player.x = 2520; state.player.y = 1900;
    state.player.vx = 420; state.player.vy = -60;
    state.heading = -0.14;
    state.bells = new Set(['millbrook', 'fenwick']);
    state.questIndex = 2;
    state.coins = 47;
    advanceQuest(true);
    toast('Sarn Bridge — Thornkeep lies north-west', 30);
  } else if (shot === 'map') {
    state.mode = 'map';
    state.player.x = 2520; state.player.y = 1900;
    state.bells = new Set(['millbrook', 'fenwick', 'thornkeep']);
    state.questIndex = 3;
    advanceQuest(true);
    state.trail = [
      { x: 700, y: 3060 }, { x: 1180, y: 2720 }, { x: 1050, y: 2050 },
      { x: 900, y: 1450 }, { x: 980, y: 900 }, { x: 1450, y: 620 },
      { x: 1900, y: 1150 }, { x: 2280, y: 2050 }, { x: 2520, y: 1900 },
    ];
  } else if (shot === 'bell') {
    state.mode = 'play';
    state.player.x = 1720; state.player.y = 1390;
    state.heading = -Math.PI / 2;
    state.bells = new Set(['millbrook', 'fenwick', 'thornkeep']);
    state.questIndex = 3;
    state.coins = 82;
    state.dayT = 0.71; // dusk at the keep
    advanceQuest(true);
    toast('Thornkeep bell rung (3/7) · the thorn hedge flowers', 30);
  }
  updateDay(0);
  state.cam.x = state.player.x - VIEW_W / 2;
  state.cam.y = state.player.y - VIEW_H / 2;
}

// ---- Frame loop -------------------------------------------------------------------

load();
stageShot();
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  state.time += dt;
  if (state.mode === 'play') {
    state.playTime += dt;
    if (interactQueued) { interactQueued = false; interact(); }
    if (mountQueued) { mountQueued = false; toggleMount(); }
    const speed = state.dialogue ? 0 : updatePlayer(dt);
    if (!shot) updatePeople(dt);
    updateSheep(dt);
    updateHorse(dt);
    updateDay(dt);
    const riverNear = Math.max(0, 1 - Math.abs(state.player.x -
      riverXAt(state.player.y)) / 520);
    updateAmbience(Math.min(1, speed / 560), riverNear);
    updateMusic(dt, state.mounted && speed > 200);
    if (Math.floor(state.playTime) % 12 === 0) save();
  } else {
    interactQueued = false;
    mountQueued = false;
    updatePeople(dt * 0.6);
    if (state.mode === 'title') {
      // A slow drift over the windmill hill behind the title.
      state.cam.x = 2280 - VIEW_W / 2 + Math.sin(state.time * 0.05) * 190;
      state.cam.y = 1980 - VIEW_H / 2 + Math.cos(state.time * 0.04) * 90;
      updateDay(dt * 0.25);
    }
  }
  if (state.mode !== 'title') updateCamera(state.mode === 'play' ? dt : 1);
  if (shot) { // hold the staged camera still for the shutter
    state.cam.x = state.player.x - VIEW_W / 2;
    state.cam.y = state.player.y - VIEW_H / 2;
    if (shot === 'title') {
      state.cam.x = 2280 - VIEW_W / 2;
      state.cam.y = 1980 - VIEW_H / 2;
    }
  }

  if (state.mode === 'title') {
    drawTitle(g, state, state.time);
  } else {
    drawWorld(g, state, state.time);
    if (state.mode === 'map') drawFullMap(g, state);
    else {
      drawHud(g, state, state.time);
      drawDialogue(g, state);
      if (state.mode === 'victory') drawVictory(g, state, state.time);
    }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
