// House Call — an original top-down curling game. No libraries, no network.
// You (crimson) vs the house skip (amber). 4 stones each per end, 4 ends.
// Aim with the mouse, hold SPACE (or mouse) to charge weight, release to deliver.
// Q/E set the turn (curl), sweep with mouse movement or by holding S while the
// stone slides: sweeping melts the pebble, so the stone runs farther and straighter.

const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
const W = 1280, H = 720;

// ---- sheet geometry (pixels). The sheet runs left (hack) to right (house). ----
const SHEET = { x: 70, y: 120, w: 1140, h: 460 };
const CY = SHEET.y + SHEET.h / 2;                 // centre line
const HACK = { x: SHEET.x + 90, y: CY };          // delivery point
const TEE = { x: SHEET.x + SHEET.w - 230, y: CY }; // centre of the house
const HOG_X = TEE.x - 330;                        // far hog line
const BACK_X = TEE.x + 150;                       // back line
const HOUSE_R = [150, 100, 55, 22];               // 12ft, 8ft, 4ft, button
const STONE_R = 17;
const STONES_PER_END = 4;
const ENDS = 4;

const TEAMS = [
  { name: 'YOU', colour: '#c6283c', dark: '#7e1626', light: '#ff8fa0' },
  { name: 'HOUSE', colour: '#e8a317', dark: '#96690a', light: '#ffd97a' },
];

// ---- tiny seeded rng so ?shot= scenes and AI jitter are reproducible ----
let seed = 1;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const params = new URLSearchParams(location.search);
seed = (parseInt(params.get('seed') || '7', 10) >>> 0) || 7;
const SHOT = params.get('shot');

// ---- audio: soft synthesized clicks and ice hiss, no assets ----
let AC = null;
function audio() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch { AC = null; } } if (AC && AC.state === 'suspended') AC.resume(); return AC; }
function thock(vol = 0.25, freq = 190) {
  const ac = audio(); if (!ac) return;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(freq, ac.currentTime);
  o.frequency.exponentialRampToValueAtTime(freq * 0.45, ac.currentTime + 0.09);
  g.gain.setValueAtTime(vol, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.12);
  o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + 0.13);
}
function chime(notes) {
  const ac = audio(); if (!ac) return;
  notes.forEach((f, i) => {
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + i * 0.13;
    o.type = 'triangle'; o.frequency.value = f;
    g.gain.setValueAtTime(0.16, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 0.55);
  });
}

// ---- game state ----
const S = {
  mode: 'title',            // title | aim | charge | slide | settle | endcard | over
  end: 1, hammer: 1,        // hammer = team with last stone (house starts)
  score: [0, 0], endScores: [],
  stones: [],               // {x,y,vx,vy,team,spin,dead,trail:[]}
  thrown: [0, 0], turn: 0,
  aim: { x: TEE.x, y: CY }, power: 0, chargeDir: 1, spin: 1,
  sweep: 0, sweepHeat: 0, brush: { x: 0, y: 0, active: false },
  message: '', messageT: 0, banner: '', bannerSub: '',
  aiTimer: 0, settleTimer: 0, shake: 0, time: 0,
  lastShot: null,           // {team, weight} for commentary
};
const mouse = { x: TEE.x, y: CY, down: false, moved: 0 };
const keys = {};

function say(msg, secs = 3.2) { S.message = msg; S.messageT = secs; }
function banner(t, sub = '') { S.banner = t; S.bannerSub = sub; }

function newMatch() {
  S.end = 1; S.hammer = 1; S.score = [0, 0]; S.endScores = [];
  startEnd();
}
function startEnd() {
  S.stones = []; S.thrown = [0, 0];
  S.turn = 1 - S.hammer;               // non-hammer throws first
  S.mode = 'aim'; S.power = 0; S.spin = 1;
  banner(`END ${S.end} of ${ENDS}`, S.hammer === 0 ? 'You hold the hammer — last stone is yours.' : 'The house holds the hammer.');
  say(S.turn === 0 ? 'Your stone. Aim with the mouse.' : 'House to play…');
  S.aiTimer = 1.1;
}
function stonesLeft(team) { return STONES_PER_END - S.thrown[team]; }
function liveStones() { return S.stones.filter(s => !s.dead); }
function distToTee(s) { return Math.hypot(s.x - TEE.x, s.y - TEE.y); }
function inHouse(s) { return distToTee(s) <= HOUSE_R[0] + STONE_R; }

// Who is counting right now, and how many?
function counting() {
  const inH = liveStones().filter(inHouse).sort((a, b) => distToTee(a) - distToTee(b));
  if (!inH.length) return { team: -1, count: 0 };
  const team = inH[0].team;
  let count = 0;
  for (const s of inH) { if (s.team !== team) break; count++; }
  return { team, count };
}

// ---- delivering a stone ----
function deliver(team, angle, speed, spin) {
  const st = {
    x: HACK.x, y: HACK.y,
    vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
    team, spin, dead: false, moving: true, trail: [], rot: 0,
  };
  S.stones.push(st);
  S.thrown[team]++;
  S.mode = 'slide'; S.sweep = 0; S.sweepHeat = 0;
  S.lastShot = { team, speed };
  thock(0.18, 140);
  return st;
}
// weight names, like a skip would call them
function weightName(speed) {
  if (speed < 275) return 'guard weight';
  if (speed < 332) return 'draw weight';
  if (speed < 365) return 'hack weight';
  if (speed < 415) return 'takeout weight';
  return 'peel weight';
}

// ---- physics ----
const FRICTION = 62;          // px/s^2 on fresh pebble
function stepPhysics(dt) {
  let anyMoving = false;
  for (const s of S.stones) {
    if (s.dead) continue;
    const sp = Math.hypot(s.vx, s.vy);
    if (sp > 0.5) {
      anyMoving = true;
      const isDelivered = s.moving && S.mode === 'slide';
      // sweeping: only helps the delivered stone, less friction, less curl
      const swept = isDelivered && S.sweep > 0.15;
      const fric = FRICTION * (swept ? 0.78 : 1);
      // curl: lateral drift grows as the stone slows, direction = spin
      const curlAmt = 26 * s.spin * Math.max(0, 1 - sp / 340) * (swept ? 0.6 : 1);
      const px = -s.vy / sp, py = s.vx / sp;      // perpendicular
      s.vx += px * curlAmt * dt; s.vy += py * curlAmt * dt;
      const nsp = Math.max(0, sp - fric * dt);
      const k = sp > 0 ? nsp / sp : 0;
      s.vx *= k; s.vy *= k;
      s.x += s.vx * dt; s.y += s.vy * dt;
      s.rot += sp * dt * 0.012 * s.spin;
      if (isDelivered && swept) {
        s.trail.push({ x: s.x + 26, y: s.y, a: 0.55 });
        if (s.trail.length > 90) s.trail.shift();
      }
      if (nsp <= 0.5) { s.vx = 0; s.vy = 0; }
    }
    for (const t of s.trail) t.a -= dt * 0.35;
    s.trail = s.trail.filter(t => t.a > 0);
  }
  // stone-stone collisions: equal mass, near-elastic
  const live = liveStones();
  for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
    const a = live[i], b = live[j];
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), min = STONE_R * 2;
    if (d > 0 && d < min) {
      const nx = dx / d, ny = dy / d, overlap = (min - d) / 2;
      a.x -= nx * overlap; a.y -= ny * overlap;
      b.x += nx * overlap; b.y += ny * overlap;
      const rvx = b.vx - a.vx, rvy = b.vy - a.vy;
      const rel = rvx * nx + rvy * ny;
      if (rel < 0) {
        const imp = -rel * 0.92;
        a.vx -= imp * nx; a.vy -= imp * ny;
        b.vx += imp * nx; b.vy += imp * ny;
        thock(Math.min(0.5, Math.abs(rel) / 500), 320);
        if (Math.abs(rel) > 130) S.shake = Math.min(6, Math.abs(rel) / 60);
        anyMoving = true;
      }
    }
  }
  // out of play: sides, back line, or stopped short of the hog line untouched
  for (const s of S.stones) {
    if (s.dead) continue;
    if (s.y < SHEET.y + STONE_R * 0.4 || s.y > SHEET.y + SHEET.h - STONE_R * 0.4 || s.x > BACK_X + STONE_R) {
      s.dead = true; s.vx = s.vy = 0;
    }
  }
  return anyMoving;
}

function finishShot() {
  const st = S.stones[S.stones.length - 1];
  if (st) st.moving = false;
  // hog-line rule: delivered stone that never crossed and touched nothing is removed
  if (st && !st.dead && st.x < HOG_X && liveStones().length === 1) {
    st.dead = true; say('Hogged! It never crossed the hog line — stone removed.');
  }
  const c = counting();
  if (c.team === 0) say(`You sit ${c.count}. ${stonesLeft(0) + stonesLeft(1)} stones to come.`);
  else if (c.team === 1) say(`House sits ${c.count}.`);
  else say('Blank house so far.');
  // next turn
  const other = 1 - S.turn;
  if (stonesLeft(other) > 0) S.turn = other;
  else if (stonesLeft(S.turn) > 0) { /* same team again (shouldn't happen) */ }
  else { endOfEnd(); return; }
  S.mode = 'aim'; S.power = 0; S.aiTimer = 1.0 + rnd() * 0.7;
  if (S.turn === 0) say('Your stone — aim, hold to charge, release.');
}

function endOfEnd() {
  const c = counting();
  const pts = [0, 0];
  if (c.team >= 0) pts[c.team] = c.count;
  S.score[0] += pts[0]; S.score[1] += pts[1];
  S.endScores.push(pts);
  // hammer passes to the team that did not score; blank end keeps it
  if (c.team >= 0) S.hammer = 1 - c.team;
  S.mode = 'endcard';
  if (c.team === 0) { banner(`YOU TAKE ${c.count}`, `End ${S.end}: ${S.score[0]} – ${S.score[1]}`); chime([523, 659, 784]); }
  else if (c.team === 1) { banner(`HOUSE TAKES ${c.count}`, `End ${S.end}: ${S.score[0]} – ${S.score[1]}`); chime([392, 330, 262]); }
  else { banner('BLANK END', `No score. Hammer stays. ${S.score[0]} – ${S.score[1]}`); chime([440, 440]); }
  S.settleTimer = 3.4;
}

// ---- the house skip (AI) ----
function aiShoot() {
  const c = counting();
  const mine = liveStones().filter(s => s.team === 1).sort((a, b) => distToTee(a) - distToTee(b));
  const theirs = liveStones().filter(s => s.team === 0 && inHouse(s)).sort((a, b) => distToTee(a) - distToTee(b));
  const lastStone = stonesLeft(1) === 1 && stonesLeft(0) === 0;
  let target = { x: TEE.x, y: CY }, speed = 318, spin = rnd() < 0.5 ? 1 : -1, call = 'draw to the button';
  const roll = rnd();
  if (theirs.length && (c.team === 0 || roll < 0.55)) {
    // takeout on their best stone, or freeze behind it late
    const t = theirs[0];
    if (lastStone && c.team === 1) { target = { x: TEE.x - 40, y: CY + (rnd() < 0.5 ? -70 : 70) }; speed = 300; call = 'draw in for another'; }
    else { target = { x: t.x, y: t.y }; speed = 388 + rnd() * 30; call = 'takeout!'; }
  } else if (!mine.length && stonesLeft(0) > 0 && roll < 0.4) {
    target = { x: HOG_X + 90, y: CY + (rnd() < 0.5 ? -46 : 46) }; speed = 268; call = 'centre guard';
  } else if (mine.length && c.team === 1 && roll < 0.5) {
    target = { x: mine[0].x - 44, y: mine[0].y + (rnd() < 0.5 ? -30 : 30) }; speed = 294; call = 'guard the shot stone';
  } else {
    target = { x: TEE.x + (rnd() * 50 - 35), y: CY + (rnd() * 90 - 45) };
    speed = 312 + rnd() * 14; call = 'draw to the house';
  }
  // aim off for curl, add human error (tighter when it matters)
  const err = (lastStone ? 0.006 : 0.011) * (rnd() * 2 - 1);
  const aimY = target.y - spin * 56;
  const angle = Math.atan2(aimY - HACK.y, target.x - HACK.x) + err;
  speed *= 1 + (rnd() * 2 - 1) * 0.022;
  say(`House calls ${call} — ${weightName(speed)}.`);
  deliver(1, angle, speed, spin);
}

// ---- input ----
function toGame(e) {
  const r = cv.getBoundingClientRect();
  return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
}
cv.addEventListener('mousemove', e => {
  const p = toGame(e);
  mouse.moved += Math.hypot(p.x - mouse.x, p.y - mouse.y);
  mouse.x = p.x; mouse.y = p.y;
});
cv.addEventListener('mousedown', e => { audio(); mouse.down = true; press(); });
addEventListener('mouseup', () => { mouse.down = false; release(); });
addEventListener('keydown', e => {
  if (e.repeat) return;
  keys[e.key.toLowerCase()] = true;
  if (e.key === ' ') { e.preventDefault(); audio(); press(); }
  if (e.key.toLowerCase() === 'q') S.spin = -1;
  if (e.key.toLowerCase() === 'e') S.spin = 1;
  if (e.key.toLowerCase() === 'r' && (S.mode === 'over' || S.mode === 'title')) newMatch();
});
addEventListener('keyup', e => {
  keys[e.key.toLowerCase()] = false;
  if (e.key === ' ') { e.preventDefault(); release(); }
});
function press() {
  if (S.mode === 'title' || S.mode === 'over') { newMatch(); return; }
  if (S.mode === 'aim' && S.turn === 0) { S.mode = 'charge'; S.power = 0; S.chargeDir = 1; }
}
function release() {
  if (S.mode !== 'charge') return;
  const speed = 235 + S.power * 225;                 // 235..460 px/s
  const aimY = S.aim.y - S.spin * 56;                // allow for curl
  const angle = Math.atan2(aimY - HACK.y, Math.max(S.aim.x, HACK.x + 60) - HACK.x);
  say(`Away — ${weightName(speed)}. Sweep! (move mouse / hold S)`);
  deliver(0, angle, speed, S.spin);
}

// ---- update ----
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000); last = now;
  S.time += dt;
  if (S.messageT > 0) S.messageT -= dt;
  if (S.shake > 0) S.shake = Math.max(0, S.shake - dt * 14);

  if (S.mode === 'aim' || S.mode === 'charge') {
    S.aim.x = Math.max(HACK.x + 80, mouse.x);
    S.aim.y = Math.max(SHEET.y + 20, Math.min(SHEET.y + SHEET.h - 20, mouse.y));
    if (keys['arrowup'] || keys['w']) S.aim.y -= 260 * dt;
    if (keys['arrowdown']) S.aim.y += 260 * dt;
    if (S.mode === 'charge') {
      S.power += S.chargeDir * dt * 0.85;
      if (S.power >= 1) { S.power = 1; S.chargeDir = -1; }
      if (S.power <= 0) { S.power = 0; S.chargeDir = 1; }
    }
    if (S.turn === 1 && S.mode === 'aim') {
      S.aiTimer -= dt;
      if (S.aiTimer <= 0) aiShoot();
    }
  }
  if (S.mode === 'slide') {
    // sweeping input: mouse wiggle or holding S / mouse button
    const wiggle = Math.min(1, mouse.moved / 26);
    mouse.moved = 0;
    const want = (keys['s'] || mouse.down) ? 1 : wiggle;
    S.sweep += (want - S.sweep) * Math.min(1, dt * 7);
    S.sweepHeat = Math.max(0, Math.min(1, S.sweepHeat + (S.sweep > 0.4 ? dt * 0.5 : -dt * 0.8)));
    const st = S.stones[S.stones.length - 1];
    if (st) { S.brush.x = st.x + 34; S.brush.y = st.y + Math.sin(S.time * 22) * 16 * S.sweep; S.brush.active = S.sweep > 0.12; }
    if (!stepPhysics(dt)) { S.mode = 'settle'; S.settleTimer = 0.9; }
  } else if (S.mode === 'settle') {
    stepPhysics(dt);
    S.settleTimer -= dt;
    if (S.settleTimer <= 0) finishShot();
  } else if (S.mode === 'endcard') {
    S.settleTimer -= dt;
    if (S.settleTimer <= 0) {
      if (S.end >= ENDS) {
        S.mode = 'over';
        const w = S.score[0] === S.score[1] ? -1 : (S.score[0] > S.score[1] ? 0 : 1);
        banner(w === 0 ? 'YOU WIN THE HOUSE' : w === 1 ? 'HOUSE KEEPS THE HOUSE' : 'ALL SQUARE',
          `Final: ${S.score[0]} – ${S.score[1]} over ${ENDS} ends. Click or press R to play again.`);
        if (w === 0) chime([523, 659, 784, 1047]);
      } else { S.end++; startEnd(); }
    }
  }
  draw();
  requestAnimationFrame(frame);
}

// ---- drawing ----
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function draw() {
  ctx.save();
  if (S.shake > 0) ctx.translate((rnd() - 0.5) * S.shake, (rnd() - 0.5) * S.shake);
  // room
  const room = ctx.createLinearGradient(0, 0, 0, H);
  room.addColorStop(0, '#13273c'); room.addColorStop(1, '#0a1522');
  ctx.fillStyle = room; ctx.fillRect(-10, -10, W + 20, H + 20);
  drawSheet();
  // brush trails under stones
  for (const s of S.stones) for (const t of s.trail) {
    ctx.fillStyle = `rgba(190,225,250,${t.a * 0.5})`;
    ctx.beginPath(); ctx.ellipse(t.x, t.y, 30, 13, 0, 0, Math.PI * 2); ctx.fill();
  }
  if ((S.mode === 'aim' || S.mode === 'charge') && S.turn === 0) drawAim();
  for (const s of S.stones) if (!s.dead) drawStone(s);
  if (S.mode === 'slide' && S.brush.active) drawBrush();
  ctx.restore();
  drawHUD();
  if (S.mode === 'title') drawTitle();
  if (S.mode === 'endcard' || S.mode === 'over') drawBanner();
}

function drawSheet() {
  // boards
  ctx.fillStyle = '#274b6b'; rr(SHEET.x - 14, SHEET.y - 14, SHEET.w + 28, SHEET.h + 28, 16); ctx.fill();
  // ice
  const ice = ctx.createLinearGradient(SHEET.x, 0, SHEET.x + SHEET.w, 0);
  ice.addColorStop(0, '#dceef8'); ice.addColorStop(0.55, '#eef7fc'); ice.addColorStop(1, '#d8ecf7');
  ctx.fillStyle = ice; rr(SHEET.x, SHEET.y, SHEET.w, SHEET.h, 8); ctx.fill();
  // pebble speckle (deterministic)
  ctx.fillStyle = 'rgba(150,190,220,0.35)';
  let px = 12345;
  const pr = () => { px = (px * 1664525 + 1013904223) >>> 0; return px / 4294967296; };
  for (let i = 0; i < 420; i++) ctx.fillRect(SHEET.x + pr() * SHEET.w, SHEET.y + pr() * SHEET.h, 2, 2);
  // house rings
  const ringCols = ['#2e6fb7', '#f4f9fc', '#c6283c', '#f4f9fc'];
  HOUSE_R.forEach((r, i) => {
    ctx.fillStyle = ringCols[i];
    ctx.beginPath(); ctx.arc(TEE.x, TEE.y, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(20,50,80,0.25)'; ctx.stroke();
  });
  // lines
  ctx.strokeStyle = 'rgba(30,70,110,0.55)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(SHEET.x + 24, CY); ctx.lineTo(SHEET.x + SHEET.w - 24, CY); ctx.stroke(); // centre
  ctx.beginPath(); ctx.moveTo(TEE.x, SHEET.y + 16); ctx.lineTo(TEE.x, SHEET.y + SHEET.h - 16); ctx.stroke(); // tee line
  ctx.strokeStyle = '#c6283c'; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(HOG_X, SHEET.y + 10); ctx.lineTo(HOG_X, SHEET.y + SHEET.h - 10); ctx.stroke(); // hog
  ctx.strokeStyle = 'rgba(30,70,110,0.7)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(BACK_X, SHEET.y + 10); ctx.lineTo(BACK_X, SHEET.y + SHEET.h - 10); ctx.stroke(); // back
  ctx.fillStyle = 'rgba(30,70,110,0.75)'; ctx.font = '600 13px Georgia'; ctx.textAlign = 'center';
  ctx.fillText('HOG LINE', HOG_X, SHEET.y + SHEET.h - 18);
  ctx.fillText('BACK LINE', BACK_X, SHEET.y + 30);
  // hack
  ctx.fillStyle = '#33475e'; rr(HACK.x - 26, CY - 30, 12, 60, 4); ctx.fill();
  ctx.fillStyle = 'rgba(30,70,110,0.75)'; ctx.fillText('HACK', HACK.x - 20, CY + 58);
  // free-guard zone tint
  ctx.fillStyle = 'rgba(46,111,183,0.07)';
  ctx.fillRect(HOG_X, SHEET.y + 8, TEE.x - HOUSE_R[0] - HOG_X, SHEET.h - 16);
}

function drawStone(s) {
  const t = TEAMS[s.team];
  ctx.fillStyle = 'rgba(20,45,70,0.30)';
  ctx.beginPath(); ctx.ellipse(s.x + 3, s.y + 6, STONE_R, STONE_R * 0.82, 0, 0, Math.PI * 2); ctx.fill();
  const g = ctx.createRadialGradient(s.x - 6, s.y - 7, 3, s.x, s.y, STONE_R + 2);
  g.addColorStop(0, '#fdfdfd'); g.addColorStop(0.65, '#c9d4dc'); g.addColorStop(1, '#8fa3b0');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(s.x, s.y, STONE_R, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(40,60,80,0.5)'; ctx.lineWidth = 1.5; ctx.stroke();
  // coloured handle ring, rotating with the stone
  ctx.strokeStyle = t.colour; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(s.x, s.y, STONE_R - 6, s.rot, s.rot + Math.PI * 1.55); ctx.stroke();
  ctx.fillStyle = t.dark;
  ctx.beginPath(); ctx.arc(s.x, s.y, 5.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = t.light;
  ctx.beginPath(); ctx.arc(s.x - 1.6, s.y - 1.6, 1.8, 0, Math.PI * 2); ctx.fill();
}

function drawAim() {
  // predicted line with curl bend
  const aimY = S.aim.y - S.spin * 56;
  ctx.strokeStyle = 'rgba(198,40,60,0.65)'; ctx.lineWidth = 2.5; ctx.setLineDash([9, 8]);
  ctx.beginPath(); ctx.moveTo(HACK.x, HACK.y);
  ctx.quadraticCurveTo((HACK.x + S.aim.x) / 2, (HACK.y + aimY) / 2, S.aim.x, S.aim.y);
  ctx.stroke(); ctx.setLineDash([]);
  // broom target
  ctx.strokeStyle = '#c6283c'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(S.aim.x, S.aim.y, 15, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(S.aim.x - 22, S.aim.y); ctx.lineTo(S.aim.x + 22, S.aim.y);
  ctx.moveTo(S.aim.x, S.aim.y - 22); ctx.lineTo(S.aim.x, S.aim.y + 22); ctx.stroke();
  // ghost stone at hack
  drawStone({ x: HACK.x, y: HACK.y, team: 0, rot: S.spin > 0 ? 0.4 : 2.4, trail: [] });
  // turn indicator
  ctx.fillStyle = '#12314e'; ctx.font = '700 17px Georgia'; ctx.textAlign = 'left';
  ctx.fillText(S.spin > 0 ? 'Turn: in-turn ↷ (Q/E)' : 'Turn: out-turn ↶ (Q/E)', HACK.x - 40, CY - 84);
  if (S.mode === 'charge') {
    const speed = 235 + S.power * 225;
    const bx = HACK.x - 40, by = CY + 92, bw = 300;
    ctx.fillStyle = 'rgba(10,25,40,0.75)'; rr(bx - 8, by - 30, bw + 16, 62, 10); ctx.fill();
    const grad = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    grad.addColorStop(0, '#7fc8a9'); grad.addColorStop(0.55, '#f2c14e'); grad.addColorStop(1, '#d64550');
    ctx.fillStyle = grad; rr(bx, by, bw * S.power, 16, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; rr(bx, by, bw, 16, 8); ctx.stroke();
    // draw-weight marker
    const dw = (318 - 235) / 225;
    ctx.fillStyle = '#fff'; ctx.fillRect(bx + bw * dw - 1.5, by - 5, 3, 26);
    ctx.font = '700 16px Georgia'; ctx.fillStyle = '#fff';
    ctx.fillText(`${weightName(speed)} — release to deliver`, bx, by - 10);
  }
}

function drawBrush() {
  const b = S.brush;
  ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(-0.5 + Math.sin(S.time * 22) * 0.18 * S.sweep);
  ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(64, -74); ctx.stroke();
  ctx.fillStyle = '#274b6b'; rr(-26, -9, 52, 18, 6); ctx.fill();
  ctx.fillStyle = '#f2c14e'; rr(-26, 4, 52, 6, 3); ctx.fill();
  ctx.restore();
  if (S.sweepHeat > 0.55) {
    ctx.fillStyle = '#c6283c'; ctx.font = 'italic 700 19px Georgia'; ctx.textAlign = 'center';
    ctx.fillText('HARD! HARD!', b.x + 10, b.y - 66);
  }
}

function drawHUD() {
  // top bar: end, hammer, score
  ctx.fillStyle = 'rgba(8,20,34,0.88)'; rr(40, 22, W - 80, 74, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(140,190,230,0.35)'; ctx.stroke();
  ctx.textAlign = 'left'; ctx.fillStyle = '#dceef8';
  ctx.font = '700 30px Georgia'; ctx.fillText('HOUSE CALL', 64, 68);
  ctx.font = 'italic 15px Georgia'; ctx.fillStyle = '#9fc3dd';
  ctx.fillText('a curling game', 272, 68);
  ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.font = '700 26px Georgia';
  ctx.fillText(`END ${Math.min(S.end, ENDS)} / ${ENDS}`, W / 2 - 150, 58);
  ctx.font = '15px Georgia'; ctx.fillStyle = '#9fc3dd';
  ctx.fillText(S.hammer === 0 ? '🔨 hammer: YOU' : '🔨 hammer: HOUSE', W / 2 - 150, 82);
  // score blocks
  TEAMS.forEach((t, i) => {
    const x = W / 2 + 30 + i * 230;
    ctx.fillStyle = t.colour; rr(x, 34, 200, 50, 10); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = '700 19px Georgia'; ctx.textAlign = 'left';
    ctx.fillText(t.name, x + 16, 66);
    ctx.font = '700 32px Georgia'; ctx.textAlign = 'right';
    ctx.fillText(String(S.score[i]), x + 182, 70);
    // stones remaining pips
    for (let k = 0; k < STONES_PER_END; k++) {
      ctx.fillStyle = k < stonesLeft(i) ? '#fff' : 'rgba(255,255,255,0.25)';
      ctx.beginPath(); ctx.arc(x + 24 + k * 20, 96, 6, 0, Math.PI * 2); ctx.fill();
    }
  });
  // counting now
  const c = counting();
  ctx.textAlign = 'center'; ctx.font = 'italic 600 17px Georgia';
  ctx.fillStyle = c.team === 0 ? '#ff8fa0' : c.team === 1 ? '#ffd97a' : '#9fc3dd';
  const countTxt = S.mode === 'title' ? '' :
    c.team >= 0 ? `${TEAMS[c.team].name} counting ${c.count}` : 'house is blank';
  ctx.fillText(countTxt, W / 2, SHEET.y + SHEET.h + 40);
  // message + controls
  if (S.messageT > 0 && S.message) {
    ctx.font = '600 20px Georgia'; ctx.fillStyle = '#eaf4fb';
    ctx.fillText(S.message, W / 2, H - 44);
  }
  ctx.font = '14px Georgia'; ctx.fillStyle = 'rgba(159,195,221,0.85)';
  ctx.fillText('Mouse aim · hold SPACE / mouse to charge weight · Q/E turn · sweep: wiggle mouse or hold S', W / 2, H - 16);
}

function drawTitle() {
  ctx.fillStyle = 'rgba(6,16,28,0.62)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff'; ctx.font = '700 92px Georgia';
  ctx.fillText('HOUSE CALL', W / 2, 268);
  ctx.font = 'italic 26px Georgia'; ctx.fillStyle = '#bcd9ee';
  ctx.fillText('Four ends. Four stones each. Closest to the button counts.', W / 2, 316);
  ctx.font = '20px Georgia'; ctx.fillStyle = '#dceef8';
  const lines = [
    'Aim with the mouse — the dashed line bends with the turn (Q / E).',
    'Hold SPACE to charge the weight, release to deliver.',
    'Sweep hard (wiggle the mouse, or hold S) to carry it farther and straighter.',
    'Guards, draws, freezes and takeouts: out-skip the house.',
  ];
  lines.forEach((l, i) => ctx.fillText(l, W / 2, 384 + i * 34));
  const pulse = 0.75 + Math.sin(S.time * 3.2) * 0.25;
  ctx.fillStyle = `rgba(242,193,78,${pulse})`; ctx.font = '700 30px Georgia';
  ctx.fillText('Click or press SPACE to play', W / 2, 588);
}

function drawBanner() {
  ctx.fillStyle = 'rgba(6,16,28,0.55)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff'; ctx.font = '700 68px Georgia';
  ctx.fillText(S.banner, W / 2, 330);
  ctx.font = 'italic 24px Georgia'; ctx.fillStyle = '#bcd9ee';
  ctx.fillText(S.bannerSub, W / 2, 382);
  // end-by-end table
  if (S.endScores.length) {
    ctx.font = '600 19px Georgia'; ctx.fillStyle = '#dceef8';
    const heads = S.endScores.map((_, i) => `E${i + 1}`).join('    ');
    ctx.fillText(heads, W / 2, 446);
    ctx.fillStyle = '#ff8fa0';
    ctx.fillText(S.endScores.map(p => p[0]).join('    '), W / 2, 478);
    ctx.fillStyle = '#ffd97a';
    ctx.fillText(S.endScores.map(p => p[1]).join('    '), W / 2, 508);
  }
}

// ---- deterministic scenes for screenshots (?shot=start|play|end) ----
function placeStone(team, x, y, rot = 0) {
  S.stones.push({ x, y, vx: 0, vy: 0, team, spin: 1, dead: false, moving: false, trail: [], rot });
}
function shotScene(name) {
  S.score = [3, 2]; S.endScores = [[2, 0], [0, 2], [1, 0]];
  if (name === 'start') {
    S.mode = 'title'; S.end = 1; S.hammer = 1; S.score = [0, 0]; S.endScores = [];
    placeStone(0, TEE.x - 26, CY - 30, 0.6); placeStone(1, TEE.x + 44, CY + 38, 2.1);
    placeStone(0, HOG_X + 120, CY - 8, 1.2); placeStone(1, TEE.x - 88, CY + 66, 0.2);
    S.thrown = [2, 2];
  } else if (name === 'play') {
    S.mode = 'slide'; S.end = 4; S.hammer = 0; S.turn = 0; S.thrown = [3, 4];
    placeStone(1, TEE.x - 18, CY + 12, 1.4);            // house shot stone
    placeStone(0, TEE.x + 52, CY - 44, 0.4);
    placeStone(1, HOG_X + 110, CY - 40, 2.6);           // guard
    placeStone(0, TEE.x - 96, CY + 58, 1.0);
    placeStone(1, TEE.x + 96, CY + 30, 0.9);
    placeStone(0, TEE.x - 150, CY - 96, 2.2);
    placeStone(1, TEE.x - 60, CY - 118, 0.1);
    const st = { x: HOG_X - 130, y: CY + 26, vx: 210, vy: -8, team: 0, spin: 1, dead: false, moving: true, trail: [], rot: 0.8 };
    for (let i = 0; i < 46; i++) st.trail.push({ x: st.x - i * 9, y: st.y + Math.sin(i * 0.35) * 7 + i * 0.55, a: 0.55 - i * 0.009 });
    S.stones.push(st);
    S.sweep = 0.95; S.sweepHeat = 0.85;
    S.brush = { x: st.x + 34, y: st.y - 6, active: true };
    say('Away — draw weight. Sweep! (move mouse / hold S)', 99);
  } else if (name === 'end') {
    S.mode = 'endcard'; S.end = 4; S.hammer = 1; S.thrown = [4, 4];
    S.score = [5, 2]; S.endScores = [[2, 0], [0, 2], [1, 0], [2, 0]];
    placeStone(0, TEE.x - 14, CY - 10, 0.5); placeStone(0, TEE.x + 40, CY + 34, 1.8);
    placeStone(1, TEE.x + 84, CY - 52, 2.4); placeStone(1, HOG_X + 130, CY + 44, 0.3);
    placeStone(0, TEE.x - 104, CY + 72, 1.1); placeStone(1, TEE.x - 128, CY - 84, 2.9);
    banner('YOU TAKE 2', 'End 4: 5 – 2');
    S.settleTimer = 999;
  }
  draw();
}

if (SHOT) { shotScene(SHOT); }
else { S.mode = 'title'; requestAnimationFrame(frame); }
