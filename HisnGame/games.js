const $ = id => document.getElementById(id);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const G = 4, HIGH = 3, SIZE = 40, R = 0.4, TALL = 1.8, DT = 1 / 60;

const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const names = { up:'قدام', down:'ورا', left:'شمال', right:'يمين', jump:'نط', wall:'حيطة', floor:'أرضية', ramp:'سلم', edit:'إيديت', reset:'ريسيت', reload:'تعمير' };
let binds = { up:'KeyW', down:'KeyS', left:'KeyA', right:'KeyD', jump:'Space', wall:'KeyQ', floor:'KeyZ', ramp:'KeyC', edit:'KeyF', reset:'KeyT', reload:'KeyR', ...load('hisn3d-binds', {}) };
let sens = load('hisn-sens', 1), rp = load('hisn-rp', 0), waiting = null;

const renderer = new THREE.WebGLRenderer({ antialias: true });
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#8ECDF2');
scene.fog = new THREE.Fog('#8ECDF2', 40, 100);
const camera = new THREE.PerspectiveCamera(75, 1, 0.1, 200);
camera.rotation.order = 'YXZ';
scene.add(new THREE.HemisphereLight('#ffffff', '#3b5d44', 0.9));
const sun = new THREE.DirectionalLight('#fff3d0', 0.6);
sun.position.set(10, 30, 15); scene.add(sun);

function mesh(geo, color, parent = scene) {
  const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color }));
  parent.add(m); return m;
}
const ground = mesh(new THREE.PlaneGeometry(SIZE, SIZE), '#5FAD56');
ground.rotation.x = -Math.PI / 2;
const grid = new THREE.GridHelper(SIZE, SIZE / G, '#3f7d3c', '#3f7d3c');
grid.position.y = 0.01; scene.add(grid);

function character(color) {
  const g = new THREE.Group();
  mesh(new THREE.CylinderGeometry(0.35, 0.3, 1.2, 12), color, g).position.y = 0.7;
  mesh(new THREE.SphereGeometry(0.28, 14, 10), '#F1C9A0', g).position.y = 1.55;
  mesh(new THREE.BoxGeometry(0.14, 0.18, 0.8), '#222', g).position.set(0.38, 1.05, -0.3);
  scene.add(g); return g;
}

const pieces = new Map(), tracers = [];
const fighter = (color) => ({ model: character(color), pos: V(), vel: V(), vy: 0, ground: true, yaw: 0, hp: 150, ammo: 25, mats: 100, next: 0, reload: 0, built: 0, hurt: -9 });
const me = fighter('#2EC4B6'), bot = fighter('#E5484D');
let pitch = 0, score = [0, 0], inMatch = false, running = false, t = 0, freeze = 0, editing = null;
const held = {};

// a piece is one or more tiles: walls have 9 (for editing), floors and ramps 1
function addPiece(key, type, owner, data) {
  if (pieces.has(key)) return null;
  const p = { key, type, owner, hp: 100, tiles: [], ...data };
  const color = owner === 0 ? '#4EA8DE' : owner === 1 ? '#D9646F' : '#B08D57';
  const tile = (w, h, d, x, y, z) => {
    const m = mesh(new THREE.BoxGeometry(w, h, d), color);
    m.position.set(x, y, z);
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({ color: '#14283A' }));
    m.add(edges);
    m.userData.piece = p;
    m.updateMatrixWorld();
    m.userData.box = new THREE.Box3().setFromObject(m);
    p.tiles.push(m);
    return m;
  };
  if (type === 'wall') {
    const w = G / 3;
    for (let r = 0; r < 3; r++)
      for (let c = 0; c < 3; c++) {
        const off = (c - 1) * w, y = p.level * HIGH + 0.5 + r;
        p.alongX ? tile(w, 1, 0.2, p.x + off, y, p.z) : tile(0.2, 1, w, p.x, y, p.z + off);
      }
  } else if (type === 'floor') tile(G, 0.2, G, p.x, p.level * HIGH - 0.1, p.z);
  else {
    const m = tile(G, 0.15, 5, p.x, p.level * HIGH + HIGH / 2, p.z);
    m.rotation.order = 'YXZ';
    m.rotation.set(Math.atan2(HIGH, G), Math.atan2(-p.dx, -p.dz), 0);
    m.updateMatrixWorld();
  }
  pieces.set(key, p);
  return p;
}

function remove(p) {
  p.tiles.forEach(m => scene.remove(m));
  pieces.delete(p.key);
  if (editing === p) editing = null;
}

const solidTiles = () => [...pieces.values()].flatMap(p => p.tiles.filter(m => m.visible));

function touches(box, x, y, z) {
  return x + R > box.min.x && x - R < box.max.x && z + R > box.min.z && z - R < box.max.z && y + TALL > box.min.y && y < box.max.y;
}
function blocked(x, y, z) {
  if (Math.abs(x) > SIZE / 2 - R || Math.abs(z) > SIZE / 2 - R) return true;
  return solidTiles().some(m => m.parent && m.userData.piece.type !== 'ramp' && m.userData.box.max.y > y + 0.6 && touches(m.userData.box, x, y, z));
}

function floorUnder(f) {
  let h = 0;
  const { x, y, z } = f.pos;
  for (const p of pieces.values()) {
    if (p.type === 'ramp') {
      if (Math.abs(x - p.x) > G / 2 || Math.abs(z - p.z) > G / 2) continue;
      const top = p.level * HIGH + ((x - p.x) * p.dx + (z - p.z) * p.dz + G / 2) / G * HIGH;
      if (top <= y + 0.6) h = Math.max(h, top);
    } else for (const m of p.tiles) {
      const b = m.userData.box;
      if (m.visible && b.max.y <= y + 0.6 && x + R > b.min.x && x - R < b.max.x && z + R > b.min.z && z - R < b.max.z) h = Math.max(h, b.max.y);
    }
  }
  return h;
}

function physics(f, vx, vz) {
  const before = f.pos.clone();
  if (!blocked(f.pos.x + vx * DT, f.pos.y, f.pos.z)) f.pos.x += vx * DT;
  if (!blocked(f.pos.x, f.pos.y, f.pos.z + vz * DT)) f.pos.z += vz * DT;
  f.vy -= 22 * DT;
  f.pos.y += f.vy * DT;
  const h = floorUnder(f);
  f.ground = f.pos.y <= h + (f.vy <= 0 ? 0.15 : 0);
  if (f.ground) { f.pos.y = h; f.vy = 0; }
  f.vel.subVectors(f.pos, before);
  f.model.position.copy(f.pos);
  f.model.rotation.y = f.yaw;
}

function plan(f, type) {
  const dx = -Math.round(Math.sin(f.yaw)), dz = -Math.round(Math.cos(f.yaw));
  const ax = Math.abs(dx) === 1 && dz !== 0 ? 0 : dx, az = dz;   // snap diagonals to one axis
  const i = Math.floor(f.pos.x / G), k = Math.floor(f.pos.z / G);
  let level = Math.floor((f.pos.y + 0.5) / HIGH);
  if (type === 'wall') {
    const x = ax ? (i + (ax > 0)) * G : i * G + G / 2;
    const z = az ? (k + (az > 0)) * G : k * G + G / 2;
    return { key: `w${x},${z},${level}`, x, z, level, alongX: !ax, dx: ax, dz: az };
  }
  const x = (i + ax) * G + G / 2, z = (k + az) * G + G / 2;
  if (type === 'ramp') {
    for (const q of pieces.values())
      if (q.type === 'ramp' && q.x === i * G + 2 && q.z === k * G + 2 && q.dx === ax && q.dz === az) level = q.level + 1;
    return { key: `r${x},${z},${level}`, x, z, level, dx: ax, dz: az };
  }
  if (f === me && pitch > 0.4) level++;
  return { key: `f${x},${z},${level}`, x, z, level };
}

function build(f, type) {
  if (f.mats < 10 || t < f.built) return;
  const { key, ...data } = plan(f, type);
  const p = addPiece(key, type, f === me ? 0 : 1, data);
  if (!p) return;
  if (type === 'wall') for (const o of [me, bot]) {
    // push anyone standing inside the new wall back to their side
    const axis = data.dx ? 'x' : 'z', d = o.pos[axis] - data[axis];
    if (p.tiles.some(m => touches(m.userData.box, o.pos.x, o.pos.y, o.pos.z))) o.pos[axis] = data[axis] + (d < 0 ? -1 : 1) * (R + 0.12);
  }
  f.mats -= 10; f.built = t + 0.15;
}

let mode = null;   // 'wall', 'floor', 'ramp' or null (weapon)
const ghost = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.4, depthWrite: false }));
ghost.rotation.order = 'YXZ';
scene.add(ghost);

function preview() {
  ghost.visible = !!mode && inMatch;
  if (!ghost.visible) return;
  const q = plan(me, mode), base = q.level * HIGH;
  ghost.rotation.set(0, 0, 0);
  if (mode === 'wall') {
    ghost.scale.set(G, HIGH, 0.25);
    ghost.position.set(q.x, base + HIGH / 2, q.z);
    ghost.rotation.y = q.alongX ? 0 : Math.PI / 2;
  } else if (mode === 'floor') {
    ghost.scale.set(G, 0.25, G);
    ghost.position.set(q.x, base - 0.1, q.z);
  } else {
    ghost.scale.set(G, 0.2, 5);
    ghost.position.set(q.x, base + HIGH / 2, q.z);
    ghost.rotation.set(Math.atan2(HIGH, G), Math.atan2(-q.dx, -q.dz), 0);
  }
  ghost.material.color.set(pieces.has(q.key) || me.mats < 10 ? '#ff4444' : '#44ffcc');
}

const ray = new THREE.Raycaster();
function cast(from, dir, far, extra = []) {
  ray.set(from, dir); ray.near = 0; ray.far = far;
  return ray.intersectObjects([...solidTiles(), ...extra], false)[0];
}

function tracer(a, b, color) {
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), new THREE.LineBasicMaterial({ color }));
  line.userData.until = t + 0.07;
  scene.add(line); tracers.push(line);
}

// show tiles again, except where a player is standing
function close(p) {
  p.tiles.forEach(m => m.visible = ![me, bot].some(f => touches(m.userData.box, f.pos.x, f.pos.y, f.pos.z)));
}

function damage(piece, n) { if ((piece.hp -= n) <= 0) remove(piece); }

function ready(f) {
  if (f.reload || t < f.next) return false;
  if (!f.ammo) { f.reload = t + 1.6; return false; }
  return true;
}

const lookDir = () => V(0, 0, -1).applyEuler(camera.rotation);
const eye = f => V(f.pos.x, f.pos.y + 1.4, f.pos.z);

function shoot() {
  if (editing || !ready(me)) return;
  me.ammo--; me.next = t + 0.16;
  const dir = lookDir(), from = camera.position.clone().addScaledVector(dir, camera.position.distanceTo(eye(me)) * 0.8);
  const hit = cast(from, dir, 90, bot.model.children);
  tracer(eye(me), hit ? hit.point : from.clone().addScaledVector(dir, 90), '#FFE08A');
  if (!hit) return;
  if (hit.object.userData.piece) damage(hit.object.userData.piece, 25);
  else { bot.hp -= 16; bot.hurt = t; }
}

let strafe = 1, turnAt = 0, seen = 0;
function think() {
  const skill = Math.min(1, 0.6 + rp / 1000);
  const to = me.pos.clone().sub(bot.pos), dist = Math.hypot(to.x, to.z);
  bot.yaw = Math.atan2(-to.x, -to.z);
  const from = eye(bot), dir = eye(me).sub(from), len = dir.length();
  const cover = cast(from, dir.normalize(), len);

  if (t > turnAt) { strafe *= -1; turnAt = t + 0.4 + Math.random(); }
  const fwd = cover || dist > 14 ? 1 : dist < 7 ? -1 : 0;
  const nx = to.x / (dist || 1), nz = to.z / (dist || 1), speed = 4.5 + skill * 1.5;
  physics(bot, (nx * fwd - nz * strafe) * speed, (nz * fwd + nx * strafe) * speed);
  const stuck = Math.hypot(bot.vel.x, bot.vel.z) < 0.02;
  if (bot.ground && (stuck || Math.random() < 0.008 * skill)) { bot.vy = 8; strafe *= -1; }

  if (t - bot.hurt < 0.4 && !cover && Math.random() < 0.1 * skill) build(bot, 'wall');
  if (to.y > 1.5 && Math.random() < 0.05 * skill) build(bot, 'ramp');

  // edit shot: open a window in its own wall, close it after a second
  for (const p of pieces.values())
    if (p.opened && t > p.opened + 1) { close(p); p.opened = 0; }
  const own = cover && cover.object.userData.piece;
  if (own && own.owner === 1 && own.type === 'wall' && Math.random() < 0.05 * skill) {
    cover.object.visible = false; own.opened = t;
  }

  seen = cover ? 0 : seen + DT;
  if ((seen > 0.45 - skill * 0.3 || (own && own.owner !== 1)) && ready(bot)) {
    bot.ammo--; bot.next = t + 0.42 - skill * 0.18;
    if (cover) { tracer(from, cover.point, '#FF8A8A'); damage(own, 25); }
    else {
      const hit = Math.random() < 0.25 + skill * 0.4 - dist * 0.004 - (me.ground ? 0 : 0.15);
      const aim = eye(me);
      if (!hit) aim.x += (Math.random() - 0.5) * 3;
      else { me.hp -= 16; me.hurt = t; }
      tracer(from, aim, '#FF8A8A');
    }
  }
}

function newRound() {
  [...pieces.values()].forEach(remove);
  for (const [f, z, yaw] of [[me, 14, 0], [bot, -14, Math.PI]]) {
    f.pos.set(2, 0, z); f.model.position.copy(f.pos);
    Object.assign(f, { yaw, vy: 0, hp: 150, ammo: 25, mats: 100, reload: 0, hurt: -9 });
  }
  for (const [x, z] of [[-6, 4], [10, -4], [2, 0], [-10, -8]]) addPiece(`w${x},${z},0`, 'wall', -1, { x, z, level: 0, alongX: true });
  pitch = 0; editing = null; mode = null; freeze = 1.5;
}

function update() {
  t += DT;
  if (freeze > 0) { freeze -= DT; return; }
  const fx = !!held[binds.right] - !!held[binds.left], fz = !!held[binds.up] - !!held[binds.down];
  const n = Math.hypot(fx, fz) || 1, s = Math.sin(me.yaw), c = Math.cos(me.yaw);
  if (held[binds.jump] && me.ground) me.vy = 8;
  physics(me, (fx * c - fz * s) / n * 6, (-fx * s - fz * c) / n * 6);
  if (held.Mouse0) mode ? build(me, mode) : shoot();
  think();
  for (const f of [me, bot]) {
    if (f.reload && t >= f.reload) { f.ammo = 25; f.reload = 0; }
    f.mats = Math.min(100, f.mats + 4 * DT);
  }
  if (me.hp <= 0 || bot.hp <= 0) {
    score[me.hp > 0 ? 0 : 1]++;
    if (Math.max(...score) === 3) finish(score[0] === 3);
    else newRound();
  }
}

function toggleEdit() {
  if (editing) { editing = null; return; }
  const hit = cast(camera.position, lookDir(), 14);
  const p = hit && hit.object.userData.piece;
  if (p && p.type === 'wall' && p.owner === 0) editing = p;
  else {
    // the aimed wall may have open tiles: take the closest own wall in view
    const d = lookDir();
    editing = [...pieces.values()].find(q => q.owner === 0 && q.type === 'wall' && ray.ray.intersectsBox(q.tiles.reduce((b, m) => b.union(m.userData.box), new THREE.Box3())) && V(q.x, me.pos.y, q.z).distanceTo(me.pos) < 8) || null;
  }
}

function pickTile() {
  ray.set(camera.position, lookDir()); ray.near = 0; ray.far = 14;
  const hit = ray.intersectObjects(editing.tiles, false)[0];   // includes hidden tiles
  if (!hit) return;
  const m = hit.object;
  m.visible = !m.visible;
  if (m.visible && [me, bot].some(f => touches(m.userData.box, f.pos.x, f.pos.y, f.pos.z))) m.visible = false;
}

const rankText = () => `رانكك: ${['برونزي','فضي','ذهبي','بلاتيني','ماسي','أسطوري'][Math.min(5, Math.floor(rp / 100))]} (${rp} نقطة)`;

function finish(won) {
  inMatch = running = false; mode = null;
  const before = rp;
  rp = Math.max(0, rp + (won ? 25 : -20));
  save('hisn-rp', rp);
  $('msg').textContent = won ? `كسبت! رانكك زاد ${rp - before}` : `خسرت، رانكك قل ${before - rp}`;
  $('rank').textContent = rankText();
  $('play').textContent = 'ماتش جديد';
  $('quit').hidden = true; $('menu').hidden = false;
  document.exitPointerLock();
}

function showBinds() {
  const items = Object.keys(names).flatMap(a => {
    const label = document.createElement('span'), btn = document.createElement('button');
    label.textContent = names[a];
    btn.textContent = waiting === a ? 'دوس أي زرار' : binds[a].replace('Key', '');
    btn.onclick = () => { waiting = a; showBinds(); };
    return [label, btn];
  });
  const label = document.createElement('span'), range = document.createElement('input');
  label.textContent = 'حساسية الماوس';
  Object.assign(range, { type: 'range', min: 0.3, max: 3, step: 0.1, value: sens });
  range.oninput = () => save('hisn-sens', sens = +range.value);
  $('binds').replaceChildren(...items, label, range);
}

addEventListener('keydown', e => {
  if (waiting) {
    e.preventDefault();
    if (e.code !== 'Escape') {
      const other = Object.keys(binds).find(k => binds[k] === e.code);
      if (other) binds[other] = binds[waiting];
      binds[waiting] = e.code; save('hisn3d-binds', binds);
    }
    waiting = null; showBinds(); return;
  }
  if (!running) return;
  e.preventDefault();
  held[e.code] = true;
  if (e.repeat || freeze > 0) return;
  for (const type of ['wall', 'floor', 'ramp'])
    if (e.code === binds[type]) { mode = mode === type ? null : type; editing = null; held.Mouse0 = false; }
  if (e.code === binds.edit) { mode = null; toggleEdit(); }
  if (e.code === binds.reset && editing) close(editing);
  if (e.code === binds.reload && me.ammo < 25 && !me.reload) me.reload = t + 1.6;
});
addEventListener('keyup', e => held[e.code] = false);
addEventListener('mousedown', e => {
  if (!running || freeze > 0) return;
  if (e.button === 2) mode = null;   // right click cancels building
  if (e.button !== 0) return;
  editing ? pickTile() : held.Mouse0 = true;
});
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('mouseup', () => held.Mouse0 = false);
addEventListener('mousemove', e => {
  if (!running) return;
  me.yaw -= e.movementX * 0.0022 * sens;
  pitch = Math.max(-1.2, Math.min(1.2, pitch - e.movementY * 0.0022 * sens));
});

document.addEventListener('pointerlockchange', () => {
  running = inMatch && !!document.pointerLockElement;
  for (const k in held) held[k] = false;
  $('menu').hidden = running;
  if (inMatch && !running) { $('play').textContent = 'كمل اللعب'; $('quit').hidden = false; $('msg').textContent = 'اللعبة واقفة'; }
});
$('play').onclick = e => {
  e.target.blur(); waiting = null; $('binds').hidden = true;
  if (!inMatch) { score = [0, 0]; newRound(); inMatch = true; }
  renderer.domElement.requestPointerLock();
};
$('quit').onclick = () => finish(false);
const SITE_URL = '../index.html';   // حط هنا لينك موقعك
$('home').onclick = () => {
  if (inMatch) finish(false);   // leaving mid-match counts as a loss
  location.href = SITE_URL;
};
$('opts').onclick = () => { $('binds').hidden = !$('binds').hidden; waiting = null; showBinds(); };

function view() {
  camera.rotation.set(pitch, me.yaw, 0);
  const pivot = V(me.pos.x + Math.cos(me.yaw) * 0.8, me.pos.y + 1.9, me.pos.z - Math.sin(me.yaw) * 0.8);
  const back = lookDir().negate(), wall = cast(pivot, back, 4);
  camera.position.copy(pivot).addScaledVector(back, wall ? Math.max(0.3, wall.distance - 0.2) : 4);
  pieces.forEach(p => p.tiles.forEach(m => m.material.emissive.set(p === editing ? '#555555' : '#000000')));
  $('top').textContent = `انت ${score[0]} | الخصم ${score[1]}` + (editing ? ' | وضع الإيديت' : '') + (mode ? ` | وضع البناء: ${names[mode]}` : '') + (freeze > 0 && inMatch ? ' | استعد' : '');
  $('hud').textContent = `صحتك ${Math.max(0, me.hp)} | الخصم ${Math.max(0, bot.hp)} | طلقات ${me.reload ? '...' : me.ammo} | خشب ${Math.floor(me.mats)}`;
}

function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();
$('rank').textContent = rankText();
newRound(); freeze = 0;

let last = performance.now(), acc = 0;
function loop(now) {
  acc += Math.min(now - last, 100) / 1000; last = now;
  while (acc >= DT) { if (running) update(); acc -= DT; }
  for (let i = tracers.length - 1; i >= 0; i--)
    if (t > tracers[i].userData.until) { scene.remove(tracers[i]); tracers.splice(i, 1); }
  view();
  preview();
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);