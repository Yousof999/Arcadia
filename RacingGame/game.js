// ===== سباق الشارع 3D =====
import * as THREE from 'three';
const $ = id => document.getElementById(id);
const LX = [-4.5, -1.5, 1.5, 4.5], LANES = 4;

// ----- نظام الرانك -----
const RANKS = [
  { n: 'برونز', c: '#cd7f32', at: 0 }, { n: 'فضة', c: '#c0c8d8', at: 100 },
  { n: 'ذهب', c: '#ffd23f', at: 250 }, { n: 'بلاتينيوم', c: '#3df5ff', at: 450 },
  { n: 'ألماس', c: '#7aa2ff', at: 700 }, { n: 'أسطورة', c: '#ff4d8d', at: 1000 }
];
const store = {
  get(k) { try { return +localStorage.getItem(k) || 0; } catch (e) { return 0; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
};
let rp = store.get('sr_rp'), best = store.get('sr_best');
const rankIdx = r => RANKS.reduce((i, k, j) => (r >= k.at ? j : i), 0);
function showRank(nameId, fillId, textId) {
  const i = rankIdx(rp), k = RANKS[i], nx = RANKS[i + 1];
  $(nameId).textContent = k.n; $(nameId).style.color = k.c;
  $(fillId).style.width = nx ? ((rp - k.at) / (nx.at - k.at)) * 100 + '%' : '100%';
  $(textId).textContent = nx ? rp + ' / ' + nx.at + ' نقطة رانك' : rp + ' نقطة رانك · أعلى رتبة';
}
function refreshStart() { showRank('rk', 'fill', 'rpt'); $('best').textContent = best; }

// ----- المشهد 3D -----
const BG = 0x0e0a22;
const R = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true });
R.setPixelRatio(Math.min(devicePixelRatio, 2));
R.setSize(360, 600, false);
const scene = new THREE.Scene();
scene.background = new THREE.Color(BG);
scene.fog = new THREE.Fog(BG, 40, 170);
const cam = new THREE.PerspectiveCamera(62, 360 / 600, 0.1, 300);
scene.add(new THREE.HemisphereLight(0x9a8cff, 0x1a1030, 1.2));
const sun = new THREE.DirectionalLight(0xffffff, 1.1);
sun.position.set(-5, 12, 8); scene.add(sun);

// الطريق
const rc = document.createElement('canvas'); rc.width = rc.height = 256;
const r2 = rc.getContext('2d');
r2.fillStyle = '#262640'; r2.fillRect(0, 0, 256, 256);
r2.fillStyle = '#ffffffcc';
for (let i = 1; i < 4; i++) r2.fillRect(i * 64 - 3, 20, 6, 110);
r2.fillStyle = '#ff4d8d'; r2.fillRect(0, 0, 8, 256); r2.fillRect(248, 0, 8, 256);
const tex = new THREE.CanvasTexture(rc);
tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
tex.repeat.set(1, 40);
tex.anisotropy = R.capabilities.getMaxAnisotropy();
const road = new THREE.Mesh(new THREE.PlaneGeometry(12, 400), new THREE.MeshBasicMaterial({ map: tex }));
road.rotation.x = -Math.PI / 2; road.position.z = -180; scene.add(road);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(300, 400), new THREE.MeshBasicMaterial({ color: 0x120c2a }));
ground.rotation.x = -Math.PI / 2; ground.position.set(0, -0.05, -180); scene.add(ground);

// أعمدة النور على الجنبين
const poles = [];
for (let i = 0; i < 12; i++) for (const sd of [-1, 1]) {
  const p = new THREE.Group();
  const mast = new THREE.Mesh(new THREE.BoxGeometry(0.25, 6, 0.25), new THREE.MeshBasicMaterial({ color: 0x555577 }));
  mast.position.y = 3;
  const head = new THREE.Mesh(new THREE.BoxGeometry(1, 0.35, 1), new THREE.MeshBasicMaterial({ color: sd < 0 ? 0x3df5ff : 0xff4d8d }));
  head.position.y = 6.2;
  p.add(mast, head); p.position.set(sd * 8.2, 0, 20 - i * 30); scene.add(p); poles.push(p);
}

// العربيات
const bodyG = new THREE.BoxGeometry(2, 0.7, 4.4), cabG = new THREE.BoxGeometry(1.6, 0.6, 2.2);
const wheelG = new THREE.CylinderGeometry(0.38, 0.38, 0.3, 12), lampG = new THREE.BoxGeometry(0.5, 0.2, 0.1);
const cabM = new THREE.MeshStandardMaterial({ color: 0x0b0820, roughness: 0.2, metalness: 0.6 });
const wheelM = new THREE.MeshStandardMaterial({ color: 0x111111 });
function makeCar(col, player) {
  const c = new THREE.Group();
  const body = new THREE.Mesh(bodyG, new THREE.MeshStandardMaterial({ color: col, roughness: 0.4, metalness: 0.3 }));
  body.position.y = 0.65;
  const cab = new THREE.Mesh(cabG, cabM); cab.position.set(0, 1.25, 0.2);
  c.add(body, cab);
  for (const [x, z] of [[-1.05, -1.4], [1.05, -1.4], [-1.05, 1.4], [1.05, 1.4]]) {
    const w = new THREE.Mesh(wheelG, wheelM); w.rotation.z = Math.PI / 2; w.position.set(x, 0.38, z); c.add(w);
  }
  const red = new THREE.MeshBasicMaterial({ color: 0xff2a2a }), yel = new THREE.MeshBasicMaterial({ color: 0xfff7b0 });
  for (const x of [-0.6, 0.6]) {
    const t = new THREE.Mesh(lampG, red); t.position.set(x, 0.8, 2.2); c.add(t);
    if (player) { const h = new THREE.Mesh(lampG, yel); h.position.set(x, 0.8, -2.2); c.add(h); }
  }
  return c;
}
const player = makeCar(0xff4d8d, true);
player.position.set(LX[1], 0, 0); scene.add(player);
const COLORS = [0x3df5ff, 0xffd23f, 0x8dff6a, 0xff7a2c, 0xb78bff, 0xe8e8f0];

// ----- اللعبة -----
let mode = 'menu', s, last = performance.now(), shake = 0;
const newState = () => ({ lane: 1, x: LX[1], speed: 260, score: 0, near: 0, en: [], t: 0.6 });
s = newState();

function start() {
  s.en.forEach(e => scene.remove(e.m));
  s = newState(); mode = 'play'; shake = 0;
  $('startScr').hidden = true; $('endScr').hidden = true; $('hud').hidden = false;
}

function spawn() {
  if (s.en.filter(e => e.z > -90).length >= 3) return;
  const free = [0, 1, 2, 3].filter(l => !s.en.some(e => e.lane === l && e.z > -70));
  if (!free.length) return;
  const lane = free[Math.floor(Math.random() * free.length)];
  const m = makeCar(COLORS[Math.floor(Math.random() * COLORS.length)], false);
  m.position.set(LX[lane], 0, -170); scene.add(m);
  s.en.push({ m, lane, z: -170, v: 120 + Math.random() * 90, n: false });
}

function scroll(dt, v) {
  tex.offset.y += (v * 0.1 * dt) / 10;
  for (const p of poles) { p.position.z += v * 0.1 * dt; if (p.position.z > 25) p.position.z -= 360; }
}

function update(dt) {
  s.speed = Math.min(260 + s.score * 0.35, 720);
  s.score += (s.speed * dt) / 10;
  scroll(dt, s.speed);
  s.x += (LX[s.lane] - s.x) * Math.min(1, dt * 10);

  s.t -= dt;
  if (s.t <= 0) { spawn(); s.t = Math.max(0.3, 0.9 - s.score / 1500) * (0.8 + Math.random() * 0.5); }

  for (const e of s.en) {
    e.z += (s.speed - e.v) * 0.1 * dt;
    e.m.position.z = e.z;
    const dx = Math.abs(LX[e.lane] - s.x), dz = Math.abs(e.z);
    if (dx < 1.8 && dz < 4) return crash();
    if (!e.n && e.z > 2.6 && dx < 3.3) { e.n = true; s.near++; s.score += 5; }
  }
  s.en = s.en.filter(e => { if (e.z > 25) { scene.remove(e.m); return false; } return true; });
  $('sc').textContent = Math.floor(s.score);
  $('sp').textContent = Math.floor(s.speed / 3);
}

function crash() {
  mode = 'dead'; shake = 0.9;
  const score = Math.floor(s.score), before = rankIdx(rp);
  const gain = Math.round(score / 25) + s.near * 2 - 10;
  rp = Math.max(0, rp + gain);
  if (score > best) best = score;
  store.set('sr_rp', rp); store.set('sr_best', best);
  const after = rankIdx(rp);
  $('fsc').textContent = score;
  const gn = $('gain');
  gn.textContent = (gain >= 0 ? '+' : '−') + Math.abs(gain) + ' نقطة رانك';
  gn.className = 'gain ' + (gain >= 0 ? 'up' : 'down');
  $('promo').textContent = after > before ? 'مبروك! طلعت رتبة ' + RANKS[after].n
                          : after < before ? 'نزلت لرتبة ' + RANKS[after].n : '';
  showRank('rk2', 'fill2', 'rpt2');
  $('hud').hidden = true; $('endScr').hidden = false;
  refreshStart();
}

function loop(now) {
  const dt = Math.min((now - last) / 1000, 0.05); last = now;
  if (mode === 'play') update(dt); else if (mode === 'menu') scroll(dt, 150);
  const tx = LX[s.lane];
  player.position.x = s.x;
  if (mode !== 'dead') { player.rotation.y = (s.x - tx) * 0.07; player.rotation.z = (s.x - tx) * 0.02; }
  const cx = s.x * 0.55;
  cam.position.set(cx + (Math.random() - 0.5) * shake, 5.2 + (Math.random() - 0.5) * shake * 0.5, 11);
  shake *= 0.92;
  cam.lookAt(cx, 1.2, -14);
  cam.fov = 60 + (mode === 'play' ? ((s.speed - 260) / 460) * 14 : 0);
  cam.updateProjectionMatrix();
  R.render(scene, cam);
  requestAnimationFrame(loop);
}

// ----- التحكم -----
const move = d => { if (mode === 'play') s.lane = Math.max(0, Math.min(LANES - 1, s.lane + d)); };
addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (k === 'arrowleft' || k === 'a') move(-1);
  if (k === 'arrowright' || k === 'd') move(1);
  if (k === 'enter' && mode !== 'play') start();
});
$('c').addEventListener('pointerdown', e => {
  const r = e.currentTarget.getBoundingClientRect();
  move(e.clientX < r.left + r.width / 2 ? -1 : 1);
});
$('playBtn').onclick = start;
$('againBtn').onclick = start;

refreshStart();
requestAnimationFrame(loop);
