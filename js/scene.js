// The logo as a working drafting compass.
// One logo unit = 100 SVG units. The needle foot sits on the origin, the pencil foot 8 units away.
import * as T from './three.min.js?v=040b8849';

const BG = 0x191919;
const YELLOW = 0xffd302;
const TAU = Math.PI * 2;
const REACH = 8;
// Compass size for each job, newest (widest) to first (tightest)
const JOB_SCALE = [1, 0.8, 0.62, 0.46, 0.3];

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);

// Centre lines of the strokes in new-branding/logo.svg.
// The peak is the A. The f (left side) and the r (bottom) share the bottom-left corner.
const PIECES = {
  a: [[[350, 220], [440, 40], [620, 400]]],
  r: [[[40, 840], [440, 640], [540, 840]]],
  f: [[[40, 840], [290, 340], [380, 520]]],
  i: [[[740, 640], [840, 840]], [[680, 519]]],
};
const toWorld = ([x, y]) => [(x - 40) / 100, (880 - y) / 100];

// Outline of a round-capped, round-joined stroke
function strokeShape(points, r = 0.4, steps = 14) {
  const out = [];
  const arc = (cx, cy, from, to) => {
    for (let s = 0; s <= steps; s++) {
      const a = lerp(from, to, s / steps);
      out.push(new T.Vector2(cx + Math.cos(a) * r, cy + Math.sin(a) * r));
    }
  };
  if (points.length === 1) {
    const [x, y] = points[0];
    for (let s = 0; s < 48; s++) out.push(new T.Vector2(x + Math.cos((s / 48) * TAU) * r, y + Math.sin((s / 48) * TAU) * r));
    return new T.Shape(out);
  }
  const side = (pts) => {
    const angle = (i) => Math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0]);
    for (let i = 1; i < pts.length; i++) {
      const [x, y] = pts[i];
      const a0 = angle(i - 1);
      if (i === pts.length - 1) { arc(x, y, a0 + Math.PI / 2, a0 - Math.PI / 2); continue; }
      let turn = angle(i) - a0;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      if (turn < 0) arc(x, y, a0 + Math.PI / 2, a0 + Math.PI / 2 + turn);
      else {
        const m = a0 + Math.PI / 2 + turn / 2;
        const d = r / Math.cos(turn / 2);
        out.push(new T.Vector2(x + Math.cos(m) * d, y + Math.sin(m) * d));
      }
    }
  };
  side(points);
  side([...points].reverse());
  return new T.Shape(out);
}

function ringMaterial(color) {
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uP: { value: 0 }, uA: { value: 1 }, uC: { value: new T.Color(color) } },
    vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 p; uniform float uP, uA; uniform vec3 uC;
      void main(){
        float a = atan(p.y, p.x) / 6.2831853; a = a < 0. ? a + 1. : a;
        if (a > uP) discard;
        gl_FragColor = vec4(uC, uA);
        #include <colorspace_fragment>
      }`,
  });
}

export function createScene(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;

  const scene = new T.Scene();
  scene.background = new T.Color(BG);
  scene.fog = new T.Fog(BG, 20, 60);
  const pmrem = new T.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new T.RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.4;

  const camera = new T.PerspectiveCamera(30, 1, 0.5, 200);

  const key = new T.DirectionalLight(0xffffff, 2.95);
  key.position.set(-9, 17, 13);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(Math.min(screen.width, screen.height) < 600 ? 1024 : 2048);
  Object.assign(key.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 1, far: 50 });
  key.shadow.radius = 5;
  key.shadow.normalBias = 0.04;
  scene.add(key);

  // Drafting table
  const floor = new T.Mesh(
    new T.PlaneGeometry(400, 400),
    new T.MeshStandardMaterial({ color: 0x0d0d0d, roughness: 1, envMapIntensity: 0 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // Degree ticks around the needle
  const ticks = [];
  for (let d = 0; d < 360; d += 5) {
    const a = (d / 360) * TAU;
    const len = d % 90 === 0 ? 1.1 : d % 30 === 0 ? 0.6 : 0.28;
    ticks.push(Math.cos(a) * 9, 0.012, Math.sin(a) * 9, Math.cos(a) * (9 + len), 0.012, Math.sin(a) * (9 + len));
  }
  const tickGeo = new T.BufferGeometry();
  tickGeo.setAttribute('position', new T.Float32BufferAttribute(ticks, 3));
  scene.add(new T.LineSegments(tickGeo, new T.LineBasicMaterial({ color: 0x6d6d68 })));

  const flat = (mesh, y) => { mesh.rotation.x = -Math.PI / 2; mesh.position.y = y; scene.add(mesh); return mesh; };
  flat(new T.Mesh(new T.CircleGeometry(0.14, 32), new T.MeshBasicMaterial({ color: YELLOW, toneMapped: false })), 0.02);

  const makeRing = (radius, width) => flat(new T.Mesh(new T.RingGeometry(radius - width, radius + width, 256, 1), ringMaterial(YELLOW)), 0.016);
  const heroRing = makeRing(REACH, 0.055);
  const jobRings = JOB_SCALE.map((s) => makeRing(REACH * s, 0.055));

  // The compass
  const compass = new T.Group();
  scene.add(compass);
  const material = new T.MeshPhysicalMaterial({ color: YELLOW, roughness: 0.5, metalness: 0, specularIntensity: 0.35, clearcoat: 0.15, clearcoatRoughness: 0.3 });
  const pieces = {};
  for (const [name, strokes] of Object.entries(PIECES)) {
    const g = new T.Group();
    for (const pts of strokes) {
      const geo = new T.ExtrudeGeometry(strokeShape(pts.map(toWorld)), {
        depth: 0.64, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelOffset: -0.08, bevelSegments: 4,
      });
      geo.translate(0, 0, -0.32);
      const mesh = new T.Mesh(T.toCreasedNormals(geo, 0.45), material);
      mesh.castShadow = mesh.receiveShadow = true;
      g.add(mesh);
    }
    compass.add(g);
    pieces[name] = g;
  }
  // Taken apart, each piece turns upright around its base and the row reads A, r, i, f.
  // from: base point inside the logo, to: x of that base in the row, turn: radians, mid: x of its label
  const TILT = Math.atan(0.5);
  const SPELL = {
    a: { from: [5.8, 4.8], to: 0.9, turn: 0, mid: -0.9 },
    r: { from: [0, 0.4], to: 2.6, turn: Math.PI / 2 - TILT, mid: 3.4 },
    i: { from: [8, 0.4], to: 6.5, turn: -TILT, mid: 6.5 },
    f: { from: [0, 0.4], to: 8.1, turn: TILT, mid: 8.7 },
  };
  function spell(name, s) {
    const { from, to, turn } = SPELL[name];
    const c = Math.cos(turn * s), n = Math.sin(turn * s);
    pieces[name].rotation.z = turn * s;
    pieces[name].position.set(
      lerp(from[0], to, s) - (c * from[0] - n * from[1]),
      lerp(from[1], 0.4, s) - (n * from[0] + c * from[1]),
      0,
    );
  }

  // Scroll keyframes
  // [camX,camY,camZ, lookX,lookY,lookZ, shiftX,shiftY, split, scale, spin, ringAlpha, ringProgress, heroWeight, jobWeight, opacity]
  let keys = [];
  let jobs = [];
  let W = 1, H = 1, narrow = false, back = 1;

  function layout() {
    W = innerWidth; H = canvas.clientHeight || innerHeight;
    narrow = W < 900 && W / H <= 1.1;
    // Short phones: a smaller compass, higher up, so it clears the text
    const short = narrow ? clamp((760 - H) / 200) : 0;
    back = clamp(1.28 / (W / H), 1, 2.05) * (1 + short * 0.75);
    renderer.setPixelRatio(Math.min(devicePixelRatio, narrow ? 1.5 : 1.75));
    renderer.setSize(W, H, false);
    camera.aspect = W / H;

    const top = (el) => el.getBoundingClientRect().top + scrollY;
    const q = (s) => document.querySelector(s);
    const steps = [...document.querySelectorAll('#name .step')].map(top);
    const wk = top(q('#work')), exp = top(q('#experience')), about = top(q('#about'));
    const sx = narrow ? 0 : -0.21, sy = narrow ? (W < 560 ? 0.17 : 0.15) + short * 0.09 : 0;
    const h = H;
    const hero = [1, 4.4, 24, 4, 3.9, 0, sx, sy];
    const row = [4, 5, 31, 4, 4.6, 0, sx, sy];
    const work = [-11, 17, 32, 0, 2.2, 0, sx, sy];
    const table = [0, 31, 28, 0, 0.6, 0, sx * 1.15, narrow ? 0 : 0.02];
    const plan = [0, 44, 6, 0, 0, 0, 0, 0];
    const faint = narrow ? 0.22 : 1;
    keys = [
      [0,                   ...hero, 0, 1, 0, 1, 1, 1, 0, 1],
      [wk - h * 0.1,        ...plan, 0, 1, 0, 1, 1, 0, 0, 0],
      [exp - h * 0.9,       ...plan, 0, 1, 0, 1, 1, 0, 0, 0],
      [exp - h * 0.15,      ...table, 0, 1, 0, 0, 1, 0, 1, faint],
      [about - h * 0.75,    ...table, 0, 1, 0, 0, 1, 0, 1, faint],
      [about - h * 0.1,     ...plan, 0, 1, 0, 0, 1, 0, 1, 0.14],
      [steps[0] - h * 0.9,  ...plan, 0, 1, 0, 0, 0, 0, 1, 0.14],
      [steps[0] - h * 0.12, ...row, 1, 1, 0, 0, 0, 0, 0, 1],
      [steps[0] + h * 0.2,  ...row, 1, 1, 0, 0, 0, 0, 0, 1],
      [steps[1] - h * 0.25, ...work, 0, 1, 0, 1, 0, 0, 0, 1],
      [steps[2] - h * 0.05, ...work, 0, 1, TAU, 1, 1, 0, 0, 1],
      [1e7,                 ...work, 0, 1, TAU, 1, 1, 0, 0, 1],
    ];
    jobs = [...document.querySelectorAll('.job')].map((el) => [top(el), el.offsetHeight]);
    dirty = true;
  }

  function sample(y) {
    let i = 0;
    while (i < keys.length - 2 && y >= keys[i + 1][0]) i++;
    const a = keys[i], b = keys[i + 1];
    const t = clamp((y - a[0]) / Math.max(1, b[0] - a[0]));
    const e = ease(t);
    return a.slice(1).map((v, n) => lerp(v, b[n + 1], n === 10 || n === 12 ? t : e));
  }

  // Hero interaction: the compass turns toward the pointer, and can be spun by dragging
  let aim = 0, aimNow = 0, drag = 0, velocity = 0, dragging = false, lastX = 0, drawn = 0;
  const heroEl = document.querySelector('#top');
  addEventListener('pointermove', (e) => {
    if (!dragging && scrollY > H) return;
    if (dragging) {
      const d = ((e.clientX - lastX) / W) * 7;
      drag += d; velocity = d; lastX = e.clientX;
    } else if (e.pointerType === 'mouse') aim = (e.clientX / W - 0.6) * 0.7;
    dirty = true;
  }, { passive: true });
  heroEl.addEventListener('pointerdown', (e) => {
    if (e.target.closest('a,button,h1,p')) return;
    dragging = true; lastX = e.clientX; velocity = 0;
    heroEl.classList.add('dragging');
  });
  const release = () => { dragging = false; heroEl.classList.remove('dragging'); };
  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);

  const labels = Object.fromEntries([...document.querySelectorAll('[data-piece]')].map((el) => [el.dataset.piece, el]));
  const copies = document.querySelectorAll('.hero .copy, .step > div');
  const v = new T.Vector3();
  let y = scrollY, dirty = true, started = 0, raf = 0, last = 0, covered = false;

  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (!started) started = now;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    const intro = ease(clamp((now - started) / 1500));
    const targetY = scrollY;
    const moving = Math.abs(targetY - y) > 0.3 || Math.abs(aim - aimNow) > 0.0005 || Math.abs(velocity) > 0.0002 || dragging || intro < 1 || Math.abs(drag - Math.round(drag / TAU) * TAU) > 0.001;
    if (covered || (!moving && !dirty)) return;
    dirty = false;

    y = Math.abs(targetY - y) > H * 1.8 ? targetY : lerp(y, targetY, 1 - Math.exp(-dt * 9));
    aimNow = lerp(aimNow, aim, 1 - Math.exp(-dt * 4));
    if (!dragging) { drag += velocity; velocity *= Math.exp(-dt * 1.8);
      // Once it slows down, settle facing forward again
      if (Math.abs(velocity) < 0.02) drag = lerp(drag, Math.round(drag / TAU) * TAU, 1 - Math.exp(-dt * 2.2));
    }

    const [cx, cy, cz, lx, ly, lz, sx, sy, split0, scale0, spin0, ringA, ringP, heroW, jobW, opacity] = sample(y);

    // On load the compass closes the last stretch of its circle
    const swing = 1.2 * (1 - intro);
    drawn = Math.max(drawn, 1 - swing / TAU);

    let spin = spin0 + heroW * (aimNow + drag - swing);
    let scale = scale0;
    if (jobW > 0) {
      const line = y + H * 0.62;
      let p = 0;
      jobs.forEach(([t, h], k) => {
        const f = clamp((line - t) / h);
        jobRings[k].material.uniforms.uP.value = f;
        p += f;
      });
      const k = Math.min(JOB_SCALE.length - 1, Math.floor(p));
      const f = p - k;
      scale = lerp(1, lerp(JOB_SCALE[k], JOB_SCALE[Math.min(k + 1, 4)], ease(clamp((f - 0.85) / 0.15))), jobW);
      spin += p * TAU;
    }
    jobRings.forEach((r) => { r.material.uniforms.uA.value = jobW; r.visible = jobW > 0.01; });
    heroRing.material.uniforms.uA.value = ringA;
    heroRing.material.uniforms.uP.value = lerp(ringP, drawn, heroW);
    heroRing.visible = ringA > 0.01;

    // Shade the headline side while the compass sweeps behind it
    heroEl.style.setProperty('--shade', narrow || !heroW ? 0 : clamp((0.75 - Math.cos(spin)) * 2));
    compass.rotation.y = spin;
    compass.scale.setScalar(scale);
    for (const n in pieces) spell(n, split0);

    camera.position.set(lx + (cx - lx) * back, ly + (cy - ly) * back, lz + (cz - lz) * back);
    camera.lookAt(lx, ly, lz);
    camera.setViewOffset(W, H, sx * W, sy * H, W, H);
    camera.updateMatrixWorld();
    const dist = camera.position.length();
    scene.fog.near = dist * 1.05;
    scene.fog.far = dist * 2.3;
    // Portrait screens: step back while copy passes over the compass
    let fade = 0;
    if (narrow && opacity > 0.3) {
      const foot = (-v.set(0, 0, 1).project(camera).y * 0.5 + 0.5) * H + 8;
      for (const el of copies) {
        const r = el.getBoundingClientRect();
        fade = Math.max(fade, Math.min(clamp((foot - r.top) / (H * 0.09)), clamp((r.bottom - 60) / (H * 0.12))));
      }
    }
    canvas.style.opacity = opacity * (1 - fade * 0.88);

    const show = clamp((split0 - 0.6) / 0.4) * (1 - fade);
    for (const n in labels) {
      labels[n].style.opacity = show;
      if (!show) continue;
      v.set(SPELL[n].mid, 0, 3);
      compass.localToWorld(v).project(camera);
      labels[n].style.transform = `translate(${(v.x * 0.5 + 0.5) * W}px, ${(-v.y * 0.5 + 0.5) * H}px) translate(-50%, -50%)`;
    }
    renderer.render(scene, camera);
  }

  layout();
  let resizeW = innerWidth;
  addEventListener('resize', () => {
    // Ignore the height jitter of mobile address bars
    if (narrow && innerWidth === resizeW) return;
    resizeW = innerWidth; layout();
  });
  new ResizeObserver(layout).observe(document.querySelector('main'));
  document.fonts?.ready.then(layout);
  raf = requestAnimationFrame(frame);
  canvas.addEventListener('webglcontextlost', () => { cancelAnimationFrame(raf); document.documentElement.classList.replace('has-scene', 'no-scene'); });

  return { cover(on) { if (covered !== on) { covered = on; dirty = true; } } };
}
