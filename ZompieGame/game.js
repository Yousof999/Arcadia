// ===== النجاة من الزومبي 3D =====
import * as THREE from 'three';
const $ = id => document.getElementById(id);
const LIM = 18, W = 960, H = 600;
const cl = (v, a, b) => Math.max(a, Math.min(b, v));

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
let rp = store.get('zs_rp'), best = store.get('zs_best');
const rankIdx = r => RANKS.reduce((i, k, j) => (r >= k.at ? j : i), 0);
function showRank(nameId, fillId, textId) {
  const i = rankIdx(rp), k = RANKS[i], nx = RANKS[i + 1];
  $(nameId).textContent = k.n; $(nameId).style.color = k.c;
  $(fillId).style.width = nx ? ((rp - k.at) / (nx.at - k.at)) * 100 + '%' : '100%';
  $(textId).textContent = nx ? rp + ' / ' + nx.at + ' نقطة رانك' : rp + ' نقطة رانك · أعلى رتبة';
}
function refreshStart() { showRank('rk', 'fill', 'rpt'); $('best').textContent = best; }

// ----- المشهد -----
const R = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true });
R.setPixelRatio(Math.min(devicePixelRatio, 2));
R.setSize(W, H, false);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0e0a22);
scene.fog = new THREE.Fog(0x0e0a22, 28, 62);
const cam = new THREE.PerspectiveCamera(50, W / H, 0.1, 120);
scene.add(new THREE.HemisphereLight(0xb7a8ff, 0x1a1030, 1.7));
const sun = new THREE.DirectionalLight(0xffffff, 1.8);
sun.position.set(-8, 20, 10); scene.add(sun);

const lam = c => new THREE.MeshLambertMaterial({ color: c });
const bx = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const add = (g, geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };

const ground = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), lam(0x1d1740));
ground.rotation.x = -Math.PI / 2; scene.add(ground);
const grid = new THREE.GridHelper(2 * LIM + 2, 19, 0xff4d8d, 0x3a2f7a);
grid.position.y = 0.02; scene.add(grid);
const wallM = new THREE.MeshLambertMaterial({ color: 0x2b2350, emissive: 0xff4d8d, emissiveIntensity: 0.3 });
for (const [x, z, w, d] of [[0, -LIM - 1.5, 2 * LIM + 6, 2], [0, LIM + 1.5, 2 * LIM + 6, 2], [-LIM - 1.5, 0, 2, 2 * LIM + 2], [LIM + 1.5, 0, 2, 2 * LIM + 2]])
  add(scene, bx(w, 2.2, d), wallM, x, 1.1, z);

// اللاعب
const P = new THREE.Group();
add(P, new THREE.CylinderGeometry(0.42, 0.42, 1.2, 12), lam(0x3df5ff), 0, 0.8, 0);
add(P, new THREE.SphereGeometry(0.32, 12, 10), lam(0xffd9b0), 0, 1.7, 0);
add(P, bx(0.16, 0.16, 1), lam(0x222233), 0.3, 1.15, -0.6);
scene.add(P);

// الزومبي
const ZT = { n: { hp: 2, sp: 2.4, s: 1, dm: 10, col: 0x6bbf59 }, f: { hp: 1, sp: 4.2, s: 0.8, dm: 7, col: 0xc9503a }, t: { hp: 7, sp: 1.5, s: 1.5, dm: 18, col: 0x3f6f4a } };
const ZB = bx(0.8, 1.1, 0.5), ZH = bx(0.5, 0.5, 0.5), ZA = bx(0.2, 0.2, 0.8), EG = bx(0.1, 0.08, 0.05);
const eyeM = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
function mkZ(t) {
  const g = new THREE.Group(), m = lam(ZT[t].col);
  add(g, ZB, m, 0, 0.95, 0); add(g, ZH, m, 0, 1.75, 0);
  add(g, ZA, m, -0.5, 1.3, -0.45); add(g, ZA, m, 0.5, 1.3, -0.45);
  add(g, EG, eyeM, -0.12, 1.8, -0.26); add(g, EG, eyeM, 0.12, 1.8, -0.26);
  g.scale.setScalar(ZT[t].s);
  return g;
}
const bG = new THREE.SphereGeometry(0.14, 8, 6), bM = new THREE.MeshBasicMaterial({ color: 0xffd23f });
const kitW = lam(0xffffff), kitR = lam(0xe0202a);
function mkKit() {
  const g = new THREE.Group();
  add(g, bx(0.6, 0.6, 0.6), kitW, 0, 0.5, 0);
  add(g, bx(0.66, 0.16, 0.16), kitR, 0, 0.5, 0); add(g, bx(0.16, 0.66, 0.16), kitR, 0, 0.5, 0);
  return g;
}

// ----- الحالة -----
let mode = 'menu', S, last = performance.now(), shake = 0, down = false, bt;
const keys = {};
const newS = () => ({ hp: 100, x: 0, z: 0, ax: 0, az: -1, wave: 0, kills: 0, q: 0, sp: 0, brk: 1.2, fire: 0, en: [], b: [], pk: [] });
S = newS();

function banner(t) {
  const b = $('banner'); b.textContent = t; b.classList.add('show');
  clearTimeout(bt); bt = setTimeout(() => b.classList.remove('show'), 1600);
}
function vig() { const v = $('vig'); v.classList.add('on'); setTimeout(() => v.classList.remove('on'), 180); }

function start() {
  [...S.en, ...S.b, ...S.pk].forEach(o => scene.remove(o.m));
  S = newS(); mode = 'play'; shake = 0;
  $('startScr').hidden = true; $('endScr').hidden = true; $('hud').hidden = false;
  $('wv').textContent = 1; $('kl').textContent = 0; $('hp').style.width = '100%';
}

function spawnZ() {
  const w = S.wave, r = Math.random();
  const t = w >= 5 && r < 0.12 ? 't' : w >= 3 && r < 0.3 ? 'f' : 'n';
  let x = 0, z = 0;
  for (let i = 0; i < 6; i++) {
    const a = Math.random() * Math.PI * 2;
    x = cl(Math.cos(a) * LIM * 1.3, -LIM, LIM); z = cl(Math.sin(a) * LIM * 1.3, -LIM, LIM);
    if (Math.hypot(x - S.x, z - S.z) > 10) break;
  }
  const m = mkZ(t); m.position.set(x, 0, z); scene.add(m);
  S.en.push({ m, t, x, z, hp: ZT[t].hp, cd: 0.4, ph: Math.random() * 6 });
  S.q--; S.sp = Math.max(0.25, 1.1 - w * 0.06);
}

function update(dt, tm) {
  // حركة اللاعب
  const mx = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0);
  const mz = (keys.s || keys.arrowdown ? 1 : 0) - (keys.w || keys.arrowup ? 1 : 0);
  const l = Math.hypot(mx, mz) || 1;
  S.x = cl(S.x + (mx / l) * 9 * dt, -LIM, LIM); S.z = cl(S.z + (mz / l) * 9 * dt, -LIM, LIM);
  P.position.set(S.x, 0, S.z);
  ray.setFromCamera(mouse, cam);
  if (ray.ray.intersectPlane(plane, hit)) {
    const dx = hit.x - S.x, dz = hit.z - S.z, d = Math.hypot(dx, dz) || 1; S.ax = dx / d; S.az = dz / d;
  }
  P.rotation.y = Math.atan2(-S.ax, -S.az);

  // الضرب
  S.fire -= dt;
  if (down && S.fire <= 0) {
    S.fire = 0.13;
    const m = new THREE.Mesh(bG, bM); m.position.set(S.x + S.ax * 0.9, 1.1, S.z + S.az * 0.9); scene.add(m);
    S.b.push({ m, vx: S.ax * 38, vz: S.az * 38, life: 1 });
  }

  // الموجات
  if (S.brk > 0) {
    S.brk -= dt;
    if (S.brk <= 0) { S.wave++; S.q = 5 + 3 * S.wave; S.sp = 0; banner('الموجة ' + S.wave); $('wv').textContent = S.wave; }
  } else {
    S.sp -= dt;
    if (S.q > 0 && S.sp <= 0 && S.en.length < 28) spawnZ();
    if (S.q === 0 && !S.en.length) { S.brk = 3; S.hp = Math.min(100, S.hp + 15); banner('عدّيت الموجة!'); }
  }

  // الزومبي
  for (const e of S.en) {
    const T = ZT[e.t], dx = S.x - e.x, dz = S.z - e.z, d = Math.hypot(dx, dz) || 1;
    if (d > 1.0 * T.s) { const sp = T.sp * (1 + S.wave * 0.04) * dt; e.x += (dx / d) * sp; e.z += (dz / d) * sp; }
    else { e.cd -= dt; if (e.cd <= 0) { e.cd = 0.8; S.hp -= T.dm; shake = 0.6; vig(); } }
    e.m.rotation.y = Math.atan2(-dx, -dz);
    e.m.position.y = Math.abs(Math.sin(tm * 7 + e.ph)) * 0.1;
  }
  for (let i = 0; i < S.en.length; i++) for (let j = i + 1; j < S.en.length; j++) {
    const a = S.en[i], b = S.en[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
    if (d > 0 && d < 1) { const p = (1 - d) / 2 / d; a.x -= dx * p; a.z -= dz * p; b.x += dx * p; b.z += dz * p; }
  }

  // الطلقات
  for (const b of S.b) {
    b.m.position.x += b.vx * dt; b.m.position.z += b.vz * dt; b.life -= dt;
    for (const e of S.en) {
      if (e.hp > 0 && Math.hypot(e.x - b.m.position.x, e.z - b.m.position.z) < 0.65 * ZT[e.t].s) {
        e.hp--; b.life = 0; e.x += b.vx * 0.012; e.z += b.vz * 0.012; break;
      }
    }
  }
  S.b = S.b.filter(b => { if (b.life > 0) return true; scene.remove(b.m); return false; });
  S.en = S.en.filter(e => {
    if (e.hp > 0) { e.m.position.x = e.x; e.m.position.z = e.z; return true; }
    scene.remove(e.m); S.kills++;
    if (Math.random() < 0.1) { const m = mkKit(); m.position.set(e.x, 0, e.z); scene.add(m); S.pk.push({ m, x: e.x, z: e.z }); }
    return false;
  });

  // الصناديق
  S.pk = S.pk.filter(k => {
    k.m.rotation.y += dt * 2;
    if (Math.hypot(k.x - S.x, k.z - S.z) < 1.3) { S.hp = Math.min(100, S.hp + 25); scene.remove(k.m); return false; }
    return true;
  });

  $('hp').style.width = Math.max(0, S.hp) + '%'; $('kl').textContent = S.kills;
  if (S.hp <= 0) die();
}

function die() {
  mode = 'dead'; shake = 1;
  const before = rankIdx(rp), gain = Math.max(0, S.wave - 1) * 10 + S.kills - 25;
  rp = Math.max(0, rp + gain);
  if (S.wave > best) best = S.wave;
  store.set('zs_rp', rp); store.set('zs_best', best);
  const after = rankIdx(rp);
  $('fsc').textContent = S.wave; $('fk').textContent = S.kills;
  const gn = $('gain');
  gn.textContent = (gain >= 0 ? '+' : '−') + Math.abs(gain) + ' نقطة رانك';
  gn.className = 'gain ' + (gain >= 0 ? 'up' : 'down');
  $('promo').textContent = after > before ? 'مبروك! طلعت رتبة ' + RANKS[after].n
                          : after < before ? 'نزلت لرتبة ' + RANKS[after].n : '';
  showRank('rk2', 'fill2', 'rpt2');
  $('hud').hidden = true; $('endScr').hidden = false;
  refreshStart();
}

// ----- التحكم -----
const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const mouse = new THREE.Vector2(), hit = new THREE.Vector3();
const cv = $('c');
const setMouse = e => {
  const r = cv.getBoundingClientRect();
  mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1));
};
cv.addEventListener('pointermove', setMouse);
cv.addEventListener('pointerdown', e => { setMouse(e); down = true; });
addEventListener('pointerup', () => { down = false; });
cv.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('blur', () => { for (const k in keys) keys[k] = false; down = false; });
addEventListener('keydown', e => {
  const k = e.key.toLowerCase(); keys[k] = true;
  if (k === 'enter' && mode !== 'play') start();
  if (k.startsWith('arrow') || k === ' ') e.preventDefault();
});
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
$('playBtn').onclick = start;
$('againBtn').onclick = start;

// ----- اللوب -----
function loop(now) {
  const dt = Math.min((now - last) / 1000, 0.05); last = now;
  if (mode === 'play') update(dt, now / 1000);
  if (mode === 'menu') {
    const a = now / 6000;
    cam.position.set(Math.cos(a) * 22, 14, Math.sin(a) * 22); cam.lookAt(0, 0, 0);
  } else {
    cam.position.set(S.x + (Math.random() - 0.5) * shake, 20, S.z + 13 + (Math.random() - 0.5) * shake);
    cam.lookAt(S.x, 0, S.z);
  }
  shake *= 0.9;
  R.render(scene, cam);
  requestAnimationFrame(loop);
}
refreshStart();
requestAnimationFrame(loop);
