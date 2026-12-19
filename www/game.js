/* Sky Flight 3D
 * A kid-friendly 3D airplane game for ages 5+.
 * Fly with one finger, shoot with another finger.
 * Fuel is used in the air. Land to refill fuel and repair to 100%.
 * No ads, no in-app purchases, no network.
 *
 * Built on three.js (local file in vendor/). MIT license.
 */
import * as THREE from './vendor/three.module.min.js';

/* ---------------- helpers ---------------- */
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const smooth = (t) => t * t * (3 - 2 * t);

/* ---------------- DOM ---------------- */
const canvas = document.getElementById('game');
const flashEl = document.getElementById('flash');
const scoreEl = document.getElementById('score');
const fuelFill = document.getElementById('fuelFill');
const healthFill = document.getElementById('healthFill');
const toastEl = document.getElementById('toast');
const btnFire = document.getElementById('btn-fire');
const btnLand = document.getElementById('btn-land');
const landIcon = btnLand.querySelector('.land-icon');
const landText = btnLand.querySelector('.land-text');
const altEl = document.getElementById('alt');
const spdEl = document.getElementById('spd');
const targetEl = document.getElementById('targetCount');
const btnSound = document.getElementById('btn-sound');
const btnPause = document.getElementById('btn-pause');
const startBestEl = document.getElementById('startBest');
const finalScoreEl = document.getElementById('finalScore');
const finalBestEl = document.getElementById('finalBest');
const overTitleEl = document.getElementById('overTitle');
const screens = {
  start: document.getElementById('screen-start'),
  pause: document.getElementById('screen-pause'),
  over: document.getElementById('screen-over')
};

const STORE_BEST = 'skyflight.best';
const STORE_MUTE = 'skyflight.mute';
const LAND_Y = 1.66;

/* ---------------- state ---------------- */
const GAME = {
  state: 'start', // start | playing | landing | rollout | landed | takeoff | paused | over
  pausedFrom: null,
  score: 0,
  health: 100,
  fuel: 100,
  best: 0,
  speed: 60,
  shake: 0,
  fireCooldown: 0,
  spawnTimer: 1.2,
  spawnCount: 0,
  giftTimer: 8,
  rapidTimer: 0,
  nextHeliAt: 4,
  ready: false,
  landStartY: 12,
  landStartDist: 270,
  hudTimer: 0,
  lowFuelWarned: false,
  landedT: 0
};

const plane = {
  x: 0, y: 12, z: 0,
  targetX: 0, targetY: 12,
  roll: 0, pitch: 0, yaw: 0
};

let gearT = 0; // 0 = gear up, 1 = gear down

const keys = { left: false, right: false, up: false, down: false, fire: false };

/* ---------------- audio (synthesized) ---------------- */
let audio = null;
let muted = false;
try { muted = localStorage.getItem(STORE_MUTE) === '1'; } catch (e) { muted = false; }

function audioCtx() {
  if (muted) return null;
  if (!audio) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    audio = new AC();
  }
  if (audio.state === 'suspended') audio.resume();
  return audio;
}

function tone(freq, start, dur, type, vol, endFreq) {
  const a = audioCtx();
  if (!a) return;
  const t0 = a.currentTime + (start || 0);
  const osc = a.createOscillator();
  const gain = a.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), t0 + dur);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(vol || 0.16, t0 + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(a.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.03);
}

const sfx = {
  shoot: () => { tone(1050, 0, 0.07, 'square', 0.05, 620); },
  boom: () => { tone(170, 0, 0.3, 'sawtooth', 0.18, 45); tone(90, 0.02, 0.24, 'triangle', 0.12, 35); },
  hit: () => { tone(240, 0, 0.18, 'sawtooth', 0.16, 90); tone(120, 0.06, 0.22, 'square', 0.1, 60); },
  touchdown: () => { tone(320, 0, 0.08, 'square', 0.1, 180); },
  land: () => { tone(523, 0, 0.12, 'triangle', 0.13); tone(659, 0.12, 0.12, 'triangle', 0.13); tone(784, 0.24, 0.16, 'triangle', 0.13); },
  ready: () => { tone(784, 0, 0.1, 'triangle', 0.14); tone(1046, 0.1, 0.18, 'triangle', 0.14); },
  takeoff: () => { tone(320, 0, 0.3, 'sawtooth', 0.1, 760); },
  crash: () => { tone(200, 0, 0.4, 'sawtooth', 0.2, 40); tone(100, 0.15, 0.5, 'square', 0.14, 30); },
  start: () => { tone(523, 0, 0.1, 'triangle', 0.13); tone(659, 0.1, 0.1, 'triangle', 0.13); tone(784, 0.2, 0.16, 'triangle', 0.13); }
};

function updateSoundIcon() {
  btnSound.classList.toggle('muted', muted);
  btnSound.setAttribute('aria-label', muted ? 'Turn sound on' : 'Turn sound off');
}

/* ---------------- renderer / scene ---------------- */
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (err) {
  document.getElementById('screen-start').querySelector('.sub').textContent =
    'This device cannot start 3D. Please use a newer browser.';
  throw err;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.22;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog('#f2b489', 120, 640);

const camera = new THREE.PerspectiveCamera(64, 1, 0.1, 1600);
camera.position.set(0, 16, 14);

/* sky dome with a vertical gradient */
const skyMat = new THREE.ShaderMaterial({
  uniforms: {
    top: { value: new THREE.Color('#2b3f6b') },
    bottom: { value: new THREE.Color('#ff9c4a') }
  },
  vertexShader:
    'varying vec3 vDir; void main(){ vDir = normalize(position); ' +
    'gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader:
    'uniform vec3 top; uniform vec3 bottom; varying vec3 vDir; ' +
    'void main(){ float h = clamp(vDir.y * 1.4 + 0.08, 0.0, 1.0); ' +
    'gl_FragColor = vec4(mix(bottom, top, h), 1.0); }',
  side: THREE.BackSide,
  depthWrite: false,
  fog: false
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 16), skyMat);
scene.add(sky);

/* lights */
const hemi = new THREE.HemisphereLight('#ffd7b0', '#1b6b86', 2.2);
scene.add(hemi);

const sunLight = new THREE.DirectionalLight('#ffd0a0', 2.6);
sunLight.position.set(70, 55, 45);
scene.add(sunLight);
const sunTarget = new THREE.Object3D();
scene.add(sunTarget);
sunLight.target = sunTarget;

/* visible sun disc */
const sunDisc = new THREE.Mesh(
  new THREE.SphereGeometry(62, 18, 14),
  new THREE.MeshBasicMaterial({ color: '#fff0c4', fog: false })
);
scene.add(sunDisc);

/* ---------------- ground ---------------- */
const groundMat = new THREE.MeshStandardMaterial({ color: '#22b6d8', roughness: 0.28, metalness: 0.3 });
const ground = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), groundMat);
ground.rotation.x = -Math.PI / 2;
ground.position.y = 0;
scene.add(ground);

/* ---------------- plane model ---------------- */
function buildPlane() {
  const g = new THREE.Group();
  // A-10 Thunderbolt II colors
  const grey = new THREE.MeshStandardMaterial({ color: '#8d9489', roughness: 0.55, metalness: 0.25 });
  const dark = new THREE.MeshStandardMaterial({ color: '#5c635c', roughness: 0.65, metalness: 0.2 });
  const metal = new THREE.MeshStandardMaterial({ color: '#3a3f41', roughness: 0.5, metalness: 0.5 });
  const glass = new THREE.MeshStandardMaterial({ color: '#35535f', roughness: 0.1, metalness: 0.7, emissive: '#123246', emissiveIntensity: 0.3 });
  const flameOuter = new THREE.MeshBasicMaterial({ color: '#ff9a38', transparent: true, opacity: 0.8 });
  const flameInner = new THREE.MeshBasicMaterial({ color: '#fff0a8' });
  const jets = [];

  // fat fuselage
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.58, 5.2, 16), grey);
  body.rotation.x = Math.PI / 2;
  body.position.z = 0.3;
  g.add(body);

  // blunt round nose
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.56, 16, 12), grey);
  nose.scale.set(1, 0.95, 1.7);
  nose.position.z = -2.75;
  g.add(nose);

  // bubble canopy near the nose
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.5, 14, 10), glass);
  canopy.scale.set(0.85, 0.7, 1.5);
  canopy.position.set(0, 0.4, -1.6);
  g.add(canopy);

  // GAU-8 gun under the nose
  const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.8, 8), metal);
  gun.rotation.x = Math.PI / 2;
  gun.position.set(0, -0.4, -2.95);
  g.add(gun);
  const gunHousing = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.42, 1.0), dark);
  gunHousing.position.set(0, -0.35, -2.2);
  g.add(gunHousing);

  // two big turbofans on the rear fuselage
  for (const side of [-1, 1]) {
    const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.56, 2.8, 14), grey);
    nacelle.rotation.x = Math.PI / 2;
    nacelle.position.set(side * 1.02, 0.72, 1.15);
    g.add(nacelle);

    const intake = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.16, 14), metal);
    intake.rotation.x = Math.PI / 2;
    intake.position.set(side * 1.02, 0.72, -0.28);
    g.add(intake);

    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.44, 0.3, 14), metal);
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(side * 1.02, 0.72, 2.62);
    g.add(exhaust);

    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 1.4), dark);
    pylon.position.set(side * 0.55, 0.55, 1.1);
    g.add(pylon);

    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.1, 8), flameOuter);
    flame.rotation.x = Math.PI / 2;
    flame.position.set(side * 1.02, 0.72, 3.2);
    g.add(flame);
    jets.push(flame);

    const core = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.6, 8), flameInner);
    core.rotation.x = Math.PI / 2;
    core.position.set(side * 1.02, 0.72, 2.95);
    g.add(core);
    jets.push(core);
  }

  // long straight wings, high on the body
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.16, 1.85), grey);
    wing.position.set(side * 2.5, 0.2, 0.2);
    g.add(wing);

    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.0, 8), dark);
    tip.rotation.x = Math.PI / 2;
    tip.position.set(side * 4.55, 0.2, 0.15);
    g.add(tip);

    // pylons with bombs under the wing
    for (const wx of [1.9, 3.1]) {
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.26, 0.5), dark);
      pylon.position.set(side * wx, 0.03, 0.2);
      g.add(pylon);
      const bomb = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.2, 8), metal);
      bomb.rotation.x = Math.PI / 2;
      bomb.position.set(side * wx, -0.16, 0.1);
      g.add(bomb);
    }
  }

  // twin tail fins
  for (const side of [-1, 1]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.6, 0.95), grey);
    fin.position.set(side * 1.25, 1.2, 2.25);
    fin.rotation.z = side * 0.12;
    g.add(fin);
    const finTip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.99), dark);
    finTip.position.set(side * 1.34, 1.95, 2.25);
    g.add(finTip);
  }
  const stab = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.14, 0.95), grey);
  stab.position.set(0, 0.1, 2.2);
  g.add(stab);

  // landing gear (goes up in the air, comes down to land)
  const gear = new THREE.Group();
  const wheelGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.18, 10);
  const wheelPositions = [[-1.45, -1.15, 0.35], [1.45, -1.15, 0.35], [0, -1.15, -1.55]];
  for (let i = 0; i < wheelPositions.length; i++) {
    const w = wheelPositions[i];
    const wheel = new THREE.Mesh(wheelGeo, grey);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(w[0], w[1], w[2]);
    gear.add(wheel);
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.5, 0.12), grey);
    strut.position.set(w[0], w[1] + 0.28, w[2]);
    gear.add(strut);
  }
  g.add(gear);

  g.userData.jets = jets;
  g.userData.gear = gear;
  return g;
}

const planeGroup = buildPlane();
planeGroup.position.set(0, 12, 0);
scene.add(planeGroup);

/* ---------------- enemies ---------------- */
const E_GEO = {
  body: new THREE.CylinderGeometry(0.32, 0.44, 3.4, 10),
  nose: new THREE.ConeGeometry(0.44, 1.3, 10),
  wing: new THREE.BoxGeometry(3.2, 0.12, 1.2),
  fin: new THREE.BoxGeometry(0.1, 0.95, 0.75),
  canopy: new THREE.SphereGeometry(0.34, 8, 8),
  glow: new THREE.SphereGeometry(0.24, 8, 8)
};
const E_MAT = {
  body: new THREE.MeshStandardMaterial({ color: '#38434f', roughness: 0.5, metalness: 0.3 }),
  dark: new THREE.MeshStandardMaterial({ color: '#20282f', roughness: 0.6 }),
  big: new THREE.MeshStandardMaterial({ color: '#6b3fc4', roughness: 0.5 }),
  bigDark: new THREE.MeshStandardMaterial({ color: '#452776', roughness: 0.6 }),
  glass: new THREE.MeshStandardMaterial({ color: '#0d2233', roughness: 0.2, metalness: 0.6 }),
  fire: new THREE.MeshBasicMaterial({ color: '#ff7a2a' })
};

const enemies = [];
const gifts = [];

function buildEnemy(big) {
  const g = new THREE.Group();
  const main = big ? E_MAT.big : E_MAT.body;
  const dark = big ? E_MAT.bigDark : E_MAT.dark;

  const body = new THREE.Mesh(E_GEO.body, main);
  body.rotation.x = Math.PI / 2;
  g.add(body);

  const nose = new THREE.Mesh(E_GEO.nose, main);
  nose.rotation.x = Math.PI / 2;
  nose.position.z = 2.2;
  g.add(nose);

  const canopy = new THREE.Mesh(E_GEO.canopy, E_MAT.glass);
  canopy.scale.set(0.8, 0.6, 1.6);
  canopy.position.set(0, 0.3, 0.45);
  g.add(canopy);

  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(E_GEO.wing, dark);
    wing.position.set(side * 1.4, -0.04, -0.2);
    wing.rotation.y = -side * 0.4;
    g.add(wing);

    const fin = new THREE.Mesh(E_GEO.fin, dark);
    fin.position.set(side * 0.5, 0.5, -1.35);
    fin.rotation.z = side * 0.2;
    g.add(fin);
  }

  const glow = new THREE.Mesh(E_GEO.glow, E_MAT.fire);
  glow.position.set(0, 0, -1.95);
  g.add(glow);

  if (big) g.scale.setScalar(1.45);
  return g;
}

function spawnEnemy() {
  if (enemies.length > 12) return;
  const big = Math.random() < 0.16 && GAME.score > 40;
  const mesh = buildEnemy(big);
  const ex = clamp(plane.x + rand(-18, 18), -26, 26);
  const ey = clamp(plane.y + rand(-8, 8), 3.5, 20);
  mesh.position.set(ex, ey, plane.z - 175);
  scene.add(mesh);
  enemies.push({
    mesh,
    big,
    hp: big ? 2 : 1,
    points: big ? 25 : 10,
    radius: big ? 2.6 : 1.8,
    damage: big ? 34 : 22,
    speed: (big ? 26 : 33) + Math.min(16, GAME.score * 0.03) + rand(0, 5),
    sway: rand(0, Math.PI * 2)
  });
}

/* ---------------- helicopter ---------------- */
const H_GEO = {
  body: new THREE.BoxGeometry(1.1, 0.55, 2.6),
  cockpit: new THREE.SphereGeometry(0.5, 10, 8),
  tail: new THREE.BoxGeometry(0.22, 0.2, 2.4),
  fin: new THREE.BoxGeometry(0.1, 0.7, 0.5),
  skid: new THREE.CylinderGeometry(0.06, 0.06, 2.0, 8),
  rotor: new THREE.BoxGeometry(4.6, 0.05, 0.18),
  tailRotor: new THREE.BoxGeometry(0.05, 0.9, 0.12)
};
const H_MAT = {
  body: new THREE.MeshStandardMaterial({ color: '#3a6b5a', roughness: 0.5, metalness: 0.25 }),
  dark: new THREE.MeshStandardMaterial({ color: '#24453a', roughness: 0.6 }),
  glass: new THREE.MeshStandardMaterial({ color: '#0d2233', roughness: 0.2, metalness: 0.6 }),
  rotor: new THREE.MeshStandardMaterial({ color: '#2a2f33', roughness: 0.4, metalness: 0.6 })
};

function buildHelicopter() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(H_GEO.body, H_MAT.body);
  g.add(body);
  const cockpit = new THREE.Mesh(H_GEO.cockpit, H_MAT.glass);
  cockpit.scale.set(0.9, 0.7, 1.2);
  cockpit.position.set(0, 0.15, 1.0);
  g.add(cockpit);
  const tail = new THREE.Mesh(H_GEO.tail, H_MAT.body);
  tail.position.set(0, 0.1, -2.0);
  g.add(tail);
  const fin = new THREE.Mesh(H_GEO.fin, H_MAT.dark);
  fin.position.set(0, 0.7, -3.0);
  g.add(fin);
  for (const side of [-1, 1]) {
    const skid = new THREE.Mesh(H_GEO.skid, H_MAT.dark);
    skid.rotation.z = Math.PI / 2;
    skid.position.set(side * 0.7, -0.55, 0.1);
    g.add(skid);
  }
  const rotor = new THREE.Mesh(H_GEO.rotor, H_MAT.rotor);
  rotor.position.set(0, 0.45, 0);
  g.add(rotor);
  const tailRotor = new THREE.Mesh(H_GEO.tailRotor, H_MAT.rotor);
  tailRotor.position.set(0.18, 0.25, -3.1);
  g.add(tailRotor);
  g.userData.rotor = rotor;
  g.userData.tailRotor = tailRotor;
  return g;
}

function spawnHelicopter() {
  const mesh = buildHelicopter();
  const ex = clamp(plane.x + rand(-14, 14), -24, 24);
  const ey = clamp(plane.y + rand(-6, 6), 4, 18);
  mesh.position.set(ex, ey, plane.z - 185);
  scene.add(mesh);
  enemies.push({
    mesh,
    heli: true,
    hp: 3,
    points: 15,
    radius: 2.2,
    speed: 18 + Math.min(8, GAME.score * 0.02) + rand(0, 4),
    sway: rand(0, Math.PI * 2),
    damage: 24
  });
}

/* ---------------- gift (rapid fire) ---------------- */
const GIFT_GEO = {
  body: new THREE.BoxGeometry(1.6, 0.4, 0.5),
  barrel: new THREE.CylinderGeometry(0.12, 0.12, 1.6, 8),
  grip: new THREE.BoxGeometry(0.35, 0.7, 0.35),
  glow: new THREE.SphereGeometry(1.1, 10, 8)
};
const GIFT_MAT = {
  metal: new THREE.MeshStandardMaterial({ color: '#f0c040', roughness: 0.35, metalness: 0.7, emissive: '#aa7a10', emissiveIntensity: 0.4 }),
  dark: new THREE.MeshStandardMaterial({ color: '#5a4010', roughness: 0.6 }),
  glow: new THREE.MeshBasicMaterial({ color: '#ffe066', transparent: true, opacity: 0.28 })
};

function buildGift() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(GIFT_GEO.body, GIFT_MAT.metal);
  g.add(body);
  const barrel = new THREE.Mesh(GIFT_GEO.barrel, GIFT_MAT.dark);
  barrel.rotation.z = Math.PI / 2;
  barrel.position.set(0.9, 0.05, 0);
  g.add(barrel);
  const grip = new THREE.Mesh(GIFT_GEO.grip, GIFT_MAT.dark);
  grip.position.set(-0.35, -0.55, 0);
  g.add(grip);
  g.add(new THREE.Mesh(GIFT_GEO.glow, GIFT_MAT.glow));
  return g;
}

function spawnGift() {
  const mesh = buildGift();
  const gx = clamp(plane.x + rand(-16, 16), -24, 24);
  const gy = clamp(plane.y + rand(-6, 8), 5, 19);
  mesh.position.set(gx, gy, plane.z - 210);
  mesh.rotation.y = rand(0, Math.PI * 2);
  scene.add(mesh);
  gifts.push(mesh);
}

function activateRapid() {
  GAME.rapidTimer = 5;
  showToast('Rapid fire! 5 shots for 5s', 1800);
  sfx.ready();
}

function pickupGift(i) {
  const m = gifts[i];
  activateRapid();
  explosion(m.position.x, m.position.y, m.position.z, 0.9);
  scene.remove(m);
  gifts.splice(i, 1);
}

function removeEnemy(i, boom) {
  const e = enemies[i];
  scene.remove(e.mesh);
  enemies.splice(i, 1);
  if (boom) explosion(e.mesh.position.x, e.mesh.position.y, e.mesh.position.z, e.big ? 1.4 : 1);
}

/* ---------------- bullets ---------------- */
const bulletGeo = new THREE.SphereGeometry(0.26, 8, 6);
const bulletMat = new THREE.MeshBasicMaterial({ color: '#fff36b' });
const bullets = [];

function shoot() {
  if (GAME.state !== 'playing' || GAME.fireCooldown > 0) return;
  const rapid = GAME.rapidTimer > 0;
  GAME.fireCooldown = rapid ? 0.09 : 0.13;
  const count = rapid ? 5 : 1;
  for (let i = 0; i < count; i++) {
    const off = (i - (count - 1) / 2) * 1.1;
    const m = new THREE.Mesh(bulletGeo, bulletMat);
    m.position.set(plane.x + off * 0.6, plane.y - 0.02, plane.z - 3.2);
    scene.add(m);
    bullets.push({ mesh: m, vx: off * 16.2 });
  }
  sfx.shoot();
}

/* ---------------- particles ---------------- */
const sparkGeo = new THREE.BoxGeometry(0.36, 0.36, 0.36);
const sparkMats = [
  new THREE.MeshBasicMaterial({ color: '#ffd23f' }),
  new THREE.MeshBasicMaterial({ color: '#ff8a3d' }),
  new THREE.MeshBasicMaterial({ color: '#ff5b3d' }),
  new THREE.MeshBasicMaterial({ color: '#ffffff' })
];
const sparks = [];

function explosion(x, y, z, scale) {
  const count = Math.round(10 * (scale || 1));
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(sparkGeo, sparkMats[i % sparkMats.length]);
    m.position.set(x, y, z);
    const s = rand(0.4, 1.1) * (scale || 1);
    m.scale.setScalar(s);
    scene.add(m);
    sparks.push({
      mesh: m,
      vx: rand(-11, 11) * scale,
      vy: rand(-6, 12) * scale,
      vz: rand(-11, 11) * scale - 3,
      life: rand(0.4, 0.85),
      age: 0
    });
  }
}

/* ---------------- scenery ---------------- */
const clouds = [];
const cloudMat = new THREE.MeshStandardMaterial({ color: '#ffd8c4', roughness: 1, flatShading: true });
const cloudGeo = new THREE.SphereGeometry(1, 7, 6);

function buildCloud() {
  const g = new THREE.Group();
  const n = 4 + Math.floor(Math.random() * 3);
  for (let i = 0; i < n; i++) {
    const p = new THREE.Mesh(cloudGeo, cloudMat);
    const s = rand(6, 13);
    p.scale.set(s, s * 0.72, s);
    p.position.set(rand(-11, 11), rand(-2, 2), rand(-7, 7));
    g.add(p);
  }
  return g;
}

function placeCloud(c) {
  c.position.set(rand(-160, 160), rand(22, 78), plane.z - rand(120, 620));
}

for (let i = 0; i < 22; i++) {
  const c = buildCloud();
  placeCloud(c);
  c.position.z = plane.z + rand(-80, 500) - 120;
  scene.add(c);
  clouds.push(c);
}

const hills = [];
const hillMats = [
  new THREE.MeshStandardMaterial({ color: '#5e7f5c', roughness: 1, flatShading: true }),
  new THREE.MeshStandardMaterial({ color: '#6d6f5e', roughness: 1, flatShading: true }),
  new THREE.MeshStandardMaterial({ color: '#44604f', roughness: 1, flatShading: true })
];
const hillGeo = new THREE.ConeGeometry(1, 1, 7);

function placeHill(h) {
  const s = rand(18, 55);
  // some are low land, some are tall rocks
  const tall = Math.random() < 0.55;
  h.scale.set(s, s * (tall ? rand(0.3, 0.6) : rand(0.06, 0.16)), s);
  h.position.set((Math.random() < 0.5 ? -1 : 1) * rand(80, 430), (h.scale.y) / 2 - 3, plane.z - rand(-160, 720));
}

for (let i = 0; i < 16; i++) {
  const h = new THREE.Mesh(hillGeo, hillMats[i % hillMats.length]);
  placeHill(h);
  h.position.z = plane.z + rand(-150, 600) - 150;
  scene.add(h);
  hills.push(h);
}

/* rocks and green tops on the islands */
const trees = [];
const rockMat = new THREE.MeshStandardMaterial({ color: '#6b6f60', roughness: 1, flatShading: true });
const leafMat = new THREE.MeshStandardMaterial({ color: '#3f7a4a', roughness: 1, flatShading: true });
const rockGeo = new THREE.ConeGeometry(1, 1, 6);
const leafGeo = new THREE.ConeGeometry(1.5, 1.3, 6);

function buildTree() {
  const g = new THREE.Group();
  const height = rand(5, 16);
  const r = new THREE.Mesh(rockGeo, rockMat);
  r.scale.set(rand(3, 6), height, rand(3, 6));
  r.position.y = height / 2;
  const l = new THREE.Mesh(leafGeo, leafMat);
  l.position.y = height * 0.92;
  g.add(r, l);
  return g;
}

function placeTree(t) {
  t.scale.setScalar(rand(0.7, 1.5));
  t.position.set((Math.random() < 0.5 ? -1 : 1) * rand(34, 300), 0, plane.z - rand(-120, 560));
}

for (let i = 0; i < 40; i++) {
  const t = buildTree();
  placeTree(t);
  scene.add(t);
  trees.push(t);
}

/* ---------------- aircraft carrier ---------------- */
const runway = new THREE.Group();
{
  const hullMat = new THREE.MeshStandardMaterial({ color: '#5d6670', roughness: 0.7, metalness: 0.3 });
  const deckMat = new THREE.MeshStandardMaterial({ color: '#2e343c', roughness: 0.95 });
  const towerMat = new THREE.MeshStandardMaterial({ color: '#6b747d', roughness: 0.7, metalness: 0.2 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#1b2229', roughness: 0.4, metalness: 0.4 });
  const lineMat = new THREE.MeshStandardMaterial({ color: '#f5f7fa', roughness: 0.8 });
  const yellowMat = new THREE.MeshStandardMaterial({ color: '#f2c94c', roughness: 0.8 });

  // hull and pointed bow
  const hull = new THREE.Mesh(new THREE.BoxGeometry(50, 8, 220), hullMat);
  hull.position.y = -4;
  runway.add(hull);
  const bow = new THREE.Mesh(new THREE.BoxGeometry(35.4, 8, 35.4), hullMat);
  bow.rotation.y = Math.PI / 4;
  bow.position.set(0, -4, -110);
  runway.add(bow);
  const keel = new THREE.Mesh(new THREE.BoxGeometry(50.4, 1.6, 220.4), darkMat);
  keel.position.y = -7.2;
  runway.add(keel);
  for (const sx of [-26.2, 26.2]) {
    const walk = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.5, 180), towerMat);
    walk.position.set(sx, -0.4, 0);
    runway.add(walk);
  }

  // flight deck, top surface at y = 0.2
  const deck = new THREE.Mesh(new THREE.BoxGeometry(54, 0.5, 232), deckMat);
  deck.position.y = -0.05;
  runway.add(deck);

  // landing centerline dashes
  for (let z = -100; z <= 100; z += 13) {
    const d = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 6.5), lineMat);
    d.position.set(0, 0.22, z);
    runway.add(d);
  }

  // landing area side lines and outer deck edges
  for (const sx of [-6, 6]) {
    const e = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.06, 206), lineMat);
    e.position.set(sx, 0.22, 0);
    runway.add(e);
  }
  for (const sx of [-26.2, 26.2]) {
    const e = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.06, 230), yellowMat);
    e.position.set(sx, 0.22, 0);
    runway.add(e);
  }

  // angled deck line on the left
  const angled = new THREE.Group();
  angled.position.set(-15, 0.22, 0);
  angled.rotation.y = 0.085;
  for (let z = -96; z <= 96; z += 13) {
    const d = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.06, 6.5), yellowMat);
    d.position.set(0, 0, z);
    angled.add(d);
  }
  runway.add(angled);

  // deck edge lights
  const lightMat = new THREE.MeshBasicMaterial({ color: '#8bff9a' });
  for (let z = -100; z <= 100; z += 20) {
    for (const sx of [-26.8, 26.8]) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.4, 0.8), lightMat);
      l.position.set(sx, 0.25, z);
      runway.add(l);
    }
  }

  // island superstructure on the right side
  const island = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(9, 6, 38), towerMat);
  base.position.set(0, 3.2, 0);
  island.add(base);
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(7, 3.5, 22), towerMat);
  bridge.position.set(-0.4, 7.95, 2);
  island.add(bridge);
  const windows = new THREE.Mesh(new THREE.BoxGeometry(7.1, 1, 20), darkMat);
  windows.position.set(-0.4, 8.7, 2);
  island.add(windows);
  const funnel = new THREE.Mesh(new THREE.BoxGeometry(2.4, 3.2, 5), darkMat);
  funnel.position.set(0, 11, -10);
  island.add(funnel);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 8, 6), darkMat);
  mast.position.set(0, 13.5, 2);
  island.add(mast);
  const radar = new THREE.Mesh(new THREE.BoxGeometry(5, 0.3, 1.2), darkMat);
  radar.position.set(0, 16, 2);
  island.add(radar);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.1, 12, 10), darkMat);
  dome.position.set(-0.4, 10.5, 6);
  island.add(dome);
  island.position.set(21, 0.2, -6);
  runway.add(island);
}
runway.position.set(0, 0, -420);
scene.add(runway);

/* ---------------- parked aircraft on the carrier ---------------- */
const parked = [];
const PARK_SPOTS = [
  [12, -96], [12, -74], [12, -52], [12, 32], [12, 54], [12, 76], [12, 96],
  [-13, -94], [-14, -70], [-15, -42], [-14, 30], [-15, 55], [-13, 82]
];
const parkedPlaneModel = buildPlane();
parkedPlaneModel.userData.jets.forEach((f) => { f.visible = false; });
parkedPlaneModel.userData.gear.visible = true;
parkedPlaneModel.userData = {};
const parkedHeliModel = buildHelicopter();

function parkAircraft() {
  while (parked.length) runway.remove(parked.pop());
  const spots = PARK_SPOTS.slice();
  for (let i = spots.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [spots[i], spots[j]] = [spots[j], spots[i]];
  }
  const count = 3 + Math.floor(Math.random() * 3); // 3 to 5
  for (let i = 0; i < count; i++) {
    const [x, z] = spots[i];
    let mesh;
    if (Math.random() < 0.6) {
      mesh = parkedPlaneModel.clone();
      const s = rand(0.72, 0.85);
      mesh.scale.setScalar(s);
      mesh.position.set(x, 0.2 + 1.45 * s, z);
      mesh.rotation.y = rand(-0.25, 0.25) + (Math.random() < 0.3 ? Math.PI : 0);
    } else {
      mesh = parkedHeliModel.clone();
      const s = rand(0.85, 1.0);
      mesh.scale.setScalar(s);
      mesh.position.set(x, 0.2 + 0.61 * s, z);
      mesh.rotation.y = rand(0, Math.PI * 2);
    }
    runway.add(mesh);
    parked.push(mesh);
  }
}
parkAircraft();

/* ---------------- UI state ---------------- */
function setState(s) {
  GAME.state = s;
  document.body.dataset.state = s;
  if (s !== 'playing') firePointers.clear();
  updateButtons();
}

function updateButtons() {
  const s = GAME.state;
  const ready = GAME.fuel >= 99.4 && GAME.health >= 99.4;
  if (s === 'playing') {
    btnLand.disabled = false;
    btnLand.classList.remove('ready');
    landText.textContent = 'LAND';
    landIcon.textContent = '🛬';
  } else if (s === 'landing' || s === 'rollout') {
    btnLand.disabled = true;
    btnLand.classList.remove('ready');
    landText.textContent = 'LANDING';
    landIcon.textContent = '🛬';
  } else if (s === 'landed') {
    btnLand.disabled = !ready;
    btnLand.classList.toggle('ready', ready);
    landText.textContent = ready ? 'TAKE OFF' : 'REFUEL';
    landIcon.textContent = ready ? '🛫' : '⛽';
  } else if (s === 'takeoff') {
    btnLand.disabled = true;
    btnLand.classList.remove('ready');
    landText.textContent = 'TAKEOFF';
    landIcon.textContent = '🛫';
  } else {
    btnLand.disabled = true;
    btnLand.classList.remove('ready');
    landText.textContent = 'LAND';
    landIcon.textContent = '🛬';
  }
  btnFire.disabled = s !== 'playing';
}

function showScreen(name) {
  ['start', 'pause', 'over'].forEach((k) => screens[k].classList.toggle('hidden', k !== name));
}

let toastTimer = 0;
function showToast(text, ms) {
  toastEl.textContent = text;
  toastEl.classList.add('show');
  toastTimer = (ms || 1700) / 1000;
}

function updateHud() {
  scoreEl.textContent = String(GAME.score);
  fuelFill.style.width = clamp(GAME.fuel, 0, 100).toFixed(1) + '%';
  healthFill.style.width = clamp(GAME.health, 0, 100).toFixed(1) + '%';
  fuelFill.classList.toggle('low', GAME.fuel < 25);
  healthFill.classList.toggle('low', GAME.health < 30);
  altEl.textContent = String(Math.round(plane.y * 35 + 120));
  spdEl.textContent = String(Math.round(GAME.speed * 11));
  targetEl.textContent = String(enemies.length);
}

/* ---------------- game flow ---------------- */
function loadBest() {
  try { GAME.best = parseInt(localStorage.getItem(STORE_BEST) || '0', 10) || 0; }
  catch (e) { GAME.best = 0; }
  startBestEl.textContent = String(GAME.best);
}

function saveBest() {
  if (GAME.score > GAME.best) {
    GAME.best = GAME.score;
    try { localStorage.setItem(STORE_BEST, String(GAME.best)); } catch (e) {}
  }
}

function clearWorld() {
  while (enemies.length) scene.remove(enemies.pop().mesh);
  while (bullets.length) scene.remove(bullets.pop().mesh);
  while (sparks.length) scene.remove(sparks.pop().mesh);
  while (gifts.length) scene.remove(gifts.pop());
}

function resetGame() {
  clearWorld();
  GAME.score = 0;
  GAME.health = 100;
  GAME.fuel = 100;
  GAME.speed = 60;
  GAME.shake = 0;
  GAME.fireCooldown = 0;
  GAME.spawnTimer = 1.0;
  GAME.spawnCount = 0;
  GAME.nextHeliAt = 3 + Math.floor(rand(0, 4));
  GAME.giftTimer = rand(6, 12);
  GAME.rapidTimer = 0;
  GAME.ready = false;
  GAME.lowFuelWarned = false;
  GAME.landedT = 0;
  plane.x = 0; plane.y = 12; plane.z = 0;
  plane.targetX = 0; plane.targetY = 12;
  plane.roll = 0; plane.pitch = 0; plane.yaw = 0;
  gearT = 0;
  runway.position.z = plane.z - 460;
  parkAircraft();
  updateHud();
}

function startGame() {
  resetGame();
  showScreen(null);
  setState('playing');
  updateHud();
  sfx.start();
  showToast('Drag to fly. Hold FIRE to shoot.', 2200);
}

function pauseGame() {
  if (GAME.state !== 'playing') return;
  GAME.pausedFrom = GAME.state;
  setState('paused');
  fireHeldState();
  showScreen('pause');
}

function resumeGame() {
  if (GAME.state !== 'paused') return;
  setState(GAME.pausedFrom || 'playing');
  showScreen(null);
}

function goMenu() {
  clearWorld();
  showScreen('start');
  setState('start');
  plane.x = 0; plane.y = 12; plane.z = 0;
  plane.targetX = 0; plane.targetY = 12;
  plane.yaw = 0;
  gearT = 0;
  GAME.fuel = 100; GAME.health = 100; GAME.score = 0;
  runway.position.z = plane.z - 460;
  updateHud();
}

function endGame(crashed) {
  saveBest();
  setState('over');
  finalScoreEl.textContent = String(GAME.score);
  finalBestEl.textContent = String(GAME.best);
  startBestEl.textContent = String(GAME.best);
  overTitleEl.textContent = crashed ? 'Crashed!' : 'Flight Over';
  showScreen('over');
  if (crashed) sfx.crash(); else sfx.land();
  fireHeldState();
}

function startLanding(auto) {
  if (GAME.state !== 'playing') return;
  runway.position.z = plane.z - 330;
  GAME.speed = Math.max(GAME.speed, 64);
  GAME.landStartY = plane.y;
  GAME.landStartDist = Math.max(80, plane.z - (runway.position.z + 60));
  while (enemies.length) {
    const e = enemies[enemies.length - 1];
    explosion(e.mesh.position.x, e.mesh.position.y, e.mesh.position.z, 0.6);
    scene.remove(enemies.pop().mesh);
  }
  while (gifts.length) scene.remove(gifts.pop());
  GAME.rapidTimer = 0;
  setState('landing');
  showToast(auto ? 'Out of fuel! Landing now…' : 'Landing…', 2000);
  sfx.touchdown();
}

function takeOff() {
  if (GAME.state !== 'landed' || !(GAME.fuel >= 99.4 && GAME.health >= 99.4)) return;
  GAME.speed = 0;
  setState('takeoff');
  showToast('Taking off!', 1600);
  sfx.takeoff();
}

function damage(amount) {
  GAME.health = Math.max(0, GAME.health - amount);
  GAME.shake = 0.55;
  flashEl.classList.add('on');
  setTimeout(() => flashEl.classList.remove('on'), 90);
  updateHud();
  if (navigator.vibrate) { try { navigator.vibrate(70); } catch (e) {} }
  if (GAME.health <= 0) {
    explosion(plane.x, plane.y, plane.z, 1.8);
    endGame(true);
  }
}

/* ---------------- update ---------------- */
function updatePlaneVisual(dt) {
  planeGroup.position.set(plane.x, plane.y, plane.z);
  planeGroup.rotation.y = lerp(planeGroup.rotation.y, plane.yaw, Math.min(1, dt * 6));
  planeGroup.rotation.z = lerp(planeGroup.rotation.z, plane.roll, Math.min(1, dt * 8));
  planeGroup.rotation.x = lerp(planeGroup.rotation.x, plane.pitch, Math.min(1, dt * 8));

  // landing gear: down on the ground, up in the air
  const gear = planeGroup.userData.gear;
  if (gear) {
    const s = GAME.state;
    const wantDown = s === 'landed' || s === 'rollout' || s === 'landing' || (s === 'takeoff' && plane.y < 6.5);
    gearT += ((wantDown ? 1 : 0) - gearT) * Math.min(1, dt * 3.5);
    gear.visible = gearT > 0.03;
    gear.position.y = (1 - gearT) * 1.9;
    gear.scale.setScalar(0.8 + gearT * 0.2);
  }
  const jets = planeGroup.userData.jets || [];
  for (let i = 0; i < jets.length; i++) {
    const f = jets[i];
    f.scale.z = 0.7 + Math.random() * 0.7;
    f.scale.x = f.scale.y = 0.85 + Math.random() * 0.3;
  }
}

function updateScenery(dt) {
  for (const c of clouds) {
    if (c.position.z > plane.z + 160) placeCloud(c);
  }
  for (const h of hills) {
    if (h.position.z > plane.z + 260) placeHill(h);
  }
  for (const t of trees) {
    if (t.position.z > plane.z + 160) placeTree(t);
  }
  ground.position.set(plane.x * 0.2, 0, plane.z);
  sky.position.copy(camera.position);
  sunDisc.position.set(camera.position.x + 150, 92, camera.position.z - 720);
  sunLight.position.set(plane.x + 70, plane.y + 55, plane.z + 45);
  sunTarget.position.set(plane.x, plane.y, plane.z);
}

function updateFlying(dt) {
  GAME.speed = 58 + Math.min(22, GAME.score * 0.03);
  plane.z -= GAME.speed * dt;

  let kx = 0, ky = 0;
  if (keys.left) kx -= 1;
  if (keys.right) kx += 1;
  if (keys.up) ky += 1;
  if (keys.down) ky -= 1;
  if (kx) plane.targetX += kx * 34 * dt;
  if (ky) plane.targetY += ky * 22 * dt;

  plane.targetX = clamp(plane.targetX, -22, 22);
  plane.targetY = clamp(plane.targetY, 4.5, 20);

  const px = plane.x;
  const py = plane.y;
  plane.x += (plane.targetX - plane.x) * Math.min(1, dt * 4.5);
  plane.y += (plane.targetY - plane.y) * Math.min(1, dt * 4.0);

  const vx = (plane.x - px) / Math.max(dt, 0.001);
  const vy = (plane.y - py) / Math.max(dt, 0.001);
  plane.roll = clamp(-vx * 0.05, -0.75, 0.75);
  plane.pitch = clamp(vy * 0.035, -0.4, 0.4);
  plane.yaw = clamp(-vx * 0.028, -0.55, 0.55);

  // fuel
  if (GAME.fuel > 0) {
    GAME.fuel = Math.max(0, GAME.fuel - dt * 1.05);
    if (GAME.fuel < 25 && !GAME.lowFuelWarned) {
      GAME.lowFuelWarned = true;
      showToast('Low fuel! Press LAND to refuel.', 2200);
    }
    if (GAME.fuel <= 0) {
      startLanding(true);
      return;
    }
  }

  // shooting
  GAME.fireCooldown = Math.max(0, GAME.fireCooldown - dt);
  if (isFiring()) shoot();

  // enemies
  GAME.spawnTimer -= dt;
  if (GAME.spawnTimer <= 0) {
    spawnEnemy();
    GAME.spawnCount += 1;
    if (GAME.spawnCount >= GAME.nextHeliAt) {
      if (Math.random() < 0.75) spawnHelicopter();
      GAME.spawnCount = 0;
      GAME.nextHeliAt = 3 + Math.floor(rand(0, 4));
    }
    GAME.spawnTimer = Math.max(0.55, 1.35 - GAME.score * 0.004) * rand(0.85, 1.25);
  }

  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    const p = e.mesh.position;
    p.z += e.speed * dt;
    p.x += (plane.x - p.x) * Math.min(1, dt * 0.55);
    p.y += (plane.y - p.y) * Math.min(1, dt * 0.55);
    p.y += Math.sin(performance.now() * 0.0016 + e.sway) * dt * 1.4;
    if (e.heli) {
      e.mesh.rotation.y += dt * 0.6;
      e.mesh.userData.rotor.rotation.y += dt * 18;
      e.mesh.userData.tailRotor.rotation.z += dt * 26;
    } else {
      e.mesh.rotation.z = Math.sin(performance.now() * 0.002 + e.sway) * 0.25;
    }

    const dx = p.x - plane.x, dy = p.y - plane.y, dz = p.z - plane.z;
    if (dx * dx + dy * dy + dz * dz < 10) {
      removeEnemy(i, true);
      damage(e.damage);
      if (GAME.state !== 'playing') return;
      sfx.hit();
      continue;
    }
    if (p.z > plane.z + 14) removeEnemy(i, false);
  }

  // gifts: spawn timer
  GAME.giftTimer -= dt;
  if (GAME.giftTimer <= 0) {
    spawnGift();
    GAME.giftTimer = rand(14, 26);
  }
  if (GAME.rapidTimer > 0) GAME.rapidTimer = Math.max(0, GAME.rapidTimer - dt);

  // gifts update
  for (let i = gifts.length - 1; i >= 0; i--) {
    const m = gifts[i];
    m.rotation.y += dt * 1.6;
    if (m.position.z > plane.z + 40) {
      scene.remove(m);
      gifts.splice(i, 1);
      continue;
    }
    const dx = m.position.x - plane.x;
    const dy = m.position.y - plane.y;
    const dz = m.position.z - plane.z;
    if (dx * dx + dy * dy + dz * dz < 12) pickupGift(i);
  }

  // bullets
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    const p = b.mesh.position;
    p.z -= 250 * dt;
    p.x += b.vx * dt;
    let dead = p.z < plane.z - 420;

    if (!dead) {
      // gift pickup by bullet
      for (let g = gifts.length - 1; g >= 0; g--) {
        const q = gifts[g].position;
        if (Math.abs(p.x - q.x) < 1.6 && Math.abs(p.y - q.y) < 1.6 && Math.abs(p.z - q.z) < 3) {
          pickupGift(g);
          sfx.boom();
          dead = true;
          break;
        }
      }
    }
    if (!dead) {
      for (let j = enemies.length - 1; j >= 0; j--) {
        const e = enemies[j];
        const q = e.mesh.position;
        if (
          Math.abs(p.x - q.x) < e.radius &&
          Math.abs(p.y - q.y) < e.radius &&
          Math.abs(p.z - q.z) < 3
        ) {
          e.hp -= 1;
          GAME.score += 1; // one point for every hit
          updateHud();
          if (e.hp <= 0) {
            GAME.score += e.points;
            explosion(q.x, q.y, q.z, e.big ? 1.4 : 1);
            sfx.boom();
            removeEnemy(j, false);
            updateHud();
          } else {
            explosion(q.x, q.y, q.z, 0.45);
          }
          dead = true;
          break;
        }
      }
    }
    if (dead) {
      scene.remove(b.mesh);
      bullets.splice(i, 1);
    }
  }

  // runway recycle (always ahead)
  if (plane.z < runway.position.z - 210) runway.position.z -= 640;
}

function updateLanding(dt) {
  const touchZ = runway.position.z + 60;

  plane.z -= GAME.speed * dt;
  plane.x += (0 - plane.x) * Math.min(1, dt * 2.6);
  plane.targetX = 0;
  plane.roll = clamp((0 - plane.x) * 0.03, -0.3, 0.3);
  plane.yaw += (0 - plane.yaw) * Math.min(1, dt * 2);

  const distZ = plane.z - touchZ;
  const slope = clamp(distZ / GAME.landStartDist, 0, 1);
  const glideY = 2.0 + Math.max(0, GAME.landStartY - 2.0) * slope;
  plane.y += (glideY - plane.y) * Math.min(1, dt * 3.0);
  plane.pitch = clamp((glideY - plane.y) * 0.06 - 0.04, -0.3, 0.2);

  if (distZ <= 0.4) {
    plane.z = touchZ;
    plane.x = clamp(plane.x, -5, 5);
    plane.y = LAND_Y;
    plane.pitch = 0.12;
    GAME.speed = 62;
    GAME.shake = 0.3;
    setState('rollout');
    sfx.touchdown();
    showToast('Touchdown!', 1400);
    if (navigator.vibrate) { try { navigator.vibrate(40); } catch (e) {} }
  }
}

function updateRollout(dt) {
  GAME.speed = Math.max(0, GAME.speed - 26 * dt);
  plane.z -= GAME.speed * dt;
  plane.y = LAND_Y;
  plane.roll = 0;
  plane.yaw = 0;
  plane.pitch = lerp(plane.pitch, 0, Math.min(1, dt * 5));
  if (GAME.speed <= 0.2) {
    GAME.speed = 0;
    GAME.landedT = 0;
    setState('landed');
    showToast('Refueling and repairing…', 1800);
    sfx.land();
  }
}

function updateLanded(dt) {
  plane.y = LAND_Y;
  GAME.landedT += dt;
  GAME.fuel = Math.min(100, GAME.fuel + 45 * dt);
  GAME.health = Math.min(100, GAME.health + 45 * dt);
  const readyNow = GAME.fuel >= 99.4 && GAME.health >= 99.4;
  if (readyNow) {
    GAME.fuel = 100;
    GAME.health = 100;
  }
  if (readyNow && !GAME.ready) {
    GAME.ready = true;
    sfx.ready();
    showToast('Fuel 100% · Repairs 100% — press TAKE OFF', 2600);
  }
  updateButtons();
}

function updateTakeoff(dt) {
  GAME.speed = Math.min(76, GAME.speed + 30 * dt);
  plane.z -= GAME.speed * dt;
  const lift = smooth(clamp((GAME.speed - 30) / 42, 0, 1));
  plane.y = lerp(LAND_Y, 12, lift);
  plane.pitch = 0.1 * (1 - lift);
  plane.yaw = 0;
  if (GAME.speed > 73 && plane.y > 11.5) {
    plane.y = 12;
    plane.targetY = 12;
    plane.targetX = plane.x;
    plane.pitch = 0;
    setState('playing');
    showToast('Good flying!', 1400);
  }
}

function updateSparks(dt) {
  for (let i = sparks.length - 1; i >= 0; i--) {
    const p = sparks[i];
    p.age += dt;
    if (p.age >= p.life) {
      scene.remove(p.mesh);
      sparks.splice(i, 1);
      continue;
    }
    p.mesh.position.x += p.vx * dt;
    p.mesh.position.y += p.vy * dt;
    p.mesh.position.z += p.vz * dt;
    p.vy -= 26 * dt;
    const k = 1 - p.age / p.life;
    p.mesh.scale.setScalar(Math.max(0.05, k));
  }
}

function updateCamera(dt) {
  const s = GAME.state;
  const lowCam = s === 'landed' || s === 'rollout' || s === 'takeoff' || s === 'landing';
  const back = lowCam ? 13 : 13.5;
  const up = lowCam ? 4.6 : 4.2;
  const side = plane.x * 0.55;

  const tx = side;
  const ty = plane.y + up;
  const tz = plane.z + back;

  const k = 1 - Math.exp(-dt * (s === 'landing' || s === 'takeoff' ? 4 : 6));
  camera.position.x += (tx - camera.position.x) * k;
  camera.position.y += (ty - camera.position.y) * k;
  camera.position.z += (tz - camera.position.z) * k;

  if (GAME.shake > 0) {
    const a = GAME.shake * 0.9;
    camera.position.x += rand(-a, a);
    camera.position.y += rand(-a, a);
  }
  camera.lookAt(plane.x * 0.8, plane.y + (lowCam ? 0.7 : 0.4), plane.z - 16);
}

function update(dt) {
  GAME.hudTimer -= dt;
  if (GAME.hudTimer <= 0) {
    GAME.hudTimer = 0.1;
    updateHud();
  }

  if (toastTimer > 0) {
    toastTimer -= dt;
    if (toastTimer <= 0) toastEl.classList.remove('show');
  }

  if (GAME.shake > 0) GAME.shake = Math.max(0, GAME.shake - dt * 2.2);

  const s = GAME.state;

  if (s === 'start') {
    plane.z -= 42 * dt;
    plane.y = 12 + Math.sin(performance.now() * 0.0012) * 0.6;
    plane.roll = Math.sin(performance.now() * 0.0009) * 0.12;
    plane.pitch = 0;
    updatePlaneVisual(dt);
    updateScenery(dt);
    updateSparks(dt);
    updateCamera(dt);
    if (plane.z < runway.position.z - 230) runway.position.z -= 640;
  } else if (s === 'playing') {
    updateFlying(dt);
    updatePlaneVisual(dt);
    updateScenery(dt);
    updateSparks(dt);
    updateCamera(dt);
  } else if (s === 'landing') {
    updateLanding(dt);
    updatePlaneVisual(dt);
    updateScenery(dt);
    updateSparks(dt);
    updateCamera(dt);
  } else if (s === 'rollout') {
    updateRollout(dt);
    updatePlaneVisual(dt);
    updateScenery(dt);
    updateSparks(dt);
    updateCamera(dt);
  } else if (s === 'landed') {
    updateLanded(dt);
    updatePlaneVisual(dt);
    updateScenery(dt);
    updateSparks(dt);
    updateCamera(dt);
  } else if (s === 'takeoff') {
    updateTakeoff(dt);
    updatePlaneVisual(dt);
    updateScenery(dt);
    updateSparks(dt);
    updateCamera(dt);
  } else {
    // paused / over keep the last view, only particles settle
    updateSparks(dt);
  }
}

/* ---------------- render loop ---------------- */
let last = 0;
function frame(ts) {
  if (!last) last = ts;
  const dt = Math.min(0.05, (ts - last) / 1000);
  last = ts;
  update(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

/* ---------------- input ---------------- */
let steerId = null;
let lastX = 0, lastY = 0;
let steerMoved = 0;
let steerTime = 0;
let fireButtonDown = false;
const firePointers = new Set();

function isFiring() {
  return fireButtonDown || firePointers.size > 0 || keys.fire;
}

function fireHeldState() {
  fireButtonDown = false;
  firePointers.clear();
}

canvas.addEventListener('pointerdown', (ev) => {
  if (GAME.state !== 'playing') return;
  ev.preventDefault();
  audioCtx();

  if (steerId === null) {
    steerId = ev.pointerId;
    lastX = ev.clientX;
    lastY = ev.clientY;
    steerMoved = 0;
    steerTime = performance.now();
    try { canvas.setPointerCapture(ev.pointerId); } catch (e) {}
  } else {
    firePointers.add(ev.pointerId);
  }
}, { passive: false });

canvas.addEventListener('pointermove', (ev) => {
  if (ev.pointerId !== steerId || GAME.state !== 'playing') return;
  ev.preventDefault();
  const dx = ev.clientX - lastX;
  const dy = ev.clientY - lastY;
  lastX = ev.clientX;
  lastY = ev.clientY;
  steerMoved += Math.abs(dx) + Math.abs(dy);

  plane.targetX = clamp(plane.targetX + dx * 0.085, -22, 22);
  plane.targetY = clamp(plane.targetY - dy * 0.075, 4.5, 20);
}, { passive: false });

function pointerEnd(ev) {
  if (ev.pointerId === steerId) {
    const quick = performance.now() - steerTime < 300;
    if (quick && steerMoved < 18 && GAME.state === 'playing') shoot();
    steerId = null;
  }
  firePointers.delete(ev.pointerId);
}
canvas.addEventListener('pointerup', pointerEnd);
canvas.addEventListener('pointercancel', pointerEnd);
canvas.addEventListener('pointerleave', pointerEnd);

/* FIRE button: hold to shoot */
btnFire.addEventListener('pointerdown', (ev) => {
  ev.preventDefault();
  audioCtx();
  fireButtonDown = true;
  try { btnFire.setPointerCapture(ev.pointerId); } catch (e) {}
});
function fireUp(ev) {
  if (ev) ev.preventDefault();
  fireButtonDown = false;
}
btnFire.addEventListener('pointerup', fireUp);
btnFire.addEventListener('pointercancel', fireUp);
btnFire.addEventListener('pointerleave', fireUp);
btnFire.addEventListener('contextmenu', (ev) => ev.preventDefault());

/* LAND / TAKE OFF */
btnLand.addEventListener('click', () => {
  audioCtx();
  if (GAME.state === 'playing') startLanding(false);
  else if (GAME.state === 'landed') {
    if (GAME.fuel >= 99.4 && GAME.health >= 99.4) takeOff();
    else showToast('Refueling… please wait', 1200);
  }
});

/* keyboard */
window.addEventListener('keydown', (ev) => {
  const k = ev.key;
  if (k === 'ArrowLeft' || k === 'a' || k === 'A') { keys.left = true; ev.preventDefault(); }
  if (k === 'ArrowRight' || k === 'd' || k === 'D') { keys.right = true; ev.preventDefault(); }
  if (k === 'ArrowUp' || k === 'w' || k === 'W') { keys.up = true; ev.preventDefault(); }
  if (k === 'ArrowDown' || k === 's' || k === 'S') { keys.down = true; ev.preventDefault(); }
  if (k === ' ') {
    keys.fire = true;
    ev.preventDefault();
    if (GAME.state === 'start' || GAME.state === 'over') startGame();
    else if (GAME.state === 'paused') resumeGame();
  }
  if (k === 'Enter') {
    if (GAME.state === 'start' || GAME.state === 'over') startGame();
    else if (GAME.state === 'landed') takeOff();
    ev.preventDefault();
  }
  if (k === 'Escape' || k === 'p' || k === 'P') {
    if (GAME.state === 'playing') pauseGame();
    else if (GAME.state === 'paused') resumeGame();
  }
});

window.addEventListener('keyup', (ev) => {
  const k = ev.key;
  if (k === 'ArrowLeft' || k === 'a' || k === 'A') keys.left = false;
  if (k === 'ArrowRight' || k === 'd' || k === 'D') keys.right = false;
  if (k === 'ArrowUp' || k === 'w' || k === 'W') keys.up = false;
  if (k === 'ArrowDown' || k === 's' || k === 'S') keys.down = false;
  if (k === ' ') keys.fire = false;
});

/* ---------------- buttons / system ---------------- */
document.getElementById('btn-play').addEventListener('click', () => { audioCtx(); startGame(); });
document.getElementById('btn-again').addEventListener('click', () => { audioCtx(); startGame(); });
document.getElementById('btn-home').addEventListener('click', goMenu);
document.getElementById('btn-resume').addEventListener('click', resumeGame);
document.getElementById('btn-restart').addEventListener('click', () => startGame());
document.getElementById('btn-menu').addEventListener('click', goMenu);
btnPause.addEventListener('click', () => {
  if (GAME.state === 'playing') pauseGame();
  else if (GAME.state === 'paused') resumeGame();
});
btnSound.addEventListener('click', () => {
  muted = !muted;
  try { localStorage.setItem(STORE_MUTE, muted ? '1' : '0'); } catch (e) {}
  updateSoundIcon();
  if (!muted) tone(880, 0, 0.1, 'triangle', 0.13);
});

document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(); });
window.addEventListener('blur', pauseGame);

/* ---------------- resize ---------------- */
function resize() {
  const w = canvas.clientWidth || window.innerWidth;
  const h = canvas.clientHeight || window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 120));

/* ---------------- boot ---------------- */
updateSoundIcon();
loadBest();
updateHud();
showScreen('start');
setState('start');
resize();
camera.position.set(0, 16, 14);
requestAnimationFrame(frame);
