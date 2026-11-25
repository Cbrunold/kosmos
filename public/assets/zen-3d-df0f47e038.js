/* Shooter's eyes: the stroke mantra's shot, seen from where the player stands.
 *
 * A Three.js table, balls and cue, and a camera that walks the thought process
 * one mantra word (one breath) at a time:
 *
 *   See      standing, high, behind the white  →  arc around to the side to read
 *            the cut  →  pause  →  arc back onto the shot line
 *   Choose   still standing; the eyes go to where the white should stop
 *   Step     down into the stance, chin over the cue
 *   Soft     practice strokes; the eyes go white, object ball, white…
 *   Pause    eyes settle on the object ball's contact point
 *   Through  impact; head still, eyes follow the ball to the pocket
 *   Stay     stay down
 *   Truth    stand back up
 *
 * zen.js owns time, sound, voice and the 2D overlay (words, guide lines, labels);
 * this module only draws the 3D scene and projects table points to the screen.
 * Table units match zen.js: the bed is 100 × 50, x along the length, y across
 * (Three's z). Height is Three's y, with the cloth at 0.
 */
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

const Z = (window.Zen3D = window.Zen3D || {});
Z.ok = false;

let renderer, scene, camera, G, R, P;
let VW = 1, VH = 1;
const M = {};
const prev = {};
const ACCENT = new THREE.Color('#ecc480');

const v3 = (p, h) => new THREE.Vector3(p.x, h || 0, p.y);
const clamp = (k) => Math.max(0, Math.min(1, k));
const ease = (k) => { k = clamp(k); return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; };
const lerp2 = (a, b, k) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
const norm2 = (a) => { const l = Math.hypot(a.x, a.y) || 1; return { x: a.x / l, y: a.y / l }; };
const dist2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// ------------------------------------------------------------------ scene
function std(color, rough, metal) { return new THREE.MeshStandardMaterial({ color, roughness: rough == null ? 0.8 : rough, metalness: metal || 0 }); }
function box(w, h, d, mat, x, y, z, shadow) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.receiveShadow = true; if (shadow) m.castShadow = true;
  scene.add(m); return m;
}

function buildRoom() {
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), std('#17120e', 0.95));
  floor.rotation.x = -Math.PI / 2; floor.position.set(50, -30, 25); floor.receiveShadow = true;
  scene.add(floor);
  scene.add(new THREE.HemisphereLight('#fff6e8', '#20160f', 0.45));
  // the lamp over the table
  const spot = new THREE.SpotLight('#fff1d6', 3.4, 0, 0.78, 0.6, 0);
  spot.position.set(50, 78, 25);
  spot.target.position.set(50, 0, 25);
  spot.castShadow = true;
  spot.shadow.mapSize.set(2048, 2048);
  spot.shadow.bias = -0.0004;
  spot.shadow.camera.near = 30; spot.shadow.camera.far = 140;
  scene.add(spot); scene.add(spot.target);
  // a soft fill from the shooter's end so the down view is not in the dark
  const fill = new THREE.PointLight('#ffe9c8', 0.5, 0, 0);
  fill.position.set(-40, 40, 25);
  scene.add(fill);
}

function buildTable() {
  const cloth = std('#1d7650', 0.95);
  const cushion = std('#196a47', 0.9);
  const wood = std('#4b2a17', 0.5, 0.05);
  const body = std('#2a190f', 0.7);
  box(100, 1, 50, cloth, 50, -0.5, 25);
  // cushions, with gaps at the six pockets
  const ch = 1.8, ct = 3.5;
  [[3.5, 46.5], [53.5, 96.5]].forEach(([a, b]) => {
    box(b - a, ch, ct, cushion, (a + b) / 2, ch / 2, -ct / 2);
    box(b - a, ch, ct, cushion, (a + b) / 2, ch / 2, 50 + ct / 2);
  });
  box(ct, ch, 43, cushion, -ct / 2, ch / 2, 25);
  box(ct, ch, 43, cushion, 100 + ct / 2, ch / 2, 25);
  // wooden rails and the body under them
  box(119, 3, 6, wood, 50, 0.7, -6.5, true);
  box(119, 3, 6, wood, 50, 0.7, 56.5, true);
  box(6, 3, 69, wood, -6.5, 0.7, 25, true);
  box(6, 3, 69, wood, 106.5, 0.7, 25, true);
  box(119, 28, 69, body, 50, -15.2, 25);
  // pockets
  const hole = new THREE.MeshBasicMaterial({ color: '#030303' });
  [[0, 0], [50, -1.6], [100, 0], [0, 50], [50, 51.6], [100, 50]].forEach(([x, z]) => {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 2.4, 32), hole);
    p.position.set(x, 1.06, z); scene.add(p);
  });
  // diamonds
  const pearl = std('#efe4c8', 0.3);
  const dia = (x, z) => { const d = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.08, 16), pearl); d.position.set(x, 2.24, z); scene.add(d); };
  for (let i = 1; i < 8; i++) { if (i === 4) continue; dia(i * 12.5, -6.3); dia(i * 12.5, 56.3); }
  for (let i = 1; i < 4; i++) { dia(-6.3, i * 12.5); dia(106.3, i * 12.5); }
}

function ballTexture(color, num) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = color; g.fillRect(0, 0, 256, 128);
  [64, 192].forEach((x) => {
    g.fillStyle = '#fbf8ef'; g.beginPath(); g.arc(x, 64, 21, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#111'; g.font = 'bold 26px Inter, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(num), x, 66);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

function buildBalls() {
  const geo = new THREE.SphereGeometry(R, 40, 28);
  const mk = (mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; scene.add(m); return m; };
  M.cb = mk(new THREE.MeshStandardMaterial({ color: '#f6f2e6', roughness: 0.22 }));
  M.ob = mk(new THREE.MeshStandardMaterial({ map: ballTexture('#f2c230', 1), roughness: 0.22 }));
  M.b2 = mk(new THREE.MeshStandardMaterial({ map: ballTexture('#2f5fc4', 2), roughness: 0.22 }));
  M.b3 = mk(new THREE.MeshStandardMaterial({ map: ballTexture('#c9302c', 3), roughness: 0.22 }));
  // turn the numbers to face up-ish, like a rack someone just placed
  [M.ob, M.b2, M.b3].forEach((m) => m.rotation.set(-0.9, 0.4, 0));
  M.b2.position.copy(v3(G.EXTRA[0], R)); M.b3.position.copy(v3(G.EXTRA[1], R));

  M.ghost = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.3, depthWrite: false }));
  M.ghost.position.copy(v3(G.GHOST, R));
  scene.add(M.ghost);

  const ring = () => {
    const m = new THREE.Mesh(new THREE.RingGeometry(R * 1.9, R * 2.25, 48), new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2; scene.add(m); return m;
  };
  M.rings = [G.OB, G.EXTRA[0], G.EXTRA[1]].map((p) => { const m = ring(); m.position.copy(v3(p, 0.04)); return m; });
  // where the white should stop: a soft target on the cloth
  M.target = new THREE.Group();
  const ringMat = new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  const fillMat = new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  const ringT = new THREE.Mesh(new THREE.RingGeometry(R * 2.1, R * 2.6, 56), ringMat);
  const fillT = new THREE.Mesh(new THREE.CircleGeometry(R * 2.1, 56), fillMat);
  [ringT, fillT].forEach((m) => { m.rotation.x = -Math.PI / 2; M.target.add(m); });
  M.target.userData = { ringMat, fillMat };
  scene.add(M.target);
  placeShot();
}

function buildCue() {
  // built along +Y from the tip (0) to the butt (58); the group is then aimed
  const g = new THREE.Group();
  const piece = (a, b, ra, rb, color, rough) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rb, ra, b - a, 20), std(color, rough == null ? 0.45 : rough));
    m.position.y = (a + b) / 2; m.castShadow = true; g.add(m);
  };
  piece(0, 0.35, 0.26, 0.26, '#2f5fa0', 0.9);     // chalked tip
  piece(0.35, 1.3, 0.27, 0.27, '#f3efe4', 0.3);    // ferrule
  piece(1.3, 29, 0.27, 0.43, '#dfc394', 0.4);      // maple shaft
  piece(29, 29.7, 0.45, 0.45, '#c8c0ae', 0.25);    // joint
  piece(29.7, 46, 0.45, 0.54, '#5a3018', 0.35);    // forearm
  piece(46, 55, 0.54, 0.59, '#1d1b1a', 0.85);      // wrap
  piece(55, 58, 0.59, 0.6, '#3b2414', 0.35);       // butt
  scene.add(g);
  M.cue = g;
}

// ------------------------------------------------------------------ camera
function poses() {
  const { CB, OB, GHOST, AIM, NOB } = G;
  const standXY = { x: CB.x - AIM.x * 52, y: CB.y - AIM.y * 52 };
  const stand = { pos: v3(standXY, 34), look: v3(lerp2(CB, OB, 0.5), 0) };
  // the second look: behind the 1, on the pocket line, sighting ghost ball, 1 and pocket in a row.
  // About 75 cm back and bent over the table, as a player leans in to sight it
  let sideXY = standXY, sideH = 34;
  if (G.HAS_OB !== false) {
    const back = { x: -NOB.x, y: -NOB.y };
    const k = Math.min(exitDist(OB, back) + 6, 30);
    sideXY = { x: OB.x + back.x * k, y: OB.y + back.y * k };
    sideH = 13;
  }
  const side = { pos: v3(sideXY, sideH), look: v3(OB, R) };
  // chin over the cue; the frame tilts a touch low so the stroke stays in view
  const down = { pos: v3({ x: CB.x - AIM.x * 21, y: CB.y - AIM.y * 21 }, 7.5), look: v3(lerp2(CB, OB, 0.75), -1.5) };
  // the walk goes round the table, about its centre, never across it
  const a0 = Math.atan2(standXY.y - TC.y, standXY.x - TC.x);
  let a1 = Math.atan2(sideXY.y - TC.y, sideXY.x - TC.x);
  while (a1 - a0 > Math.PI) a1 -= 2 * Math.PI;
  while (a1 - a0 < -Math.PI) a1 += 2 * Math.PI;
  // after impact: keep both the pocket and the white's landing spot in view. A lag comes
  // back toward you, so the head lifts and looks down the table instead
  const follow = G.HAS_OB === false
    ? { pos: new THREE.Vector3(CB.x - 46, 48, CB.y), look: new THREE.Vector3(CB.x + 6, 0, CB.y) }
    : { pos: down.pos.clone().add(new THREE.Vector3(0, 3, 0)), look: v3(lerp2(G.POCKET, G.TARGET, 0.5), R) };
  P = { stand, side, down, follow, a0, a1, r0: dist2(standXY, TC), r1: dist2(sideXY, TC) };
}
const TC = { x: 50, y: 25 }; // the table's centre
// how far from p along unit d until you are off the table (bed plus rails)
function exitDist(p, d) {
  const lim = [[-9, 109], [-9, 59]];
  let t = Infinity;
  [['x', 0], ['y', 1]].forEach(([c, j]) => {
    if (d[c] > 1e-6) t = Math.min(t, (lim[j][1] - p[c]) / d[c]);
    else if (d[c] < -1e-6) t = Math.min(t, (lim[j][0] - p[c]) / d[c]);
  });
  return Number.isFinite(t) ? t : 40;
}

const mixP = (A, B, k) => ({ pos: A.pos.clone().lerp(B.pos, k), look: A.look.clone().lerp(B.look, k) });

// 0 = standing behind the white, 1 = at the side: a walk around the table, not a cut through it
function orbit(k) {
  k = ease(k);
  const a = P.a0 + (P.a1 - P.a0) * k;
  const r = P.r0 + (P.r1 - P.r0) * k;
  const bob = Math.sin(k * Math.PI * 6) * 0.25 * Math.sin(k * Math.PI); // footsteps
  const r2 = r + Math.max(0, 64 - r) * Math.sin(k * Math.PI); // bulge out mid-walk, so it stays off the table
  const pos = new THREE.Vector3(TC.x + Math.cos(a) * r2, 34 + (P.side.pos.y - 34) * k + bob, TC.y + Math.sin(a) * r2);
  return { pos, look: P.stand.look.clone().lerp(P.side.look, k) };
}

function poseAt(keys, i, lt) {
  if (!keys || i < 0) return P.stand;
  const k = keys[i];
  const si = keys.indexOf('step');
  switch (k) {
    case 'three': {
      const pts = [G.OB, G.EXTRA[0], G.EXTRA[1]];
      const seg = Math.min(3, Math.floor(lt / 2.5));
      const kk = ease((lt - seg * 2.5) / 1.2);
      const from = seg === 0 ? P.stand.look : v3(pts[seg - 1], 0);
      const to = seg < 3 ? v3(pts[seg], 0) : P.stand.look;
      return { pos: P.stand.pos, look: from.clone().lerp(to, kk) };
    }
    case 'see':
      if (lt < 2) return P.stand;
      if (lt < 4.5) return orbit((lt - 2) / 2.5);
      if (lt < 7) { const s = mixP(P.side, P.side, 0); s.pos.y += Math.sin((lt - 4.5) * 0.8) * 0.3; return s; }
      if (lt < 9.5) return orbit(1 - (lt - 7) / 2.5);
      return P.stand;
    case 'choose': {
      const w = Math.sin(Math.PI * clamp(lt / 8));
      return { pos: P.stand.pos, look: P.stand.look.clone().lerp(v3(G.TARGET, 0), 0.8 * w) };
    }
    case 'step': return mixP(P.stand, P.down, ease(lt / 4));
    case 'soft': {
      const w = (1 - Math.cos((2 * Math.PI * lt) / 2.5)) / 2;
      return { pos: P.down.pos, look: P.down.look.clone().lerp(v3(G.CB, R), 0.75 * w) };
    }
    case 'pause': return P.down;
    case 'through': return lt < 5.6 ? P.down : mixP(P.down, P.follow, ease((lt - 5.6) / 1.6));
    case 'stay': return P.follow;
    case 'truth': return mixP(P.follow, P.stand, ease((lt - 1) / 4));
    default: return i < si ? P.stand : P.down;
  }
}

// ------------------------------------------------------------------ frame
function place(mesh, p, y, key) {
  const np = new THREE.Vector3(p.x, y, p.y);
  const last = prev[key];
  if (last) {
    const dx = np.x - last.x, dz = np.z - last.z, d = Math.hypot(dx, dz);
    if (d > 1e-4 && d < 20) {
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(dz, 0, -dx).normalize(), d / R);
      mesh.quaternion.premultiply(q);
    }
  }
  prev[key] = np.clone();
  mesh.position.copy(np);
}

// put the shot's pieces where this routine wants them
function placeShot() {
  M.ghost.position.copy(v3(G.GHOST, R));
  M.rings[0].position.copy(v3(G.OB, 0.04));
  M.target.position.copy(v3(G.TARGET, 0.05));
  delete prev.cb; delete prev.ob;
  M.ob.quaternion.setFromEuler(new THREE.Euler(-0.9, 0.4, 0));
}

function aimCue(gap, tipOff) {
  if (gap == null) { M.cue.visible = false; return; }
  M.cue.visible = true;
  const e = 4 * Math.PI / 180; // a little butt-up, as a real stroke is
  const back = new THREE.Vector3(-G.AIM.x * Math.cos(e), Math.sin(e), -G.AIM.y * Math.cos(e)).normalize();
  const t = tipOff || { x: 0, y: 0 };
  // where the tip meets the white: right of centre is the shooter's right, (-AIM.y, AIM.x) on the table
  const tip = new THREE.Vector3(
    G.CB.x - G.AIM.x * (R + gap) - G.AIM.y * t.x * R * 0.6,
    R + t.y * R * 0.6,
    G.CB.y - G.AIM.y * (R + gap) + G.AIM.x * t.x * R * 0.6);
  M.cue.position.copy(tip);
  M.cue.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), back);
}

Z.init = function (canvas, geom) {
  if (Z.ok) return true;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  } catch (e) { return false; }
  G = geom; R = geom.R;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  scene = new THREE.Scene();
  scene.background = new THREE.Color('#0b0d0c');
  scene.fog = new THREE.Fog('#0b0d0c', 140, 320);
  camera = new THREE.PerspectiveCamera(50, 1.6, 0.1, 800);
  buildRoom(); buildTable(); buildBalls(); buildCue(); poses();
  Z.ok = true;
  return true;
};

Z.setShot = function (geom) {
  if (!Z.ok) return;
  G = geom; poses(); placeShot();
};

Z.resize = function (w, h, dpr) {
  if (!Z.ok) return;
  VW = w; VH = h;
  renderer.setPixelRatio(dpr || 1);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
};

/* s: { keys, i, lt, cb, ob, obA, gap, three, threeT, ghostA, targetA } */
Z.render = function (s) {
  if (!Z.ok) return;
  const pose = poseAt(s.keys, s.i, s.lt);
  camera.position.copy(pose.pos);
  camera.lookAt(pose.look);

  place(M.cb, s.cb, R, 'cb');
  M.ob.visible = s.hasOB !== false && s.obA > 0.02;
  place(M.ob, s.ob, R - (1 - s.obA) * R * 1.6, 'ob');
  M.b2.visible = M.b3.visible = !!s.three;

  M.ghost.visible = s.hasOB !== false && s.ghostA > 0;
  M.ghost.material.opacity = 0.3 * s.ghostA;
  M.rings.forEach((m, j) => {
    const on = s.threeT >= j * 2.5;
    m.visible = !!s.three && s.threeT >= 0;
    m.material.opacity = on ? (s.threeT > 50 ? 0.3 : 0.85 * clamp((s.threeT - j * 2.5) / 0.6)) : 0;
  });
  const ta = s.targetA || 0;
  M.target.visible = ta > 0;
  M.target.userData.ringMat.opacity = 0.9 * ta;
  M.target.userData.fillMat.opacity = 0.22 * ta;
  const pulse = 1 + 0.08 * Math.sin(Date.now() / 260);
  M.target.scale.set(pulse, 1, pulse);
  aimCue(s.gap, s.tip);
  renderer.render(scene, camera);
};

Z.project = function (p, h) {
  const v = new THREE.Vector3(p.x, h || 0, p.y);
  const cam = v.clone().applyMatrix4(camera.matrixWorldInverse);
  if (cam.z > -0.5) return { vis: false, x: 0, y: 0 };
  v.project(camera);
  return { vis: true, x: ((v.x + 1) / 2) * VW, y: ((1 - v.y) / 2) * VH };
};

window.dispatchEvent(new Event('zen3d-ready'));
