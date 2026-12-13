/* پرواز آسمان — Sky Flight
 * A simple, kid-friendly airplane game for ages 4+.
 * Pure canvas, no external assets, no network, no ads.
 */
(function () {
  'use strict';

  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');

  var scoreEl = document.getElementById('score');
  var heartsEl = document.getElementById('hearts');
  var startBestEl = document.getElementById('startBest');
  var finalScoreEl = document.getElementById('finalScore');
  var finalBestEl = document.getElementById('finalBest');

  var screens = {
    start: document.getElementById('screen-start'),
    pause: document.getElementById('screen-pause'),
    over: document.getElementById('screen-over')
  };
  var btnSound = document.getElementById('btn-sound');
  var btnPause = document.getElementById('btn-pause');

  var W = 0, H = 0, S = 1, DPR = 1;
  var bgGrad = null;

  var state = 'start'; // start | playing | paused | over
  var score = 0;
  var hearts = 3;
  var maxHearts = 3;
  var best = 0;
  var time = 0;
  var shake = 0;
  var spawnTimer = 1.2;
  var clouds = [];
  var entities = [];
  var particles = [];

  var pointer = { active: false, x: 0, y: 0 };
  var keys = { left: false, right: false, up: false, down: false };

  var plane = { x: 0, y: 0, vx: 0, vy: 0, r: 30, tilt: 0, prevY: 0, invuln: 0 };

  var STORE_BEST = 'parvaz.best';
  var STORE_MUTE = 'parvaz.mute';

  /* ---------------- Persian digits ---------------- */
  function fa(n) {
    var s = String(n);
    var map = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
    return s.replace(/[0-9]/g, function (d) { return map[+d]; });
  }

  /* ---------------- Sound (synthesized, no files) ---------------- */
  var audio = null;
  var muted = false;
  try { muted = localStorage.getItem(STORE_MUTE) === '1'; } catch (e) { muted = false; }

  function audioCtx() {
    if (muted) return null;
    if (!audio) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      audio = new AC();
    }
    if (audio.state === 'suspended') audio.resume();
    return audio;
  }

  function tone(freq, start, dur, type, vol) {
    var a = audioCtx();
    if (!a) return;
    var t0 = a.currentTime + (start || 0);
    var osc = a.createOscillator();
    var gain = a.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol || 0.18, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(a.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  var sfx = {
    star: function () { tone(880, 0, 0.12, 'triangle', 0.16); tone(1320, 0.06, 0.14, 'triangle', 0.12); },
    heart: function () { tone(523, 0, 0.1, 'sine', 0.16); tone(784, 0.09, 0.16, 'sine', 0.16); },
    hit: function () { tone(180, 0, 0.22, 'sawtooth', 0.16); tone(110, 0.08, 0.28, 'sawtooth', 0.12); },
    start: function () { tone(523, 0, 0.1, 'triangle', 0.14); tone(659, 0.1, 0.1, 'triangle', 0.14); tone(784, 0.2, 0.16, 'triangle', 0.14); },
    over: function () { tone(660, 0, 0.16, 'triangle', 0.14); tone(440, 0.14, 0.24, 'triangle', 0.14); }
  };

  function updateSoundIcon() {
    btnSound.classList.toggle('muted', muted);
    btnSound.setAttribute('aria-label', muted ? 'روشن کردن صدا' : 'بیکار کردن صدا');
  }

  /* ---------------- Layout ---------------- */
  function resize() {
    W = canvas.clientWidth || window.innerWidth;
    H = canvas.clientHeight || window.innerHeight;
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

    S = Math.max(0.62, Math.min(1.5, Math.min(W, H) / 640));
    plane.r = 26 * S;

    bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, '#4aa8ea');
    bgGrad.addColorStop(0.45, '#8ed2f7');
    bgGrad.addColorStop(1, '#d6f0ff');

    if (state === 'start') {
      plane.x = W * 0.5;
      plane.y = H * 0.62;
    }
    plane.x = clamp(plane.x || W * 0.28, plane.r, W - plane.r);
    plane.y = clamp(plane.y || H * 0.5, plane.r + 60, H - plane.r - 10);
    buildClouds();
  }

  function buildClouds() {
    clouds = [];
    var count = 7;
    for (var i = 0; i < count; i++) {
      clouds.push({
        x: Math.random() * W,
        y: H * (0.1 + Math.random() * 0.75),
        s: (0.5 + Math.random() * 0.9) * S,
        depth: 0.15 + Math.random() * 0.45,
        alpha: 0.25 + Math.random() * 0.4
      });
    }
  }

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  /* ---------------- Game flow ---------------- */
  function showScreen(name) {
    ['start', 'pause', 'over'].forEach(function (k) {
      screens[k].classList.toggle('hidden', k !== name);
    });
  }

  function loadBest() {
    try { best = parseInt(localStorage.getItem(STORE_BEST) || '0', 10) || 0; }
    catch (e) { best = 0; }
    startBestEl.textContent = fa(best);
  }

  function saveBest() {
    if (score > best) {
      best = score;
      try { localStorage.setItem(STORE_BEST, String(best)); } catch (e) {}
    }
  }

  function updateHud() {
    scoreEl.textContent = fa(score);
    var s = '';
    for (var i = 0; i < maxHearts; i++) s += i < hearts ? '❤️' : '🤍';
    heartsEl.textContent = s;
  }

  function resetGame() {
    score = 0;
    hearts = maxHearts;
    entities = [];
    particles = [];
    spawnTimer = 0.9;
    shake = 0;
    plane.x = W * 0.26;
    plane.y = H * 0.5;
    plane.vx = 0;
    plane.vy = 0;
    plane.prevY = plane.y;
    plane.invuln = 0;
    pointer.active = false;
    updateHud();
  }

  function startGame() {
    resetGame();
    state = 'playing';
    showScreen(null);
    sfx.start();
  }

  function pauseGame() {
    if (state !== 'playing') return;
    state = 'paused';
    pointer.active = false;
    showScreen('pause');
  }

  function resumeGame() {
    if (state !== 'paused') return;
    state = 'playing';
    showScreen(null);
  }

  function endGame() {
    state = 'over';
    saveBest();
    finalScoreEl.textContent = fa(score);
    finalBestEl.textContent = fa(best);
    startBestEl.textContent = fa(best);
    showScreen('over');
    sfx.over();
  }

  function goMenu() {
    state = 'start';
    plane.x = W * 0.5;
    plane.y = H * 0.62;
    plane.vx = 0;
    plane.vy = 0;
    showScreen('start');
  }

  /* ---------------- Spawning ---------------- */
  function spawn() {
    var r = Math.random();
    var type;
    if (hearts < maxHearts && r > 0.88) type = 'heart';
    else if (r > 0.66) type = 'bird';
    else if (r > 0.56) type = 'balloon';
    else type = 'star';

    var y = H * (0.16 + Math.random() * 0.7);
    var size = type === 'bird' ? 17 : (type === 'heart' ? 15 : 15);

    entities.push({
      type: type,
      x: W + 60,
      y: y,
      r: size * S,
      phase: Math.random() * Math.PI * 2,
      baseY: y,
      taken: false
    });
  }

  function spawnParticles(x, y, color, count) {
    for (var i = 0; i < count; i++) {
      var a = Math.random() * Math.PI * 2;
      var sp = (40 + Math.random() * 130) * S;
      particles.push({
        x: x, y: y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 0.5 + Math.random() * 0.4,
        age: 0,
        color: color,
        size: (2 + Math.random() * 3) * S
      });
    }
  }

  /* ---------------- Update ---------------- */
  function speedNow() {
    return (0.20 + Math.min(score, 260) * 0.00085) * W;
  }

  function update(dt) {
    time += dt;
    var spd = speedNow();

    // background clouds
    for (var c = 0; c < clouds.length; c++) {
      var cl = clouds[c];
      cl.x -= spd * cl.depth * dt;
      if (cl.x < -140 * S) {
        cl.x = W + 120 * S;
        cl.y = H * (0.08 + Math.random() * 0.8);
      }
    }

    if (state === 'playing' || state === 'start') {
      updatePlane(dt, spd);
    }

    if (state !== 'playing') {
      updateParticles(dt);
      if (state === 'start') {
        // gentle idle drift for the menu plane
        plane.tilt = Math.sin(time * 1.4) * 0.08;
        plane.y = H * 0.62 + Math.sin(time * 1.4) * 10 * S;
      }
      return;
    }

    // spawn
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawn();
      var gap = Math.max(0.42, 0.95 - score * 0.0018);
      spawnTimer = gap * (0.75 + Math.random() * 0.6);
    }

    // entities
    for (var i = entities.length - 1; i >= 0; i--) {
      var e = entities[i];
      var v = spd * (e.type === 'bird' ? 1.25 : 1);
      e.x -= v * dt;
      if (e.type === 'bird') {
        e.y = e.baseY + Math.sin(time * 4 + e.phase) * 26 * S;
      } else if (e.type === 'balloon') {
        e.y = e.baseY + Math.sin(time * 2 + e.phase) * 12 * S;
      }

      if (!e.taken && plane.invuln <= 0 && hits(plane, e)) {
        e.taken = true;
        if (e.type === 'star') {
          score += 1;
          spawnParticles(e.x, e.y, '#ffd23f', 10);
          sfx.star();
        } else if (e.type === 'balloon') {
          score += 3;
          spawnParticles(e.x, e.y, '#ff6b9d', 12);
          sfx.star();
        } else if (e.type === 'heart') {
          if (hearts < maxHearts) hearts += 1; else score += 2;
          spawnParticles(e.x, e.y, '#ff5a6e', 12);
          sfx.heart();
        } else {
          hearts -= 1;
          plane.invuln = 1.6;
          shake = 14 * S;
          spawnParticles(e.x, e.y, '#8a5a3b', 14);
          sfx.hit();
          if (navigator.vibrate) { try { navigator.vibrate(60); } catch (err) {} }
          if (hearts <= 0) { hearts = 0; updateHud(); endGame(); }
        }
        updateHud();
      }

      if (e.x < -80 * S || e.taken) {
        if (e.taken) entities.splice(i, 1);
        else if (e.x < -80 * S) entities.splice(i, 1);
      }
    }

    if (plane.invuln > 0) plane.invuln -= dt;
    if (shake > 0) shake = Math.max(0, shake - dt * 40 * S);

    updateParticles(dt);
  }

  function hits(a, e) {
    var dx = a.x - e.x;
    var dy = a.y - e.y;
    var rr = a.r * 0.78 + e.r * 0.85;
    return dx * dx + dy * dy < rr * rr;
  }

  function updatePlane(dt, spd) {
    plane.prevY = plane.y;
    var kx = 0, ky = 0;

    if (pointer.active) {
      kx = pointer.x;
      ky = pointer.y;
      var f = Math.min(1, dt * 10);
      plane.x += (kx - plane.x) * f;
      plane.y += (ky - plane.y) * f;
      plane.vx = (kx - plane.x) * 6;
      plane.vy = (ky - plane.y) * 6;
    } else {
      var ax = 0, ay = 0;
      if (keys.left) ax -= 1;
      if (keys.right) ax += 1;
      if (keys.up) ay -= 1;
      if (keys.down) ay += 1;
      var targetVx = ax * W * 0.6;
      var targetVy = ay * W * 0.6;
      var fk = Math.min(1, dt * 9);
      plane.vx += (targetVx - plane.vx) * fk;
      plane.vy += (targetVy - plane.vy) * fk;
      plane.x += plane.vx * dt;
      plane.y += plane.vy * dt;
      if (Math.abs(plane.vx) < 2) plane.vx = 0;
      if (Math.abs(plane.vy) < 2) plane.vy = 0;
    }

    plane.x = clamp(plane.x, plane.r, W - plane.r);
    plane.y = clamp(plane.y, plane.r + 58, H - plane.r - 6);

    var dy = plane.y - plane.prevY;
    var target = clamp(dy / Math.max(dt, 0.001) * 0.0016, -0.42, 0.42);
    plane.tilt += (target - plane.tilt) * Math.min(1, dt * 12);
  }

  function updateParticles(dt) {
    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i];
      p.age += dt;
      if (p.age >= p.life) { particles.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 180 * S * dt;
      p.vx *= Math.pow(0.2, dt);
    }
  }

  /* ---------------- Draw ---------------- */
  function drawBackground() {
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // sun
    var sunX = W * 0.8, sunY = H * 0.13, sunR = Math.min(W, H) * 0.085;
    var glow = ctx.createRadialGradient(sunX, sunY, sunR * 0.3, sunX, sunY, sunR * 3.2);
    glow.addColorStop(0, 'rgba(255,244,180,0.95)');
    glow.addColorStop(0.4, 'rgba(255,236,150,0.35)');
    glow.addColorStop(1, 'rgba(255,236,150,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR * 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff6c4';
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
    ctx.fill();

    // clouds (parallax)
    for (var i = 0; i < clouds.length; i++) {
      var c = clouds[i];
      drawCloud(c.x, c.y, c.s, c.alpha);
    }

    // ground hills
    var base = H * 0.9;
    ctx.fillStyle = 'rgba(120, 200, 150, 0.85)';
    ctx.beginPath();
    ctx.moveTo(0, H);
    var off = (time * 26 * S) % 240;
    for (var x = -240; x < W + 240; x += 12) {
      var y = base + Math.sin((x + off) * 0.011) * 26 * S + Math.sin((x + off) * 0.004) * 16 * S;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(70, 170, 120, 0.9)';
    ctx.beginPath();
    ctx.moveTo(0, H);
    var off2 = (time * 46 * S) % 200;
    for (var x2 = -200; x2 < W + 200; x2 += 12) {
      var y2 = H * 0.955 + Math.sin((x2 + off2) * 0.016) * 18 * S;
      ctx.lineTo(x2, y2);
    }
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();
  }

  function drawCloud(x, y, s, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#ffffff';
    var r = 34 * s;
    ctx.beginPath();
    ctx.arc(x - r * 0.9, y + r * 0.15, r * 0.62, 0, Math.PI * 2);
    ctx.arc(x, y - r * 0.28, r * 0.85, 0, Math.PI * 2);
    ctx.arc(x + r * 1.0, y + r * 0.1, r * 0.66, 0, Math.PI * 2);
    ctx.arc(x + r * 0.1, y + r * 0.42, r * 0.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function starPath(x, y, outer, inner, points, rot) {
    ctx.beginPath();
    for (var i = 0; i < points * 2; i++) {
      var rad = (i % 2 === 0) ? outer : inner;
      var a = (Math.PI / points) * i + (rot || 0);
      var px = x + Math.cos(a) * rad;
      var py = y + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function drawStar(x, y, r, rot, color) {
    ctx.save();
    ctx.shadowColor = 'rgba(255, 205, 40, .75)';
    ctx.shadowBlur = 12 * S;
    ctx.fillStyle = color || '#ffd23f';
    starPath(x, y, r, r * 0.46, 5, rot);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(214, 150, 0, .85)';
    ctx.lineWidth = Math.max(1.4, r * 0.13);
    starPath(x, y, r, r * 0.46, 5, rot);
    ctx.stroke();
  }

  function drawBird(x, y, r, flap, rot) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((rot || 0) * 0.1);
    ctx.fillStyle = '#7a5236';
    // body
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.85, r * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
    // wings
    var w = Math.sin(flap) * r * 0.85;
    ctx.fillStyle = '#8f6343';
    ctx.beginPath();
    ctx.moveTo(-r * 0.15, -r * 0.2);
    ctx.quadraticCurveTo(-r * 0.5, -r * 0.9 - w, r * 0.55, -r * 0.75 - w);
    ctx.quadraticCurveTo(r * 0.1, -r * 0.25, -r * 0.15, -r * 0.2);
    ctx.fill();
    // beak
    ctx.fillStyle = '#ffb703';
    ctx.beginPath();
    ctx.moveTo(r * 0.72, -r * 0.1);
    ctx.lineTo(r * 1.15, r * 0.02);
    ctx.lineTo(r * 0.72, r * 0.16);
    ctx.closePath();
    ctx.fill();
    // eye
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(r * 0.42, -r * 0.2, r * 0.17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1b1b1b';
    ctx.beginPath();
    ctx.arc(r * 0.46, -r * 0.2, r * 0.09, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawHeart(x, y, r, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(r / 16, r / 16);
    ctx.fillStyle = color || '#ff5a6e';
    ctx.beginPath();
    ctx.moveTo(0, 12);
    ctx.bezierCurveTo(-18, -2, -10, -16, 0, -8);
    ctx.bezierCurveTo(10, -16, 18, -2, 0, 12);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(180, 30, 55, .5)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  function drawBalloon(x, y, r) {
    ctx.save();
    ctx.translate(x, y);
    // string
    ctx.strokeStyle = 'rgba(90,90,110,.6)';
    ctx.lineWidth = Math.max(1, r * 0.08);
    ctx.beginPath();
    ctx.moveTo(0, r * 0.9);
    ctx.quadraticCurveTo(r * 0.3, r * 1.4, 0, r * 1.9);
    ctx.stroke();
    // body
    var g = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.2, 0, 0, r * 1.15);
    g.addColorStop(0, '#ffb3d1');
    g.addColorStop(1, '#ff5f9e');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * 1.15, 0, 0, Math.PI * 2);
    ctx.fill();
    // knot
    ctx.fillStyle = '#ff5f9e';
    ctx.beginPath();
    ctx.moveTo(-r * 0.16, r * 1.05);
    ctx.lineTo(r * 0.16, r * 1.05);
    ctx.lineTo(0, r * 1.3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawPlane(x, y, r, tilt, blink) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    ctx.globalAlpha = blink ? 0.45 : 1;

    // shadow
    ctx.save();
    ctx.globalAlpha *= 0.18;
    ctx.fillStyle = '#123c5c';
    ctx.beginPath();
    ctx.ellipse(r * 0.1, r * 1.25, r * 1.15, r * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // tail fin
    ctx.fillStyle = '#e04b4b';
    ctx.beginPath();
    ctx.moveTo(-r * 0.75, -r * 0.1);
    ctx.lineTo(-r * 1.25, -r * 0.95);
    ctx.lineTo(-r * 0.42, -r * 0.35);
    ctx.closePath();
    ctx.fill();

    // lower wing
    ctx.fillStyle = '#d63e3e';
    ctx.beginPath();
    ctx.moveTo(-r * 0.1, r * 0.2);
    ctx.lineTo(-r * 0.62, r * 1.05);
    ctx.lineTo(r * 0.5, r * 0.32);
    ctx.closePath();
    ctx.fill();

    // body
    var bodyGrad = ctx.createLinearGradient(0, -r * 0.7, 0, r * 0.7);
    bodyGrad.addColorStop(0, '#ff8181');
    bodyGrad.addColorStop(1, '#e63f3f');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(-r * 1.05, 0);
    ctx.quadraticCurveTo(-r * 0.4, -r * 0.62, r * 0.85, -r * 0.3);
    ctx.quadraticCurveTo(r * 1.3, -r * 0.12, r * 1.32, 0);
    ctx.quadraticCurveTo(r * 1.3, r * 0.12, r * 0.85, r * 0.3);
    ctx.quadraticCurveTo(-r * 0.4, r * 0.62, -r * 1.05, 0);
    ctx.closePath();
    ctx.fill();

    // stripe
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.15, -r * 0.05, r * 0.55, r * 0.11, 0, 0, Math.PI * 2);
    ctx.fill();

    // cockpit
    ctx.fillStyle = '#bfe9ff';
    ctx.beginPath();
    ctx.ellipse(r * 0.55, -r * 0.12, r * 0.3, r * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(40, 90, 130, .5)';
    ctx.lineWidth = Math.max(1, r * 0.06);
    ctx.stroke();

    // propeller
    var spin = Math.sin(time * 40) * r * 0.5;
    ctx.strokeStyle = 'rgba(60, 60, 70, .55)';
    ctx.lineWidth = Math.max(2, r * 0.12);
    ctx.beginPath();
    ctx.moveTo(r * 1.3, -r * 0.55);
    ctx.lineTo(r * 1.3, r * 0.55);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.35)';
    ctx.lineWidth = Math.max(1, r * 0.06);
    ctx.beginPath();
    ctx.ellipse(r * 1.32, 0, r * 0.2, r * 0.62, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  function drawEntities() {
    for (var i = 0; i < entities.length; i++) {
      var e = entities[i];
      switch (e.type) {
        case 'star':
          drawStar(e.x, e.y, e.r, time * 1.6 + e.phase);
          break;
        case 'bird':
          drawBird(e.x, e.y, e.r, time * 9 + e.phase);
          break;
        case 'heart':
          drawHeart(e.x, e.y, e.r * 1.15);
          break;
        case 'balloon':
          drawBalloon(e.x, e.y, e.r * 0.95);
          break;
      }
    }
  }

  function drawParticles() {
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      var a = 1 - p.age / p.life;
      ctx.globalAlpha = Math.max(0, a);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.5 + a * 0.7), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function render() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    if (shake > 0) {
      ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    }
    drawBackground();
    drawEntities();
    var blink = plane.invuln > 0 && Math.floor(time * 12) % 2 === 0;
    drawPlane(plane.x, plane.y, plane.r, plane.tilt, blink);
    drawParticles();
  }

  /* ---------------- Loop ---------------- */
  var last = 0;
  function frame(ts) {
    if (!last) last = ts;
    var dt = Math.min(0.05, (ts - last) / 1000);
    last = ts;
    update(dt);
    render();
    requestAnimationFrame(frame);
  }

  /* ---------------- Input ---------------- */
  function pointerPos(ev) {
    var rect = canvas.getBoundingClientRect();
    return {
      x: clamp(ev.clientX - rect.left, 0, W),
      y: clamp(ev.clientY - rect.top, 0, H)
    };
  }

  canvas.addEventListener('pointerdown', function (ev) {
    if (state !== 'playing') return;
    var p = pointerPos(ev);
    pointer.active = true;
    pointer.x = p.x;
    pointer.y = p.y;
    if (canvas.setPointerCapture && ev.pointerId !== undefined) {
      try { canvas.setPointerCapture(ev.pointerId); } catch (e) {}
    }
    audioCtx();
    ev.preventDefault();
  }, { passive: false });

  canvas.addEventListener('pointermove', function (ev) {
    if (!pointer.active || state !== 'playing') return;
    var p = pointerPos(ev);
    pointer.x = p.x;
    pointer.y = p.y;
    ev.preventDefault();
  }, { passive: false });

  function endPointer() {
    pointer.active = false;
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('pointerleave', endPointer);

  window.addEventListener('keydown', function (ev) {
    var k = ev.key;
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') { keys.left = true; pointer.active = false; ev.preventDefault(); }
    if (k === 'ArrowRight' || k === 'd' || k === 'D') { keys.right = true; pointer.active = false; ev.preventDefault(); }
    if (k === 'ArrowUp' || k === 'w' || k === 'W') { keys.up = true; pointer.active = false; ev.preventDefault(); }
    if (k === 'ArrowDown' || k === 's' || k === 'S') { keys.down = true; pointer.active = false; ev.preventDefault(); }
    if (k === ' ' || k === 'Enter') {
      if (state === 'start' || state === 'over') startGame();
      else if (state === 'playing') pauseGame();
      else if (state === 'paused') resumeGame();
      ev.preventDefault();
    }
    if (k === 'Escape' || k === 'p' || k === 'P') {
      if (state === 'playing') pauseGame();
      else if (state === 'paused') resumeGame();
    }
  });

  window.addEventListener('keyup', function (ev) {
    var k = ev.key;
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') keys.left = false;
    if (k === 'ArrowRight' || k === 'd' || k === 'D') keys.right = false;
    if (k === 'ArrowUp' || k === 'w' || k === 'W') keys.up = false;
    if (k === 'ArrowDown' || k === 's' || k === 'S') keys.down = false;
  });

  /* ---------------- Buttons ---------------- */
  document.getElementById('btn-play').addEventListener('click', function () { audioCtx(); startGame(); });
  document.getElementById('btn-again').addEventListener('click', function () { startGame(); });
  document.getElementById('btn-home').addEventListener('click', goMenu);
  document.getElementById('btn-resume').addEventListener('click', resumeGame);
  document.getElementById('btn-restart').addEventListener('click', function () { startGame(); });
  document.getElementById('btn-menu').addEventListener('click', goMenu);
  btnPause.addEventListener('click', function () {
    if (state === 'playing') pauseGame();
    else if (state === 'paused') resumeGame();
  });
  btnSound.addEventListener('click', function () {
    muted = !muted;
    try { localStorage.setItem(STORE_MUTE, muted ? '1' : '0'); } catch (e) {}
    updateSoundIcon();
    if (!muted) tone(880, 0, 0.1, 'triangle', 0.14);
  });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) pauseGame();
  });
  window.addEventListener('blur', pauseGame);
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', function () { setTimeout(resize, 120); });

  /* ---------------- Boot ---------------- */
  updateSoundIcon();
  loadBest();
  resize();
  updateHud();
  showScreen('start');
  requestAnimationFrame(frame);
})();
