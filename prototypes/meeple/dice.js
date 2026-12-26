// PROTOTYPE (#463): three styles of 3D dice. The result is passed in; the animation only ever lands on it.
const DIE_STYLES = [
  { id: 1, name: 'Wood' },
  { id: 2, name: 'Resin' },
  { id: 3, name: 'Ink' },
];
// Material order of a box: +x -x +y -y +z -z
const NUM_FACES = [3, 4, 1, 6, 2, 5];
const EVENT_FACES = ['ship', 'yellow', 'ship', 'blue', 'ship', 'green'];
const GATE = { yellow: '#f2b90f', blue: '#1f62c9', green: '#1f8f4d' };
const PIPS = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };

// Own drawing: a cargo cog with one patched sail and a pennant.
function drawShip(g, ink, sail) {
  g.lineJoin = g.lineCap = 'round';
  g.fillStyle = ink;
  g.beginPath(); g.moveTo(46, 160); g.quadraticCurveTo(128, 186, 212, 150); g.quadraticCurveTo(204, 206, 172, 212); g.lineTo(86, 212); g.quadraticCurveTo(56, 204, 46, 160); g.fill();
  g.fillRect(122, 40, 9, 130);
  g.beginPath(); g.moveTo(131, 38); g.lineTo(170, 50); g.lineTo(131, 62); g.fill();
  g.beginPath(); g.moveTo(74, 74); g.quadraticCurveTo(128, 88, 184, 74); g.quadraticCurveTo(206, 112, 188, 150); g.quadraticCurveTo(128, 162, 66, 150); g.quadraticCurveTo(90, 112, 74, 74); g.fill();
  g.strokeStyle = sail; g.lineWidth = 7;
  g.beginPath(); g.moveTo(102, 96); g.lineTo(104, 138); g.moveTo(156, 96); g.lineTo(160, 138); g.moveTo(74, 188); g.lineTo(184, 188); g.stroke();
}
// Own drawing: a gatehouse; the badge over the arch tells the gates apart without colour.
function drawGate(g, kind, ink) {
  g.fillStyle = GATE[kind]; g.strokeStyle = ink; g.lineWidth = 9; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(48, 214); g.lineTo(48, 50); g.lineTo(80, 50); g.lineTo(80, 72); g.lineTo(112, 72); g.lineTo(112, 50); g.lineTo(144, 50); g.lineTo(144, 72); g.lineTo(176, 72); g.lineTo(176, 50); g.lineTo(208, 50); g.lineTo(208, 214); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = ink; g.beginPath(); g.moveTo(94, 214); g.lineTo(94, 182); g.arc(128, 182, 34, Math.PI, 0); g.lineTo(162, 214); g.fill();
  g.fillStyle = '#fff'; g.beginPath(); g.arc(128, 112, 30, 0, 7); g.fill(); g.lineWidth = 5; g.stroke();
  g.fillStyle = ink; g.beginPath();
  if (kind === 'yellow') { g.arc(128, 112, 15, 0, 7); g.moveTo(134, 112); g.arc(128, 112, 6, 0, 7, true); }
  if (kind === 'blue') { g.moveTo(111, 125); g.lineTo(108, 100); g.lineTo(119, 109); g.lineTo(128, 95); g.lineTo(137, 109); g.lineTo(148, 100); g.lineTo(145, 125); }
  if (kind === 'green') { g.moveTo(122, 95); g.lineTo(134, 95); g.lineTo(134, 107); g.lineTo(146, 127); g.lineTo(110, 127); g.lineTo(122, 107); }
  g.fill('evenodd');
}
const DIE_COLOR = { yellow: '#f4bd1a', red: '#cf2a22', event: '#f6f3ec' };
const INK = '#1b1a1c';

// kind: yellow | red | event. mode: 'color' or 'bump'. Red pips are diamonds, yellow ones round.
function faceCanvas(kind, face, style, mode) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'), bump = mode === 'bump';
  if (bump) { g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256); }
  else {
    g.globalAlpha = style === 2 ? (kind === 'event' ? 0.94 : 0.82) : 1;
    g.fillStyle = DIE_COLOR[kind]; g.fillRect(0, 0, 256, 256);
    if (style === 1) for (let i = 0; i < 46; i++) { // wood grain
      g.strokeStyle = i % 3 ? 'rgba(70,30,0,.07)' : 'rgba(255,255,255,.09)'; g.lineWidth = 1 + (i % 4);
      const y = i * 5.8; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(80, y + Math.sin(i) * 9, 170, y - Math.cos(i * 2) * 9, 256, y + 3); g.stroke();
    }
    g.globalAlpha = 1;
  }
  if (kind === 'event') {
    if (bump) return c;
    g.save(); g.translate(128, 128); g.scale(0.86, 0.86); g.translate(-128, -130);
    face === 'ship' ? drawShip(g, INK, DIE_COLOR.event) : drawGate(g, face, INK);
    g.restore(); return c;
  }
  const mark = bump ? '#000' : kind === 'yellow' ? (style === 2 ? '#3b2500' : INK) : '#fff';
  g.fillStyle = mark;
  if (style === 3) {
    g.strokeStyle = mark; g.lineWidth = 9; g.beginPath();
    if (kind === 'yellow') g.arc(128, 128, 88, 0, 7);
    else { g.moveTo(128, 22); g.lineTo(234, 128); g.lineTo(128, 234); g.lineTo(22, 128); g.closePath(); }
    g.stroke();
    g.font = '128px "Titan One", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(face, 128, 134);
    if (face === 6) g.fillRect(100, 184, 56, 8);
    return c;
  }
  for (const [x, y] of PIPS[face]) {
    const px = 128 + x * 58, py = 128 + y * 58, r = kind === 'yellow' ? 23 : 28;
    g.beginPath();
    if (kind === 'yellow') g.arc(px, py, r, 0, 7);
    else { g.moveTo(px, py - r); g.lineTo(px + r, py); g.lineTo(px, py + r); g.lineTo(px - r, py); g.closePath(); }
    g.fill();
  }
  return c;
}
function faceURL(kind, face, style) {
  const k = `${kind}${face}${style}`; faceURL.c ??= {};
  return (faceURL.c[k] ??= faceCanvas(kind, face, style === 2 ? 1 : style, 'color').toDataURL());
}

const Dice3D = (() => {
  let R, scene, cam, sun, floor, meshes = {}, dice = [], style = 1, raf = 0, slot, ok = false, cv;
  const S = 1.2, still = matchMedia('(prefers-reduced-motion: reduce)');
  const rand = (a, b) => a + Math.random() * (b - a);

  function init() {
    try {
      cv = document.createElement('canvas'); cv.id = 'dice3d'; cv.setAttribute('aria-hidden', 'true');
      R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
      R.setPixelRatio(Math.min(devicePixelRatio, 2));
      R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
      scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(28, 1, 0.1, 100);
      const env = new THREE.Scene(); env.background = new THREE.Color('#b9b4ac');
      for (const [x, y, z, w, h, l] of [[0, 9, 0, 6, 6, 9], [8, 4, 3, 3, 6, 5], [-8, 5, -3, 3, 7, 4]]) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(l, l, l * 0.95), side: 2 })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m);
      }
      scene.environment = new THREE.PMREMGenerator(R).fromScene(env, 0.03).texture;
      sun = new THREE.DirectionalLight('#fff4e2', 2.4); sun.position.set(-4, 9, 3); sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7 });
      scene.add(sun, new THREE.AmbientLight('#fff', 0.5));
      floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.36 }));
      floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
      ok = true;
    } catch { ok = false; }
  }
  function roundedBox(r) {
    const n = 7, g = new THREE.BoxGeometry(1, 1, 1, n * 2, n * 2, n * 2), p = g.attributes.position, nm = g.attributes.normal, uv = g.attributes.uv, h = 0.5 - r, v = new THREE.Vector3(), c = new THREE.Vector3(), o = new THREE.Vector3();
    // Pull grid lines to the rim so the rounding gets the vertices, not the flat middle.
    const warp = (t) => { const a = Math.abs(t) * 2, k = 1 / n; return Math.sign(t) * (a < k * 1.01 ? a / k * h * 0.5 : h + (a - k) / (1 - k) * r); };
    const orig = p.clone();
    for (let i = 0; i < p.count; i++) {
      v.set(warp(p.getX(i)), warp(p.getY(i)), warp(p.getZ(i))); o.copy(v);
      c.set(Math.max(-h, Math.min(h, v.x)), Math.max(-h, Math.min(h, v.y)), Math.max(-h, Math.min(h, v.z)));
      v.sub(c); if (v.lengthSq() < 1e-9) v.set(nm.getX(i), nm.getY(i), nm.getZ(i)); v.normalize();
      nm.setXYZ(i, v.x, v.y, v.z); p.setXYZ(i, c.x + v.x * r, c.y + v.y * r, c.z + v.z * r);
      const W = [warp(orig.getX(i)), warp(orig.getY(i)), warp(orig.getZ(i))], f = Math.floor(i / ((n * 2 + 1) ** 2));
      const [a, b] = [[-W[2], W[1]], [W[2], W[1]], [W[0], -W[2]], [W[0], W[2]], [W[0], W[1]], [-W[0], W[1]]][f];
      uv.setXY(i, a + 0.5, b + 0.5);
    }
    return g;
  }
  function make(kind) {
    const key = kind + style; if (meshes[key]) return meshes[key];
    const faces = kind === 'event' ? EVENT_FACES : NUM_FACES;
    const tex = (f, m) => { const t = new THREE.CanvasTexture(faceCanvas(kind, f, style, m)); if (m === 'color') t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
    const mats = faces.map((f) => {
      const map = tex(f, 'color');
      if (style === 1) return new THREE.MeshPhysicalMaterial({ map, bumpMap: tex(f, 'bump'), bumpScale: 3, roughness: 0.62, clearcoat: 0.25, clearcoatRoughness: 0.5, envMapIntensity: 0.45 });
      if (style === 2) return new THREE.MeshPhysicalMaterial({ map, transparent: true, side: 2, forceSinglePass: false, roughness: 0.12, clearcoat: 0.35, clearcoatRoughness: 0.05, envMapIntensity: 0.4 });
      return new THREE.MeshBasicMaterial({ map });
    });
    const m = new THREE.Group(), body = new THREE.Mesh(roundedBox({ 1: 0.13, 2: 0.06, 3: 0.09 }[style]), mats); body.castShadow = true; m.add(body);
    if (style === 3) { const o = new THREE.Mesh(roundedBox(0.12), new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide })); o.scale.setScalar(1.075); m.add(o); }
    m.scale.setScalar(S); return (meshes[key] = m);
  }
  // Orientation that shows face index f on top, with its picture upright for the camera.
  function restQ(f, yaw) {
    const N = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]][f], U = [[0, 1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1], [0, 1, 0], [0, 1, 0]][f];
    const n = new THREE.Vector3(...N), u = new THREE.Vector3(...U), r = u.clone().cross(n);
    const m = new THREE.Matrix4().set(r.x, r.y, r.z, 0, n.x, n.y, n.z, 0, -u.x, -u.y, -u.z, 0, 0, 0, 0, 1);
    return new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw).multiply(new THREE.Quaternion().setFromRotationMatrix(m));
  }
  const support = (q) => { const e = new THREE.Matrix4().makeRotationFromQuaternion(q).elements; const s = Math.abs(e[1]) + Math.abs(e[5]) + Math.abs(e[9]); const r = { 1: 0.13, 2: 0.06, 3: 0.09 }[style]; return S * ((0.5 - r) * s + r); };

  function size() {
    if (!slot || !ok) return;
    const w = slot.clientWidth, h = slot.clientHeight; if (!w || !h) return;
    R.setSize(w, h, false); const a = w / h; cam.aspect = a;
    const dir = { 1: [0, 9, 5.2], 2: [0, 9, 3.4], 3: [0, 8, 4.2] }[style], half = Math.tan((28 / 2) * Math.PI / 180), d = Math.max(3 / (half * a), 1.9 / half);
    const v = new THREE.Vector3(...dir).normalize().multiplyScalar(d); cam.position.copy(v); cam.lookAt(0, 0.5, 0); cam.updateProjectionMatrix(); draw();
  }
  const draw = () => ok && R.render(scene, cam);

  // roll = {y, r, e}; animate=false just shows the dice at rest.
  function show(roll, st, animate, done) {
    if (!ok) { done?.(); return; }
    cancelAnimationFrame(raf); if (style !== st) { style = st; }
    dice.forEach((d) => scene.remove(d.m)); dice = [];
    R.shadowMap.type = st === 3 ? THREE.BasicShadowMap : THREE.PCFSoftShadowMap; floor.material.opacity = st === 3 ? 0.55 : 0.36; floor.material.needsUpdate = true;
    const list = [['yellow', NUM_FACES.indexOf(roll.y)], ['red', NUM_FACES.indexOf(roll.r)]];
    if (roll.e) { const all = EVENT_FACES.map((f, i) => (f === roll.e ? i : -1)).filter((i) => i >= 0); list.push(['event', all[Math.floor(Math.random() * all.length)]]); }
    const gap = list.length === 3 ? 1.72 : 2.1, side = Math.random() < 0.5 ? -1 : 1;
    list.forEach(([kind, f], i) => {
      const m = make(kind); m.scale.setScalar(S); scene.add(m);
      const x = (i - (list.length - 1) / 2) * gap, loose = st === 1;
      const end = new THREE.Vector3(x + (loose ? rand(-0.08, 0.08) : 0), 0, loose ? rand(-0.5, 0.5) : 0);
      const q = restQ(f, loose ? rand(-0.42, 0.42) : 0);
      const d = { m, q, end, delay: i * { 1: 0.05, 2: 0.13, 3: 0.09 }[st] };
      if (st === 1) { d.from = end.clone().add(new THREE.Vector3(side * 6, 0, 3.2)); d.delay = (side < 0 ? list.length - 1 - i : i) * 0.05; const mv = end.clone().sub(d.from); d.len = mv.length(); d.axis = new THREE.Vector3(mv.z, 0, -mv.x).normalize(); d.turn = (d.len / S) * 2 * 1.05; }
      if (st === 2) { d.axis = new THREE.Vector3(rand(-1, 1), rand(-0.5, 0.5), rand(-1, 1)).normalize(); d.turn = rand(8, 11); }
      if (st === 3) { d.axis = new THREE.Vector3(i % 2 ? 1 : 0.0001, 0, i % 2 ? 0 : 1).normalize(); d.turn = Math.PI * 2 * (Math.random() < 0.5 ? -1 : 1); }
      dice.push(d);
    });
    const T = { 1: 1.55, 2: 1.25, 3: 0.75 }[st], total = T + Math.max(...dice.map((d) => d.delay)), t0 = performance.now(), extra = new THREE.Quaternion();
    const bounce = (u, hops) => { let a = 0; for (const [s, e, h] of hops) if (u >= s && u < e) { const k = (u - s) / (e - s); a = h * 4 * k * (1 - k); } return a; };
    const pose = (sec) => {
      for (const d of dice) {
        const u = Math.min(1, Math.max(0, (sec - d.delay) / T)); let rem, lift = 0; d.m.scale.setScalar(S); d.m.position.copy(d.end);
        if (st === 1) {
          const k = Math.min(1, u / 0.93); rem = (1 - k) ** 1.7; d.m.position.lerpVectors(d.end, d.from, rem);
          lift = bounce(u, [[-0.14, 0.16, 1.7], [0.16, 0.38, 0.75], [0.38, 0.54, 0.28]]);
          if (u > 0.93 && u < 1) lift += 0.03 * Math.sin((u - 0.93) / 0.07 * Math.PI);
          extra.setFromAxisAngle(d.axis, -d.turn * rem);
        } else if (st === 2) {
          rem = u < 0.42 ? 1 - u * 1.35 : 0.433 * Math.max(0, 1 - (u - 0.42) / 0.58) ** 2.4;
          lift = u < 0.42 ? 8 * (1 - (u / 0.42) ** 2) : bounce(u, [[0.42, 0.72, 1.15], [0.72, 0.88, 0.3], [0.88, 0.96, 0.06]]);
          extra.setFromAxisAngle(d.axis, d.turn * rem);
        } else {
          const k = Math.min(1, Math.max(0, (u - 0.16) / 0.6)); rem = 1 - k * k * (3 - 2 * k); lift = k > 0 && k < 1 ? 2.1 * 4 * k * (1 - k) : 0;
          extra.setFromAxisAngle(d.axis, d.turn * rem);
          const sq = u < 0.16 ? Math.sin((u / 0.16) * Math.PI) * 0.28 : u > 0.76 && u < 1 ? Math.sin(((u - 0.76) / 0.24) * Math.PI) * 0.3 * (1 - (u - 0.76) / 0.24) : 0;
          d.sq = sq;
        }
        d.m.quaternion.copy(extra).multiply(d.q); let y = support(d.m.quaternion) + lift;
        if (st === 3 && d.sq) { // squash along the local axis that points up
          const up = new THREE.Vector3(0, 1, 0).applyQuaternion(d.m.quaternion.clone().invert()), a = [Math.abs(up.x), Math.abs(up.y), Math.abs(up.z)], s = a.map((v) => S * (v > 0.7 ? 1 - d.sq : 1 + d.sq * 0.45)); d.m.scale.set(...s); y *= 1 - d.sq;
        }
        d.m.position.y = y;
      }
      draw();
    };
    if (!animate || still.matches) { pose(99); done?.(); return; }
    const step = (now) => { const s = (now - t0) / 1000; pose(s); if (s < total) raf = requestAnimationFrame(step); else done?.(); };
    raf = requestAnimationFrame(step);
  }
  const ro = new ResizeObserver(size);
  function mount(el) { if (!R && !cv) init(); if (!ok) return false; slot = el; el.prepend(cv); ro.disconnect(); ro.observe(el); return true; }
  // For checks: the index of the face that points up on each die.
  const top = () => dice.map((d) => { const u = new THREE.Vector3(0, 1, 0).applyQuaternion(d.m.quaternion.clone().invert()).toArray(); const k = u.findIndex((v) => Math.abs(v) > 0.99); return k * 2 + (u[k] < 0 ? 1 : 0); });
  return { mount, show, size, top, get ok() { return ok; } };
})();
