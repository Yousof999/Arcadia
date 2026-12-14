const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const overlay = document.getElementById('overlay');
const keys = { left: false, right: false, jump: false };
const MAX_LEVEL = 50;
let WORLD, door, level = 1;
try { level = Math.min(MAX_LEVEL, Math.max(1, +localStorage.getItem('natta-level') || 1)); } catch {}
const saveLevel = () => { try { localStorage.setItem('natta-level', level); } catch {} };

let solids = [];   // [x, y, width, height]

let player, gems, bugs, camera, score, lives, playing = false, coyote, jumpHeld;

function reset() {
  let seed = level * 7919;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const hard = (level - 1) / (MAX_LEVEL - 1);   // 0 to 1
  const count = 5 + Math.floor(hard * 11);
  solids = []; gems = []; bugs = [];
  score = 0; lives = 3;
  let x = 0;
  for (let i = 0; i < count; i++) {
    const last = i === count - 1;
    const len = i === 0 || last ? 500 : 320 + rnd() * (240 - hard * 120);
    solids.push([x, 390, len, 60]);
    if (i && !last) {
      if (rnd() < 0.45 + hard * 0.5) {
        const v = (1.4 + hard * 1.5) * -1;
        bugs.push({ x: x + len - 60, y: 366, w: 34, h: 24, min: x + 130, max: x + len - 10, v, dead: false });
      }
      // platforms stay away from the edges so they never block a jump over a gap
      const w = 110 - hard * 40, px = x + 120 + rnd() * Math.max(0, len - 240 - w);
      solids.push([px, 290, w, 24]);
      gems.push({ x: px + w / 2, y: 255, taken: false });
    }
    if (last) { door = x + len - 150; WORLD = x + len; break; }
    // widest gap is 150, a full jump covers about 180
    const gap = 90 + hard * 35 + rnd() * 25;
    gems.push({ x: x + len + gap / 2, y: 300, taken: false });
    x += len + gap;
  }
  spawn();
}

function spawn() {
  player = { x: 60, y: 300, w: 30, h: 36, vx: 0, vy: 0, face: 1 };
  camera = 0; coyote = 0; jumpHeld = false;
}

const hit = (a, x, y, w, h) => a.x < x + w && a.x + a.w > x && a.y < y + h && a.y + a.h > y;

function end(text, button) {
  playing = false;
  document.getElementById('msg').textContent = text;
  document.getElementById('start').textContent = button;
  overlay.hidden = false;
}

function loseLife() {
  lives--;
  if (lives <= 0) end('خلصت المحاولات في المستوى ' + level, 'حاول تاني');
  else spawn();
}

function update() {
  const p = player;
  p.vx = (keys.right - keys.left) * 4.5;
  if (p.vx) p.face = Math.sign(p.vx);

  if (keys.jump && !jumpHeld && coyote > 0) { p.vy = -12.5; coyote = 0; }
  if (!keys.jump && p.vy < -5) p.vy = -5;   // short press = small jump
  jumpHeld = keys.jump;
  p.vy = Math.min(p.vy + 0.6, 12);
  coyote--;

  p.x = Math.max(0, Math.min(WORLD - p.w, p.x + p.vx));
  for (const [x,y,w,h] of solids)
    if (hit(p,x,y,w,h)) p.x = p.vx > 0 ? x - p.w : x + w;

  p.y += p.vy;
  for (const [x,y,w,h] of solids)
    if (hit(p,x,y,w,h)) {
      if (p.vy > 0) { p.y = y - p.h; coyote = 7; }
      else p.y = y + h;
      p.vy = 0;
    }

  if (p.y > 470) return loseLife();

  for (const g of gems)
    if (!g.taken && hit(p, g.x - 10, g.y - 12, 20, 24)) { g.taken = true; score++; }

  for (const b of bugs) {
    if (b.dead) continue;
    b.x += b.v;
    if (b.x < b.min || b.x + b.w > b.max) b.v *= -1;
    if (hit(p, b.x, b.y, b.w, b.h)) {
      if (p.vy > 0 && p.y + p.h - b.y < 18) { b.dead = true; p.vy = -9; }
      else return loseLife();
    }
  }

  if (p.x > door + 10) {
    const got = 'جمعت ' + score + ' من ' + gems.length + ' جوهرة';
    if (level === MAX_LEVEL) { end('مبروك! خلصت الـ 50 مستوى. ' + got, 'العب الأخير تاني'); return; }
    level++; saveLevel();
    end('كسبت المستوى! ' + got, 'المستوى ' + level);
  }
  camera = Math.max(0, Math.min(WORLD - 800, p.x - 320));
}

function box(x, y, w, h, color, r = 0) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h);
  ctx.fill();
}

function poly(color, points) {
  ctx.fillStyle = color;
  ctx.beginPath();
  points.forEach(([x,y]) => ctx.lineTo(x, y));
  ctx.fill();
}

function draw() {
  const sky = ctx.createLinearGradient(0, 0, 0, 450);
  sky.addColorStop(0, '#4B3A7A'); sky.addColorStop(1, '#F28C45');
  box(0, 0, 800, 450, sky);
  box(590, 60, 90, 90, '#FFD45C', 45);
  // pyramids move slower than the ground
  for (let i = 0; i < 20; i++) {
    const x = i * 360 - camera * 0.3;
    poly('#8A4F6E', [[x,390],[x+140,220 + (i%2)*50],[x+280,390]]);
  }

  ctx.save();
  ctx.translate(-camera, 0);
  for (const [x,y,w,h] of solids) {
    box(x, y, w, h, '#B9713F', 6);
    box(x, y, w, 10, '#E9B96E', 5);
  }
  for (const g of gems)
    if (!g.taken) poly('#5CF2E3', [[g.x,g.y-12],[g.x+10,g.y],[g.x,g.y+12],[g.x-10,g.y]]);
  for (const b of bugs) {
    if (b.dead) continue;
    box(b.x, b.y, b.w, 19, '#2B2350', 10);
    box(b.x + (b.v > 0 ? 23 : 5), b.y + 5, 6, 6, '#FF5A5F', 3);
    box(b.x + 4, b.y + 18, 5, 6, '#2B2350');
    box(b.x + 25, b.y + 18, 5, 6, '#2B2350');
  }
  // exit door
  box(door, 300, 60, 90, '#2B2350', 30);
  box(door + 10, 312, 40, 78, '#FFD45C', 20);

  const p = player;
  box(p.x, p.y, p.w, p.h, '#1FA6A0', 14);
  box(p.x - 2, p.y + 21, p.w + 4, 7, '#FFD45C', 3);          // scarf
  box(p.face > 0 ? p.x - 10 : p.x + p.w, p.y + 22, 12, 5, '#FFD45C', 2);
  for (const dx of [-6, 6]) {
    box(p.x + 11 + dx + p.face * 3, p.y + 8, 8, 10, '#fff', 4);
    box(p.x + 13 + dx + p.face * 5, p.y + 11, 4, 5, '#2B2350', 2);
  }
  ctx.restore();

  ctx.fillStyle = '#fff';
  ctx.font = '24px Lalezar, Tahoma';
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.fillText('الجواهر: ' + score, 780, 32);
  ctx.textAlign = 'center';
  ctx.fillText('المستوى ' + level + ' / ' + MAX_LEVEL, 400, 32);
  ctx.textAlign = 'left';
  ctx.fillText('المحاولات: ' + lives, 20, 32);
}

const map = { ArrowLeft:'left', KeyA:'left', ArrowRight:'right', KeyD:'right', Space:'jump', ArrowUp:'jump', KeyW:'jump' };
for (const type of ['keydown', 'keyup'])
  addEventListener(type, e => {
    if (!map[e.code] || !playing) return;
    e.preventDefault();
    keys[map[e.code]] = type === 'keydown';
  });

document.querySelectorAll('[data-key]').forEach(btn => {
  const set = v => e => { e.preventDefault(); keys[btn.dataset.key] = v; };
  btn.addEventListener('pointerdown', set(true));
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => btn.addEventListener(t, set(false)));
});

document.getElementById('start').onclick = e => {
  e.target.blur();
  reset();
  keys.left = keys.right = keys.jump = false;
  overlay.hidden = true;
  playing = true;
};

document.getElementById('restart').onclick = () => {
  level = 1; saveLevel();
  document.getElementById('start').click();
};

// fixed 60 updates per second on any screen
let last = performance.now(), acc = 0;
function loop(now) {
  acc += Math.min(now - last, 100);
  last = now;
  while (acc >= 1000 / 60) {
    if (playing) update();
    acc -= 1000 / 60;
  }
  draw();
  requestAnimationFrame(loop);
}
reset();
requestAnimationFrame(loop);