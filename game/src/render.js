// render.js — drawing the Vale: terrain, water, roads, buildings, people,
// the HUD, the minimap and the full map. One painter's-order pass per frame:
// ground, water, roads, nature, buildings, creatures, weather, interface.

import { WORLD_W, WORLD_H, RIVER, ROADS, BRIDGES, LANDMARKS, riverXAt } from './world.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;

function hash2(x, y) {
  let h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return h - Math.floor(h);
}

// Ground colour by region: fen in the north-west, cinder in the north-east,
// meadow through the middle, pale salt flats along the southern shore.
function groundColor(x, y) {
  const fen = Math.max(0, 1 - Math.hypot(x - 900, y - 800) / 1300);
  const cinder = Math.max(0, 1 - Math.hypot(x - 4400, y - 650) / 1250);
  const salt = Math.max(0, (y - 3050) / 550);
  const n = hash2(Math.floor(x / 160), Math.floor(y / 160)) * 14 - 7;
  let r = 116 + n, g = 158 + n, b = 84 + n;
  r += fen * -28; g += fen * 6; b += fen * 34;
  r += cinder * 62; g += cinder * -34; b += cinder * -30;
  r += salt * 74; g += salt * 62; b += salt * 30;
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

export function drawWorld(g, state, t) {
  const cam = state.cam;
  g.save();
  g.translate(-cam.x, -cam.y);
  drawGround(g, cam);
  drawRiver(g, t);
  drawRoads(g);
  drawBridges(g);
  drawNature(g, state, cam);
  drawCollectibles(g, state, t);
  drawHouses(g, state, cam);
  for (const lm of LANDMARKS) drawLandmark(g, lm, state, t);
  drawSheep(g, state, t);
  drawPeople(g, state, t);
  drawHorse(g, state, t);
  drawPlayer(g, state, t);
  drawBirds(g, state, t);
  g.restore();
  drawWeather(g, state, t);
}

function drawGround(g, cam) {
  const step = 160;
  const x0 = Math.max(0, Math.floor(cam.x / step) * step);
  const y0 = Math.max(0, Math.floor(cam.y / step) * step);
  for (let y = y0; y < cam.y + VIEW_H + step && y < WORLD_H; y += step) {
    for (let x = x0; x < cam.x + VIEW_W + step && x < WORLD_W; x += step) {
      g.fillStyle = groundColor(x + step / 2, y + step / 2);
      g.fillRect(x, y, step + 1, step + 1);
    }
  }
  // Beyond the Vale: deep water to the south, dark hills elsewhere.
  g.fillStyle = '#2e5f7a';
  g.fillRect(-400, WORLD_H, WORLD_W + 800, 500);
  g.fillStyle = '#3d5a3a';
  g.fillRect(-400, -400, WORLD_W + 800, 400);
  g.fillRect(-400, 0, 400, WORLD_H);
  g.fillRect(WORLD_W, 0, 400, WORLD_H);
}

function drawRiver(g, t) {
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const [width, color] of [[150, '#7fb6c9'], [118, '#4f93b5'], [70, '#3d7ea3']]) {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    RIVER.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
  }
  // Moving sparkle so the water reads as flowing south.
  g.fillStyle = 'rgba(255,255,255,0.5)';
  for (let i = 0; i < 60; i++) {
    const y = ((i * 173 + t * 55) % (WORLD_H + 200)) - 100;
    const x = riverXAt(y) + Math.sin(i * 7.3) * 38;
    g.fillRect(x, y, 14, 2.5);
  }
  // Sarn Falls: white water over the black shelf.
  const fy = 900;
  const fx = riverXAt(fy);
  g.fillStyle = '#eaf6fb';
  for (let i = 0; i < 5; i++) {
    g.fillRect(fx - 52 + i * 22, fy - 10 + Math.sin(t * 6 + i) * 3, 15, 64);
  }
  g.fillStyle = 'rgba(255,255,255,0.65)';
  g.beginPath();
  g.ellipse(fx, fy + 72, 86, 20, 0, 0, Math.PI * 2);
  g.fill();
}

function drawRoads(g) {
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const road of ROADS) {
    g.strokeStyle = '#c9b183';
    g.lineWidth = 34;
    g.beginPath();
    road.pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
    g.strokeStyle = '#bfa677';
    g.lineWidth = 22;
    g.stroke();
  }
  // Wheel ruts down the middle of every road.
  g.strokeStyle = 'rgba(120,96,58,0.35)';
  g.lineWidth = 3;
  g.setLineDash([16, 20]);
  for (const road of ROADS) {
    g.beginPath();
    road.pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
  }
  g.setLineDash([]);
}

function drawBridges(g) {
  for (const b of BRIDGES) {
    g.fillStyle = '#8a6a44';
    g.fillRect(b.x - 95, b.y - 26, 190, 52);
    g.fillStyle = '#a37f52';
    for (let i = 0; i < 9; i++) g.fillRect(b.x - 90 + i * 21, b.y - 24, 16, 48);
    g.fillStyle = '#6e5433';
    g.fillRect(b.x - 95, b.y - 32, 190, 7);
    g.fillRect(b.x - 95, b.y + 25, 190, 7);
  }
}

function inView(x, y, cam, pad) {
  return x > cam.x - pad && x < cam.x + VIEW_W + pad &&
         y > cam.y - pad && y < cam.y + VIEW_H + pad;
}

function drawNature(g, state, cam) {
  const { trees, rocks, flowers } = state.nature;
  for (const f of flowers) {
    if (!inView(f.x, f.y, cam, 20)) continue;
    g.fillStyle = ['#e8d44d', '#e88bb0', '#f2f2f2', '#b48ce8'][Math.floor(f.tone * 4)];
    g.beginPath();
    g.arc(f.x, f.y, 3.2, 0, Math.PI * 2);
    g.fill();
  }
  for (const r of rocks) {
    if (!inView(r.x, r.y, cam, 40)) continue;
    const s = r.s * 15;
    g.fillStyle = r.tone > 0.5 ? '#8d9299' : '#7c8288';
    g.beginPath();
    g.ellipse(r.x, r.y, s, s * 0.72, r.tone * 3, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.18)';
    g.beginPath();
    g.ellipse(r.x - s * 0.25, r.y - s * 0.25, s * 0.5, s * 0.32, 0, 0, Math.PI * 2);
    g.fill();
  }
  const sorted = trees.filter((tr) => inView(tr.x, tr.y, cam, 70))
                      .sort((a, b) => a.y - b.y);
  for (const tr of sorted) drawTree(g, tr, state);
}

function drawTree(g, tr, state) {
  const s = tr.s;
  const sway = Math.sin(state.time * 0.9 + tr.x * 0.01) * 2.2;
  g.fillStyle = 'rgba(30,50,25,0.25)';
  g.beginPath();
  g.ellipse(tr.x + 6, tr.y + 8, 26 * s, 10 * s, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#6b4a2f';
  g.fillRect(tr.x - 3.5 * s, tr.y - 16 * s, 7 * s, 20 * s);
  const greens = ['#3f7a3a', '#4c8a42', '#5c9a4a', '#2f6b46'];
  const base = greens[Math.floor(tr.tone * greens.length)];
  g.fillStyle = base;
  for (const [dx, dy, r] of [[0, -38, 27], [-19, -24, 19], [19, -24, 19], [0, -18, 21]]) {
    g.beginPath();
    g.arc(tr.x + dx * s + sway, tr.y + dy * s, r * s, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = 'rgba(255,255,220,0.16)';
  g.beginPath();
  g.arc(tr.x - 9 * s + sway, tr.y - 44 * s, 13 * s, 0, Math.PI * 2);
  g.fill();
}

function drawCollectibles(g, state, t) {
  for (const item of state.collectibles) {
    if (item.taken || !inView(item.x, item.y, state.cam, 40)) continue;
    const bob = Math.sin(t * 2.4 + item.x * 0.05) * 3;
    g.fillStyle = 'rgba(255,240,180,0.35)';
    g.beginPath();
    g.arc(item.x, item.y - 8 + bob, 17 + Math.sin(t * 3) * 3, 0, Math.PI * 2);
    g.fill();
    if (item.kind === 'waystone') {
      g.fillStyle = '#9aa3ab';
      g.fillRect(item.x - 7, item.y - 26 + bob, 14, 28);
      g.fillStyle = '#ffd75e';
      g.beginPath();
      g.arc(item.x, item.y - 17 + bob, 4, 0, Math.PI * 2);
      g.fill();
    } else if (item.kind === 'plum') {
      g.fillStyle = '#7a3a8c';
      g.beginPath();
      g.arc(item.x, item.y - 10 + bob, 9, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#4c8a42';
      g.ellipse(item.x + 6, item.y - 19 + bob, 7, 3.5, -0.6, 0, Math.PI * 2);
      g.fill();
    } else if (item.kind === 'letter') {
      g.fillStyle = '#f4ecd8';
      g.fillRect(item.x - 13, item.y - 18 + bob, 26, 17);
      g.strokeStyle = '#b09a6a';
      g.strokeRect(item.x - 13, item.y - 18 + bob, 26, 17);
      g.fillStyle = '#c94f4f';
      g.beginPath();
      g.arc(item.x, item.y - 9 + bob, 4, 0, Math.PI * 2);
      g.fill();
    } else {
      g.strokeStyle = '#3f9a5a';
      g.lineWidth = 3;
      for (let i = -1; i <= 1; i++) {
        g.beginPath();
        g.moveTo(item.x + i * 6, item.y + 2);
        g.quadraticCurveTo(item.x + i * 9, item.y - 14 + bob,
                           item.x + i * 13, item.y - 20 + bob);
        g.stroke();
      }
    }
  }
}

function drawHouses(g, state, cam) {
  const sorted = state.houses.filter((h) => inView(h.x, h.y, cam, 120))
                             .sort((a, b) => a.y - b.y);
  for (const h of sorted) {
    g.fillStyle = 'rgba(30,40,25,0.28)';
    g.fillRect(h.x - h.w / 2 + 7, h.y - h.h / 2 + 10, h.w, h.h);
    g.fillStyle = h.tone > 0.5 ? '#e6d9bd' : '#dcc7a4';
    g.fillRect(h.x - h.w / 2, h.y - h.h / 2, h.w, h.h);
    g.fillStyle = h.roof;
    g.beginPath();
    g.moveTo(h.x - h.w / 2 - 7, h.y - h.h / 2 + 4);
    g.lineTo(h.x, h.y - h.h / 2 - 26);
    g.lineTo(h.x + h.w / 2 + 7, h.y - h.h / 2 + 4);
    g.closePath();
    g.fill();
    g.fillStyle = '#6b4a2f';
    g.fillRect(h.x - 7, h.y + h.h / 2 - 24, 14, 24);
    g.fillStyle = state.daylight < 0.45 ? '#ffd75e' : '#9fc4d8';
    g.fillRect(h.x - h.w / 2 + 10, h.y - 6, 12, 12);
    g.fillRect(h.x + h.w / 2 - 22, h.y - 6, 12, 12);
  }
}

// Each landmark is drawn to be recognised from its silhouette alone:
// that is what makes navigation by eye, not by marker, possible.
function drawLandmark(g, lm, state, t) {
  if (!inView(lm.x, lm.y, state.cam, 320)) return;
  const rung = state.bells.has(lm.id);
  g.save();
  g.translate(lm.x, lm.y);
  if (lm.kind === 'lighthouse') {
    g.fillStyle = '#e8e3d5';
    g.beginPath();
    g.moveTo(-26, 60); g.lineTo(-16, -150); g.lineTo(16, -150); g.lineTo(26, 60);
    g.closePath(); g.fill();
    g.fillStyle = '#c94f4f';
    g.fillRect(-21, -60, 42, 34);
    g.fillRect(-18, -122, 36, 30);
    g.fillStyle = '#333a45';
    g.fillRect(-20, -172, 40, 24);
    const glow = 0.55 + Math.sin(t * 1.4) * 0.3;
    g.fillStyle = `rgba(255,215,94,${glow})`;
    g.beginPath(); g.arc(0, -160, 11, 0, Math.PI * 2); g.fill();
    if (state.daylight < 0.5) {
      const a = t * 0.35;
      const grad = g.createLinearGradient(0, -160, Math.cos(a) * 420, -160 + Math.sin(a) * 120);
      grad.addColorStop(0, 'rgba(255,230,150,0.35)');
      grad.addColorStop(1, 'rgba(255,230,150,0)');
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(0, -160);
      g.lineTo(Math.cos(a - 0.09) * 430, -160 + Math.sin(a - 0.09) * 430);
      g.lineTo(Math.cos(a + 0.09) * 430, -160 + Math.sin(a + 0.09) * 430);
      g.closePath(); g.fill();
    }
  } else if (lm.kind === 'castle') {
    g.fillStyle = '#8d9299';
    g.fillRect(-95, -40, 190, 105);
    g.fillRect(-120, -110, 52, 175);
    g.fillRect(68, -110, 52, 175);
    g.fillStyle = '#6e747c';
    for (let i = 0; i < 7; i++) g.fillRect(-95 + i * 28, -56, 16, 18);
    g.fillStyle = '#4a4f57';
    g.beginPath();
    g.moveTo(-128, -110); g.lineTo(-94, -162); g.lineTo(-60, -110); g.closePath(); g.fill();
    g.beginPath();
    g.moveTo(60, -110); g.lineTo(94, -162); g.lineTo(128, -110); g.closePath(); g.fill();
    g.fillStyle = '#3a2e22';
    g.beginPath(); g.arc(0, 65, 26, Math.PI, 0); g.fill();
    g.fillRect(-26, 40, 52, 25);
    // The thorn hedge, flowering once the bell has rung.
    g.fillStyle = rung ? '#4c8a42' : '#39513a';
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      g.beginPath();
      g.arc(Math.cos(a) * 165, 30 + Math.sin(a) * 78, 24, 0, Math.PI * 2);
      g.fill();
    }
    if (rung) {
      g.fillStyle = '#e88bb0';
      for (let i = 0; i < 40; i++) {
        const a = hash2(i, 7) * Math.PI * 2;
        g.beginPath();
        g.arc(Math.cos(a) * 165, 30 + Math.sin(a) * 78, 3.4, 0, Math.PI * 2);
        g.fill();
      }
    }
  } else if (lm.kind === 'windmill') {
    g.fillStyle = '#e6d9bd';
    g.beginPath();
    g.moveTo(-30, 55); g.lineTo(-18, -80); g.lineTo(18, -80); g.lineTo(30, 55);
    g.closePath(); g.fill();
    g.fillStyle = '#a24b38';
    g.beginPath();
    g.moveTo(-24, -80); g.lineTo(0, -112); g.lineTo(24, -80); g.closePath(); g.fill();
    g.save();
    g.translate(0, -78);
    g.rotate(t * 0.45);
    g.fillStyle = '#f4ecd8';
    for (let i = 0; i < 4; i++) {
      g.rotate(Math.PI / 2);
      g.fillRect(6, -7, 78, 15);
    }
    g.restore();
  } else if (lm.kind === 'stones') {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const sx = Math.cos(a) * 105, sy = Math.sin(a) * 68;
      const hgt = 52 + hash2(i, 3) * 30;
      g.fillStyle = i % 2 ? '#7c8288' : '#8d9299';
      g.fillRect(sx - 13, sy - hgt, 26, hgt);
      g.fillStyle = 'rgba(255,255,255,0.15)';
      g.fillRect(sx - 13, sy - hgt, 8, hgt);
    }
  } else if (lm.kind === 'quarry') {
    for (let i = 0; i < 4; i++) {
      g.fillStyle = ['#cfd4d8', '#bcc3c9', '#a9b2ba', '#96a2ac'][i];
      g.beginPath();
      g.ellipse(0, 10 + i * 8, 230 - i * 44, 120 - i * 22, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#4f93b5';
    g.beginPath(); g.ellipse(0, 34, 96, 46, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#6e5433';
    g.lineWidth = 7;
    g.beginPath();
    g.moveTo(120, 40); g.lineTo(120, -130); g.lineTo(-30, -130);
    g.stroke();
    g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(-30, -130); g.lineTo(-30, -84); g.stroke();
  } else if (lm.kind === 'grove') {
    for (let i = 0; i < 18; i++) {
      const a = hash2(i, 11) * Math.PI * 2;
      const d = 60 + hash2(i, 12) * 130;
      const lx = Math.cos(a) * d, ly = Math.sin(a) * d * 0.75 - 46;
      const sway = Math.sin(t * 1.6 + i) * 4;
      g.fillStyle = ['#e88b4d', '#e8d44d', '#e88bb0'][i % 3];
      g.beginPath();
      g.ellipse(lx + sway, ly, 10, 13, 0, 0, Math.PI * 2);
      g.fill();
      if (state.daylight < 0.55) {
        g.fillStyle = 'rgba(255,200,110,0.22)';
        g.beginPath(); g.arc(lx + sway, ly, 26, 0, Math.PI * 2); g.fill();
      }
    }
  } else if (lm.kind === 'market') {
    const cols = ['#c94f4f', '#4f7ac9', '#c9a44f', '#4fc98a', '#8c5a7a', '#e88b4d', '#5d6e7e'];
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const sx = Math.cos(a) * 105, sy = Math.sin(a) * 72;
      g.fillStyle = '#8a6a44';
      g.fillRect(sx - 30, sy, 60, 26);
      g.fillStyle = cols[i];
      g.beginPath();
      g.moveTo(sx - 38, sy + 2); g.lineTo(sx, sy - 30); g.lineTo(sx + 38, sy + 2);
      g.closePath(); g.fill();
    }
  } else if (lm.kind === 'forge') {
    g.fillStyle = '#5a4636';
    g.fillRect(-70, -30, 140, 90);
    g.fillStyle = '#3d2f24';
    g.beginPath();
    g.moveTo(-82, -30); g.lineTo(0, -82); g.lineTo(82, -30); g.closePath(); g.fill();
    g.fillStyle = '#7c6a58';
    g.fillRect(38, -118, 26, 70);
    for (let i = 0; i < 6; i++) {
      const ph = (t * 0.25 + i / 6) % 1;
      g.fillStyle = `rgba(220,220,225,${0.5 * (1 - ph)})`;
      g.beginPath();
      g.arc(51 + ph * 46, -124 - ph * 74, 10 + ph * 20, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#ff9a3d';
    g.fillRect(-18, 18, 36, 42);
  } else if (lm.kind === 'falls') {
    g.fillStyle = '#4a4f57';
    g.fillRect(-95, -34, 42, 60);
    g.fillRect(53, -34, 42, 60);
  }
  // Bell towers: a stone post and arch at every bell landmark, golden
  // once rung, so progress is visible in the world itself.
  if (lm.bell) {
    const bx = lm.kind === 'lighthouse' ? 86 : lm.kind === 'quarry' ? -30 : 0;
    const by = lm.kind === 'quarry' ? -60 : lm.kind === 'castle' ? -118 : -96;
    if (lm.kind !== 'quarry' && lm.kind !== 'castle') {
      g.fillStyle = '#9aa3ab';
      g.fillRect(bx - 30, by, 13, 110);
      g.fillRect(bx + 17, by, 13, 110);
      g.fillStyle = '#7c8288';
      g.beginPath();
      g.moveTo(bx - 42, by + 4); g.lineTo(bx, by - 34); g.lineTo(bx + 42, by + 4);
      g.closePath(); g.fill();
    }
    const swing = rung ? Math.sin(t * 2.2) * 0.16 : 0;
    g.save();
    g.translate(bx, by + 8);
    g.rotate(swing);
    g.fillStyle = rung ? '#ffd75e' : '#b8a888';
    g.beginPath();
    g.moveTo(-16, 30);
    g.quadraticCurveTo(-15, 2, -6, -4);
    g.lineTo(6, -4);
    g.quadraticCurveTo(15, 2, 16, 30);
    g.closePath(); g.fill();
    g.fillRect(-19, 30, 38, 6);
    g.beginPath(); g.arc(0, 42, 5, 0, Math.PI * 2); g.fill();
    g.restore();
    if (rung) {
      g.strokeStyle = 'rgba(255,215,94,0.4)';
      g.lineWidth = 2.5;
      for (let i = 0; i < 2; i++) {
        const rr = ((t * 26 + i * 34) % 68) + 14;
        g.globalAlpha = 1 - rr / 82;
        g.beginPath(); g.arc(bx, by + 22, rr, 0, Math.PI * 2); g.stroke();
      }
      g.globalAlpha = 1;
    }
  }
  // Name plate, readable as you approach.
  const dist = Math.hypot(state.player.x - lm.x, state.player.y - lm.y);
  if (dist < 620 || state.shot) {
    g.font = '600 19px Georgia, serif';
    g.textAlign = 'center';
    const w = g.measureText(lm.name).width + 26;
    g.fillStyle = 'rgba(20,28,36,0.72)';
    roundRect(g, -w / 2, 78, w, 30, 8);
    g.fill();
    g.fillStyle = '#f4ecd8';
    g.fillText(lm.name, 0, 99);
  }
  g.restore();
}

export function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function drawSheep(g, state, t) {
  for (const s of state.sheep) {
    if (!inView(s.x, s.y, state.cam, 50)) continue;
    const graze = Math.sin(t * 0.8 + s.phase) > 0.3;
    g.fillStyle = 'rgba(30,50,25,0.22)';
    g.beginPath(); g.ellipse(s.x + 3, s.y + 8, 17, 6, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#f2ede0';
    for (const [dx, dy, r] of [[0, 0, 15], [-11, 2, 11], [11, 2, 11], [0, -7, 12]]) {
      g.beginPath(); g.arc(s.x + dx, s.y + dy, r, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = '#4a4038';
    g.beginPath();
    g.ellipse(s.x + 17, s.y + (graze ? 8 : -2), 6.5, 5, 0, 0, Math.PI * 2);
    g.fill();
  }
}

function drawPersonFigure(g, x, y, hue, t, phase, walking) {
  const bob = walking ? Math.abs(Math.sin(t * 9 + phase)) * 3.4 : Math.sin(t * 2 + phase) * 1.1;
  g.fillStyle = 'rgba(30,40,25,0.3)';
  g.beginPath(); g.ellipse(x, y + 15, 13, 5, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = hue;
  g.beginPath();
  g.moveTo(x - 10, y + 15 - bob);
  g.quadraticCurveTo(x - 11, y - 12 - bob, x, y - 14 - bob);
  g.quadraticCurveTo(x + 11, y - 12 - bob, x + 10, y + 15 - bob);
  g.closePath(); g.fill();
  g.fillStyle = '#e8c39a';
  g.beginPath(); g.arc(x, y - 21 - bob, 8.5, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#5a4636';
  g.beginPath(); g.arc(x, y - 25 - bob, 8.5, Math.PI, 0); g.fill();
}

function drawPeople(g, state, t) {
  for (const p of state.people) {
    if (!inView(p.x, p.y, state.cam, 60)) continue;
    drawPersonFigure(g, p.x, p.y, p.hue, t, p.phase, p.walking);
    const near = Math.hypot(state.player.x - p.x, state.player.y - p.y) < 120;
    if (near || state.shot) {
      g.font = '600 14px Georgia, serif';
      g.textAlign = 'center';
      const w = g.measureText(p.name).width + 18;
      g.fillStyle = 'rgba(20,28,36,0.7)';
      roundRect(g, p.x - w / 2, p.y - 58, w, 23, 6);
      g.fill();
      g.fillStyle = '#f4ecd8';
      g.fillText(p.name, p.x, p.y - 42);
      if (near && !state.dialogue) {
        g.fillStyle = '#ffd75e';
        g.font = '700 15px Georgia, serif';
        g.fillText('E — talk', p.x, p.y - 66);
      }
    }
  }
}

function drawHorse(g, state, t) {
  const h = state.horse;
  if (state.mounted) return; // drawn under the rider instead
  if (!inView(h.x, h.y, state.cam, 90)) return;
  drawHorseFigure(g, h.x, h.y, h.dir, t, 0, false);
  const near = Math.hypot(state.player.x - h.x, state.player.y - h.y) < 110;
  if (near && !state.dialogue) {
    g.font = '700 15px Georgia, serif';
    g.textAlign = 'center';
    g.fillStyle = '#ffd75e';
    g.fillText('F — ride Bramble', h.x, h.y - 52);
  }
}

function drawHorseFigure(g, x, y, dir, t, speed, gallop) {
  const legSwing = gallop ? Math.sin(t * 11) * 13 : Math.sin(t * 1.4) * 1.5;
  g.save();
  g.translate(x, y);
  g.scale(dir, 1);
  g.fillStyle = 'rgba(30,40,25,0.3)';
  g.beginPath(); g.ellipse(0, 22, 42, 9, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#5d4030';
  g.lineWidth = 7;
  g.lineCap = 'round';
  for (const [lx, ph] of [[-26, 0], [-16, Math.PI], [24, Math.PI], [33, 0]]) {
    g.beginPath();
    g.moveTo(lx, 8);
    g.lineTo(lx + Math.sin(t * 11 + ph) * (gallop ? 12 : 0) + legSwing * 0.2, 30);
    g.stroke();
  }
  g.fillStyle = '#7a5240';
  g.beginPath(); g.ellipse(0, 0, 40, 19, 0, 0, Math.PI * 2); g.fill();
  g.beginPath();
  g.moveTo(28, -8);
  g.quadraticCurveTo(48, -30, 58, -34);
  g.lineTo(74, -26);
  g.quadraticCurveTo(60, -12, 44, 6);
  g.closePath(); g.fill();
  g.fillStyle = '#4a3226';
  g.beginPath();
  g.moveTo(30, -14);
  g.quadraticCurveTo(46, -36, 56, -38);
  g.quadraticCurveTo(44, -22, 38, -4);
  g.closePath(); g.fill();
  // Tail, streaming when galloping.
  g.strokeStyle = '#4a3226';
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(-38, -6);
  g.quadraticCurveTo(-52 - speed * 0.05, 8, -48 - speed * 0.08, 26);
  g.stroke();
  g.fillStyle = '#2e2018';
  g.beginPath(); g.arc(63, -28, 2.6, 0, Math.PI * 2); g.fill();
  // Saddle and blanket.
  g.fillStyle = '#c94f4f';
  g.fillRect(-16, -17, 34, 15);
  g.fillStyle = '#6b4a2f';
  g.fillRect(-12, -22, 27, 9);
  g.restore();
}

function drawPlayer(g, state, t) {
  const p = state.player;
  const speed = Math.hypot(p.vx, p.vy);
  if (state.mounted) {
    drawHorseFigure(g, p.x, p.y + 6, p.dir, t, speed, speed > 60);
    drawPersonFigure(g, p.x, p.y - 34, '#2e6e6a', t, 0, false);
    // The courier's satchel and scarf, streaming with speed.
    g.fillStyle = '#c9a44f';
    g.fillRect(p.x - 14, p.y - 34, 12, 14);
    g.strokeStyle = '#e8b84d';
    g.lineWidth = 5;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(p.x, p.y - 52);
    g.quadraticCurveTo(p.x - p.dir * (14 + speed * 0.02), p.y - 48 + Math.sin(t * 7) * 3,
                       p.x - p.dir * (26 + speed * 0.035), p.y - 40 + Math.sin(t * 7 + 1) * 4);
    g.stroke();
    return;
  }
  drawPersonFigure(g, p.x, p.y, '#2e6e6a', t, 0, speed > 20);
  g.fillStyle = '#c9a44f';
  g.fillRect(p.x - 15, p.y - 6, 12, 14);
  g.strokeStyle = '#e8b84d';
  g.lineWidth = 5;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(p.x, p.y - 18);
  g.quadraticCurveTo(p.x - p.dir * (12 + speed * 0.04), p.y - 14 + Math.sin(t * 7) * 3,
                     p.x - p.dir * (24 + speed * 0.07), p.y - 6 + Math.sin(t * 7 + 1) * 4);
  g.stroke();
}

function drawBirds(g, state, t) {
  g.strokeStyle = 'rgba(35,45,55,0.75)';
  g.lineWidth = 2.4;
  g.lineCap = 'round';
  for (const b of state.birds) {
    const a = t * b.speed + b.phase;
    const x = b.cx + Math.cos(a) * b.r;
    const y = b.cy + Math.sin(a) * b.r * 0.6;
    if (!inView(x, y, state.cam, 40)) continue;
    const flap = Math.sin(t * 9 + b.phase * 4) * 5;
    g.beginPath();
    g.moveTo(x - 11, y - flap);
    g.quadraticCurveTo(x - 4, y + 3, x, y);
    g.quadraticCurveTo(x + 4, y + 3, x + 11, y - flap);
    g.stroke();
  }
}

// Day cycle tint, drifting cloud shadows and the fen mist.
function drawWeather(g, state, t) {
  const d = state.daylight;
  if (d < 0.92) {
    g.fillStyle = `rgba(24,32,72,${(0.92 - d) * 0.52})`;
    g.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  if (d > 0.25 && d < 0.62) {
    g.fillStyle = 'rgba(255,150,80,0.10)';
    g.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  g.fillStyle = 'rgba(40,60,40,0.10)';
  for (let i = 0; i < 5; i++) {
    const cx = ((i * 977 + t * 14) % (VIEW_W + 700)) - 350;
    const cy = (i * 389) % VIEW_H;
    g.beginPath();
    g.ellipse(cx, cy, 300, 90, 0, 0, Math.PI * 2);
    g.fill();
  }
  // Fen mist thickens the further into the north-west you ride.
  const fen = Math.max(0, 1 - Math.hypot(state.player.x - 900, state.player.y - 800) / 1200);
  if (fen > 0.05) {
    g.fillStyle = `rgba(225,235,238,${fen * 0.34})`;
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    g.fillStyle = 'rgba(240,248,250,0.20)';
    for (let i = 0; i < 7; i++) {
      const mx = ((i * 431 + t * 22) % (VIEW_W + 500)) - 250;
      g.beginPath();
      g.ellipse(mx, 90 + i * 92, 260, 44, 0, 0, Math.PI * 2);
      g.fill();
    }
  }
}

// ---- Interface -----------------------------------------------------------

export function drawHud(g, state, t) {
  const p = state.player;
  // Quest card, top-left.
  g.fillStyle = 'rgba(18,26,34,0.78)';
  roundRect(g, 18, 18, 356, state.quest ? 104 : 76, 12);
  g.fill();
  g.strokeStyle = 'rgba(255,215,94,0.45)';
  g.lineWidth = 1.5;
  g.stroke();
  g.textAlign = 'left';
  g.fillStyle = '#ffd75e';
  g.font = '700 15px Georgia, serif';
  g.fillText('WAYFARER VALE', 36, 44);
  g.fillStyle = '#f4ecd8';
  g.font = '600 19px Georgia, serif';
  g.fillText(state.quest ? state.quest.title : 'The round is complete', 36, 70);
  g.font = '15px Georgia, serif';
  g.fillStyle = '#cfd8de';
  const line = state.quest ? state.quest.text
    : 'All seven bells ring. The Vale is yours to wander.';
  wrapText(g, line, 36, 94, 322, 19, 2);
  // Bells and purse, under the quest card.
  const bells = state.bells.size;
  g.fillStyle = 'rgba(18,26,34,0.78)';
  roundRect(g, 18, state.quest ? 132 : 104, 356, 42, 10);
  g.fill();
  for (let i = 0; i < 7; i++) {
    const x = 46 + i * 34;
    const y = (state.quest ? 132 : 104) + 21;
    g.fillStyle = i < bells ? '#ffd75e' : 'rgba(200,205,210,0.35)';
    g.beginPath();
    g.moveTo(x - 9, y + 8);
    g.quadraticCurveTo(x - 8, y - 8, x, y - 11);
    g.quadraticCurveTo(x + 8, y - 8, x + 9, y + 8);
    g.closePath(); g.fill();
    g.fillRect(x - 11, y + 8, 22, 3.5);
  }
  g.fillStyle = '#f4ecd8';
  g.font = '600 16px Georgia, serif';
  g.fillText(`${bells}/7 · ${state.coins}c`, 282, (state.quest ? 132 : 104) + 27);
  // Stamina and the clock, bottom-left.
  g.fillStyle = 'rgba(18,26,34,0.7)';
  roundRect(g, 18, VIEW_H - 64, 250, 46, 10);
  g.fill();
  g.fillStyle = '#cfd8de';
  g.font = '13px Georgia, serif';
  g.fillText(state.mounted ? 'Bramble\u2019s wind' : 'Stamina', 32, VIEW_H - 42);
  g.fillStyle = 'rgba(255,255,255,0.18)';
  roundRect(g, 32, VIEW_H - 36, 190, 9, 4);
  g.fill();
  g.fillStyle = state.stamina > 0.25 ? '#7fd08a' : '#e88b4d';
  roundRect(g, 32, VIEW_H - 36, 190 * Math.max(0, state.stamina), 9, 4);
  g.fill();
  g.fillStyle = '#f4ecd8';
  g.font = '600 15px Georgia, serif';
  g.fillText(clockText(state), 228, VIEW_H - 28);
  // Compass ribbon, top-centre, with the quest target marked.
  drawCompass(g, state);
  drawMinimap(g, state, t);
  // Controls hint, bottom-right, fading once you are under way.
  if (state.hintAlpha > 0.02) {
    g.globalAlpha = state.hintAlpha;
    g.fillStyle = 'rgba(18,26,34,0.78)';
    roundRect(g, VIEW_W - 438, VIEW_H - 64, 420, 46, 10);
    g.fill();
    g.fillStyle = '#f4ecd8';
    g.font = '15px Georgia, serif';
    g.textAlign = 'center';
    g.fillText('WASD move · Shift sprint · E talk / ring · F horse · M map',
               VIEW_W - 228, VIEW_H - 36);
    g.globalAlpha = 1;
  }
  // Toast messages rise and fade at the bottom centre.
  if (state.toast && state.toast.until > t) {
    const a = Math.min(1, (state.toast.until - t) / 0.6);
    g.globalAlpha = a;
    g.font = '600 19px Georgia, serif';
    const w = g.measureText(state.toast.text).width + 44;
    g.fillStyle = 'rgba(18,26,34,0.85)';
    roundRect(g, (VIEW_W - w) / 2, VIEW_H - 128, w, 42, 10);
    g.fill();
    g.strokeStyle = 'rgba(255,215,94,0.5)';
    g.stroke();
    g.fillStyle = '#f4ecd8';
    g.textAlign = 'center';
    g.fillText(state.toast.text, VIEW_W / 2, VIEW_H - 101);
    g.globalAlpha = 1;
  }
  void p;
}

function clockText(state) {
  const mins = Math.floor(state.dayT * 24 * 60);
  const hh = String(Math.floor(mins / 60)).padStart(2, '0');
  const mm = String(mins % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

function drawCompass(g, state) {
  const cx = VIEW_W / 2;
  g.fillStyle = 'rgba(18,26,34,0.72)';
  roundRect(g, cx - 210, 16, 420, 40, 10);
  g.fill();
  const heading = state.heading; // radians, 0 = east
  const dirs = [['E', 0], ['SE', Math.PI / 4], ['S', Math.PI / 2], ['SW', 3 * Math.PI / 4],
                ['W', Math.PI], ['NW', -3 * Math.PI / 4], ['N', -Math.PI / 2], ['NE', -Math.PI / 4]];
  g.textAlign = 'center';
  for (const [label, ang] of dirs) {
    let rel = ang - heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    if (Math.abs(rel) > 1.15) continue;
    const x = cx + rel * 175;
    g.fillStyle = label.length === 1 ? '#ffd75e' : '#cfd8de';
    g.font = label.length === 1 ? '700 17px Georgia, serif' : '13px Georgia, serif';
    g.fillText(label, x, 42);
  }
  if (state.questTarget) {
    const dx = state.questTarget.x - state.player.x;
    const dy = state.questTarget.y - state.player.y;
    let rel = Math.atan2(dy, dx) - heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    const x = cx + Math.max(-1.15, Math.min(1.15, rel)) * 175;
    const dist = Math.round(Math.hypot(dx, dy) / 10);
    g.fillStyle = '#ffd75e';
    g.beginPath();
    g.moveTo(x, 50); g.lineTo(x - 6, 60); g.lineTo(x + 6, 60);
    g.closePath(); g.fill();
    g.font = '600 13px Georgia, serif';
    g.fillText(`${dist} m`, x, 74);
  }
  g.fillStyle = '#f4ecd8';
  g.fillRect(cx - 1, 20, 2, 12);
}

function drawMinimap(g, state, t) {
  const size = 196;
  const x0 = VIEW_W - size - 18;
  const y0 = 18;
  const scale = size / WORLD_W;
  g.save();
  g.fillStyle = 'rgba(18,26,34,0.82)';
  roundRect(g, x0 - 8, y0 - 8, size + 16, size * (WORLD_H / WORLD_W) + 16, 12);
  g.fill();
  g.strokeStyle = 'rgba(255,215,94,0.45)';
  g.stroke();
  g.beginPath();
  roundRect(g, x0, y0, size, size * (WORLD_H / WORLD_W), 7);
  g.clip();
  g.fillStyle = '#6f9a58';
  g.fillRect(x0, y0, size, size * (WORLD_H / WORLD_W));
  g.fillStyle = '#8a7a4a';
  g.fillRect(x0 + size * 0.72, y0, size * 0.28, size * 0.3);
  g.strokeStyle = '#4f93b5';
  g.lineWidth = 4;
  g.beginPath();
  RIVER.forEach(([x, y], i) => {
    const px = x0 + x * scale, py = y0 + y * scale;
    i ? g.lineTo(px, py) : g.moveTo(px, py);
  });
  g.stroke();
  g.strokeStyle = 'rgba(220,196,150,0.85)';
  g.lineWidth = 1.6;
  for (const road of ROADS) {
    g.beginPath();
    road.pts.forEach(([x, y], i) => {
      const px = x0 + x * scale, py = y0 + y * scale;
      i ? g.lineTo(px, py) : g.moveTo(px, py);
    });
    g.stroke();
  }
  for (const lm of LANDMARKS) {
    const px = x0 + lm.x * scale, py = y0 + lm.y * scale;
    g.fillStyle = state.bells.has(lm.id) ? '#ffd75e'
      : lm.bell ? '#f4ecd8' : 'rgba(244,236,216,0.55)';
    g.beginPath();
    g.arc(px, py, lm.bell ? 3.6 : 2.4, 0, Math.PI * 2);
    g.fill();
  }
  if (state.questTarget) {
    const px = x0 + state.questTarget.x * scale;
    const py = y0 + state.questTarget.y * scale;
    g.strokeStyle = '#ffd75e';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(px, py, 7 + Math.sin(t * 4) * 2.4, 0, Math.PI * 2);
    g.stroke();
  }
  // Player arrow.
  const px = x0 + state.player.x * scale;
  const py = y0 + state.player.y * scale;
  g.save();
  g.translate(px, py);
  g.rotate(state.heading);
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.moveTo(8, 0); g.lineTo(-5, -5); g.lineTo(-2.5, 0); g.lineTo(-5, 5);
  g.closePath(); g.fill();
  g.restore();
  g.restore();
}

// The full map: parchment, named landmarks, the route you have travelled.
export function drawFullMap(g, state) {
  g.fillStyle = 'rgba(12,18,24,0.88)';
  g.fillRect(0, 0, VIEW_W, VIEW_H);
  const mw = 900, mh = mw * (WORLD_H / WORLD_W);
  const x0 = (VIEW_W - mw) / 2, y0 = (VIEW_H - mh) / 2 + 14;
  const scale = mw / WORLD_W;
  g.fillStyle = '#e9dcbc';
  roundRect(g, x0 - 14, y0 - 44, mw + 28, mh + 74, 14);
  g.fill();
  g.fillStyle = '#4a3a26';
  g.font = '700 26px Georgia, serif';
  g.textAlign = 'center';
  g.fillText('THE VALE OF SEVEN BELLS', VIEW_W / 2, y0 - 12);
  g.save();
  g.beginPath();
  roundRect(g, x0, y0, mw, mh, 8);
  g.clip();
  g.fillStyle = '#9db877';
  g.fillRect(x0, y0, mw, mh);
  g.fillStyle = 'rgba(160,120,80,0.55)';
  g.beginPath(); g.ellipse(x0 + 4400 * scale, y0 + 650 * scale, 250, 150, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(150,180,170,0.6)';
  g.beginPath(); g.ellipse(x0 + 900 * scale, y0 + 800 * scale, 240, 160, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#7fb6c9';
  g.fillRect(x0, y0 + WORLD_H * scale - 6, mw, 30);
  g.strokeStyle = '#4f93b5';
  g.lineWidth = 11;
  g.lineCap = 'round';
  g.beginPath();
  RIVER.forEach(([x, y], i) => {
    const px = x0 + x * scale, py = y0 + y * scale;
    i ? g.lineTo(px, py) : g.moveTo(px, py);
  });
  g.stroke();
  g.strokeStyle = '#c9b183';
  g.lineWidth = 5;
  for (const road of ROADS) {
    g.beginPath();
    road.pts.forEach(([x, y], i) => {
      const px = x0 + x * scale, py = y0 + y * scale;
      i ? g.lineTo(px, py) : g.moveTo(px, py);
    });
    g.stroke();
  }
  // The travelled route, dotted in courier red.
  if (state.trail.length > 1) {
    g.strokeStyle = 'rgba(180,60,50,0.75)';
    g.lineWidth = 2.6;
    g.setLineDash([2, 7]);
    g.beginPath();
    state.trail.forEach((pt, i) => {
      const px = x0 + pt.x * scale, py = y0 + pt.y * scale;
      i ? g.lineTo(px, py) : g.moveTo(px, py);
    });
    g.stroke();
    g.setLineDash([]);
  }
  for (const lm of LANDMARKS) {
    const px = x0 + lm.x * scale, py = y0 + lm.y * scale;
    const rung = state.bells.has(lm.id);
    g.fillStyle = rung ? '#d9a51f' : lm.bell ? '#7a5a2e' : '#8a7a5a';
    g.beginPath(); g.arc(px, py, lm.bell ? 8 : 5.5, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#f4ecd8';
    g.lineWidth = 2;
    g.stroke();
    g.fillStyle = '#4a3a26';
    g.font = lm.bell ? '700 16px Georgia, serif' : '14px Georgia, serif';
    g.textAlign = 'center';
    g.fillText(lm.name, px, py - 14);
    if (rung) {
      g.fillStyle = '#d9a51f';
      g.font = '700 13px Georgia, serif';
      g.fillText('bell rung', px, py + 24);
    }
  }
  if (state.questTarget) {
    const px = x0 + state.questTarget.x * scale;
    const py = y0 + state.questTarget.y * scale;
    g.strokeStyle = '#b43c32';
    g.lineWidth = 3;
    g.beginPath(); g.arc(px, py, 17, 0, Math.PI * 2); g.stroke();
    g.beginPath();
    g.moveTo(px - 24, py); g.lineTo(px - 10, py);
    g.moveTo(px + 10, py); g.lineTo(px + 24, py);
    g.moveTo(px, py - 24); g.lineTo(px, py - 10);
    g.moveTo(px, py + 10); g.lineTo(px, py + 24);
    g.stroke();
  }
  const px = x0 + state.player.x * scale;
  const py = y0 + state.player.y * scale;
  g.save();
  g.translate(px, py);
  g.rotate(state.heading);
  g.fillStyle = '#2e6e6a';
  g.beginPath();
  g.moveTo(13, 0); g.lineTo(-8, -8); g.lineTo(-4, 0); g.lineTo(-8, 8);
  g.closePath(); g.fill();
  g.restore();
  g.restore();
  g.fillStyle = '#4a3a26';
  g.font = '15px Georgia, serif';
  g.textAlign = 'center';
  g.fillText('M or Esc — back to the road', VIEW_W / 2, y0 + mh + 22);
}

export function drawDialogue(g, state) {
  const d = state.dialogue;
  if (!d) return;
  const w = 860, h = 150;
  const x = (VIEW_W - w) / 2, y = VIEW_H - h - 26;
  g.fillStyle = 'rgba(18,26,34,0.92)';
  roundRect(g, x, y, w, h, 14);
  g.fill();
  g.strokeStyle = 'rgba(255,215,94,0.55)';
  g.lineWidth = 1.5;
  g.stroke();
  g.fillStyle = '#ffd75e';
  g.font = '700 19px Georgia, serif';
  g.textAlign = 'left';
  g.fillText(d.name, x + 30, y + 40);
  g.fillStyle = '#f4ecd8';
  g.font = '20px Georgia, serif';
  wrapText(g, d.lines[d.index], x + 30, y + 76, w - 60, 27, 2);
  g.fillStyle = '#9fb2bd';
  g.font = '14px Georgia, serif';
  g.textAlign = 'right';
  g.fillText(d.index < d.lines.length - 1 ? 'E — next' : 'E — farewell',
             x + w - 28, y + h - 18);
}

export function drawTitle(g, state, t) {
  drawWorld(g, state, t);
  const grad = g.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, 'rgba(16,26,40,0.42)');
  grad.addColorStop(0.55, 'rgba(16,26,40,0.10)');
  grad.addColorStop(1, 'rgba(16,26,40,0.62)');
  g.fillStyle = grad;
  g.fillRect(0, 0, VIEW_W, VIEW_H);
  g.textAlign = 'center';
  g.fillStyle = '#ffd75e';
  g.font = '600 21px Georgia, serif';
  g.fillText('A N   O P E N - W O R L D   C O U R I E R   T A L E', VIEW_W / 2, 150);
  g.fillStyle = '#fdf6e0';
  g.font = '700 92px Georgia, serif';
  g.shadowColor = 'rgba(0,0,0,0.45)';
  g.shadowBlur = 18;
  g.fillText('Wayfarer Vale', VIEW_W / 2, 242);
  g.shadowBlur = 0;
  g.font = 'italic 30px Georgia, serif';
  g.fillStyle = '#f0e2bc';
  g.fillText('— The Seven Bells —', VIEW_W / 2, 292);
  g.font = '20px Georgia, serif';
  g.fillStyle = '#e8eef2';
  g.fillText('Seven bell towers ring a valley of rivers, fens and forge-smoke.',
             VIEW_W / 2, 356);
  g.fillText('Ride the round, Wren. Wake every bell before the season turns.',
             VIEW_W / 2, 386);
  const pulse = 0.72 + Math.sin(t * 2.6) * 0.28;
  g.globalAlpha = pulse;
  g.fillStyle = '#ffd75e';
  g.font = '700 26px Georgia, serif';
  g.fillText('Press Enter or click to set out', VIEW_W / 2, 478);
  g.globalAlpha = 1;
  g.font = '16px Georgia, serif';
  g.fillStyle = '#cfd8de';
  g.fillText('WASD / arrows — move · Shift — sprint or gallop · E — talk & ring bells',
             VIEW_W / 2, 600);
  g.fillText('F — mount Bramble the horse · M — map · N — mute · progress saves itself',
             VIEW_W / 2, 630);
}

export function drawVictory(g, state, t) {
  g.fillStyle = 'rgba(14,22,32,0.72)';
  g.fillRect(0, 0, VIEW_W, VIEW_H);
  g.textAlign = 'center';
  g.fillStyle = '#ffd75e';
  g.font = '700 64px Georgia, serif';
  g.fillText('The Vale Rings', VIEW_W / 2, 210);
  g.fillStyle = '#f4ecd8';
  g.font = '22px Georgia, serif';
  g.fillText('Seven bells, one valley, and every road between them yours.',
             VIEW_W / 2, 262);
  const mins = Math.floor(state.playTime / 60);
  const secs = Math.floor(state.playTime % 60);
  g.font = '20px Georgia, serif';
  g.fillStyle = '#cfd8de';
  g.fillText(`Round completed in ${mins}m ${String(secs).padStart(2, '0')}s · ` +
             `${state.coins} coins · ${state.found} finds gathered`,
             VIEW_W / 2, 318);
  g.fillText('Thornkeep\u2019s hedge is flowering. Ines is ringing for the gulls.',
             VIEW_W / 2, 356);
  const pulse = 0.72 + Math.sin(t * 2.6) * 0.28;
  g.globalAlpha = pulse;
  g.fillStyle = '#ffd75e';
  g.font = '700 24px Georgia, serif';
  g.fillText('Enter — keep wandering the Vale', VIEW_W / 2, 452);
  g.globalAlpha = 1;
}

export function wrapText(g, text, x, y, maxWidth, lineHeight, maxLines) {
  const words = text.split(' ');
  let line = '';
  let lines = 0;
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (g.measureText(trial).width > maxWidth && line) {
      g.fillText(line, x, y + lines * lineHeight);
      lines++;
      if (lines >= maxLines) return;
      line = word;
    } else {
      line = trial;
    }
  }
  if (line && lines < maxLines) g.fillText(line, x, y + lines * lineHeight);
}
