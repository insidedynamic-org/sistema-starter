// app.js — Своя система: интерактивная визуализация
// ES-модуль: src для esbuild, бандл → bundle.js
// Не редактировать — описание системы в my-system.js

import * as THREE from './vendor/three/three.module.min.js';
import { OrbitControls }   from './vendor/three/addons/OrbitControls.js';
import { EffectComposer }  from './vendor/three/addons/EffectComposer.js';
import { RenderPass }      from './vendor/three/addons/RenderPass.js';
import { UnrealBloomPass } from './vendor/three/addons/UnrealBloomPass.js';
import { OutputPass }      from './vendor/three/addons/OutputPass.js';

/* ── данные ─────────────────────────────────────────────────────────────── */
const D = window.CC_DATA;
if (!D) {
  document.body.innerHTML =
    '<p style="color:#ff4466;padding:2rem;font-family:sans-serif">' +
    'Ошибка: CC_DATA не найден — проверьте my-system.js</p>';
  throw new Error('CC_DATA missing');
}

/* ── вспомогательные ─────────────────────────────────────────────────────── */
const $ = id => document.getElementById(id);

function escHtml(s) {
  return String(s)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;')
    .replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function formatAgo(tms) {
  const m = Math.round((Date.now() - tms) / 60000);
  if (m < 60)   return m + '\u00a0мин';
  if (m < 1440) return Math.floor(m / 60) + '\u00a0ч';
  return Math.floor(m / 1440) + '\u00a0д';
}

function hash(s) {
  let h = 2166136261;
  for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return (h >>> 0) / 4294967295;
}

function hdr(hex, k) { return new THREE.Color(hex).multiplyScalar(k); }
const clamp01 = x => Math.max(0, Math.min(1, x));

/* ── холст и рендерер ────────────────────────────────────────────────────── */
const W = () => window.innerWidth;
const H = () => window.innerHeight;

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(W(), H());
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
$('canvas-wrap').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x03040b);
scene.fog = new THREE.FogExp2(0x03040b, 0.0065);

const camera = new THREE.PerspectiveCamera(45, W() / H(), 0.1, 900);
camera.position.set(0, 24, 68);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping    = true;
controls.dampingFactor    = 0.07;
controls.minDistance      = 12;
controls.maxDistance      = 150;
controls.autoRotate       = true;
controls.autoRotateSpeed  = 0.4;

/* ── пост-обработка ──────────────────────────────────────────────────────── */
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(new THREE.Vector2(W(), H()), 0.9, 0.5, 0.65);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

/* ── текстуры ────────────────────────────────────────────────────────────── */
function canvasTex(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const TEX_GLOW = canvasTex(128, (g, s) => {
  const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  gr.addColorStop(0,   'rgba(255,255,255,1)');
  gr.addColorStop(.18, 'rgba(255,255,255,.5)');
  gr.addColorStop(.45, 'rgba(255,255,255,.12)');
  gr.addColorStop(1,   'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, s, s);
});

function glowSprite(color, scale, opacity) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({
    map: TEX_GLOW, color, transparent: true, opacity,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  sp.scale.setScalar(scale);
  return sp;
}

/* ── декорации: туманности, звёзды, пыль, сетка ─────────────────────────── */

// 4 большие туманности — цветовой фон
[[0x5b3cc4, -120,  30, -160, 210, .22],
 [0x0f6f8c,  150, -10, -120, 190, .18],
 [0x7a1f5c,   40,  60,  170, 170, .10],
 [0x22307a, -160, -30,   90, 200, .14]]
.forEach(([c, x, y, z, sz, o]) => {
  const sp = glowSprite(c, sz, o);
  sp.position.set(x, y, z);
  scene.add(sp);
});

// Звёзды с мягкой текстурой (не квадраты)
{
  const N = 4200;
  const pos = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const r  = 110 + Math.random() * 280;
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(2 * Math.random() - 1);
    pos[i*3]   = r * Math.sin(ph) * Math.cos(th);
    pos[i*3+1] = r * Math.cos(ph) * .7;
    pos[i*3+2] = r * Math.sin(ph) * Math.sin(th);
    const b    = .25 + Math.random() * .5;
    const tint = Math.random();
    col[i*3]   = b * (tint > .7 ? .85 : 1);
    col[i*3+1] = b * .95;
    col[i*3+2] = b * (tint < .3 ? .8 : 1.1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color',    new THREE.BufferAttribute(col, 3));
  scene.add(new THREE.Points(geo, new THREE.PointsMaterial({
    size: 1.6, map: TEX_GLOW, vertexColors: true,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  })));
}

// Пыль вокруг ядра
{
  const M  = 1400;
  const dp = new Float32Array(M * 3);
  for (let i = 0; i < M; i++) {
    const r = 6 + Math.random() * 46;
    const a = Math.random() * Math.PI * 2;
    dp[i*3]   = Math.cos(a) * r;
    dp[i*3+1] = (Math.random() - .5) * 18;
    dp[i*3+2] = Math.sin(a) * r;
  }
  const dg = new THREE.BufferGeometry();
  dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  scene.add(new THREE.Points(dg, new THREE.PointsMaterial({
    size: .22, map: TEX_GLOW, color: 0x8f9be8,
    transparent: true, opacity: .35,
    depthWrite: false, blending: THREE.AdditiveBlending,
  })));
}

// Полярная сетка
{
  const grid = new THREE.Group();
  grid.position.y = -6.5;
  const gm  = new THREE.LineBasicMaterial({ color: 0x1d2a5c, transparent: true, opacity: .55 });
  const gm2 = new THREE.LineBasicMaterial({ color: 0x141c40, transparent: true, opacity: .45 });
  for (let r = 6; r <= 46; r += 4) {
    const pts = [];
    for (let i = 0; i <= 160; i++) {
      const a = i / 160 * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
    }
    grid.add(new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      r % 12 === 2 ? gm : gm2
    ));
  }
  for (let i = 0; i < 24; i++) {
    const a = i / 24 * Math.PI * 2;
    grid.add(new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(Math.cos(a) * 6,  0, Math.sin(a) * 6),
        new THREE.Vector3(Math.cos(a) * 46, 0, Math.sin(a) * 46),
      ]),
      gm2
    ));
  }
  scene.add(grid);
}

/* ── ядро ────────────────────────────────────────────────────────────────── */
const coronaRings = [];
const coreGroup   = new THREE.Group();
scene.add(coreGroup);

// Внешние светящиеся слои
[{ r: 6.0, col: 0x001e44, op: 0.22 },
 { r: 4.2, col: 0x004ab8, op: 0.80 },
 { r: 2.8, col: 0x2288ff, op: 0.90 }]
.forEach(({ r, col, op }) => {
  coreGroup.add(new THREE.Mesh(
    new THREE.SphereGeometry(r, 48, 48),
    new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending })
  ));
});

// Яркое ядро
coreGroup.add(new THREE.Mesh(
  new THREE.SphereGeometry(.62, 48, 32),
  new THREE.MeshBasicMaterial({ color: hdr(0xc8b6ff, 1.9) })
));

// Икосаэдр-каркас
coreGroup.add(new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(1.75, 1)),
  new THREE.LineBasicMaterial({ color: 0x8a6cff, transparent: true, opacity: .55 })
));

// Гало ядра (мягкий bloom)
const coreHalo = glowSprite(0x9b7bff, 4.6, .22);
coreGroup.add(coreHalo);

// Вращающиеся торусы
[[2.55, .35, 0], [3.05, -.5, .6], [3.6, 1.2, -.3]].forEach(([r, rx, rz]) => {
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(r, .012, 6, 220),
    new THREE.MeshBasicMaterial({ color: hdr(0xa58bff, .9), transparent: true, opacity: .9 })
  );
  ring.rotation.set(Math.PI / 2 + rx, 0, rz);
  coreGroup.add(ring);
  coronaRings.push(ring);
});

/* ── HTML-метки: система с приоритетом и коллизиями ─────────────────────── */
const _labels     = [];
const _labelsRoot = $('labels');

function addLabel(mesh, html, cls, opt = {}) {
  const el = document.createElement('div');
  el.className = 'node-label' + (cls ? ' ' + cls : '');
  el.innerHTML = html;
  el.style.opacity = '0';
  _labelsRoot.appendChild(el);
  const L = { mesh, el, prio: opt.prio ?? 1, far: opt.far ?? 100, w: 0, h: 0 };
  _labels.push(L);
  return L;
}

let _labelsMeasured = false;
function ensureMeasured() {
  if (_labelsMeasured) return;
  _labels.forEach(L => { L.w = L.el.offsetWidth; L.h = L.el.offsetHeight; });
  _labels.sort((a, b) => b.prio - a.prio);
  _labelsMeasured = true;
}

const _vl = new THREE.Vector3();

function updateLabels() {
  ensureMeasured();
  const Ww = W(), Hh = H();
  const placed = [];
  for (const L of _labels) {
    L.mesh.getWorldPosition(_vl);
    const dist = camera.position.distanceTo(_vl);
    _vl.project(camera);
    if (_vl.z > 1 || Math.abs(_vl.x) > 1.1 || Math.abs(_vl.y) > 1.1) {
      L.el.style.opacity = '0'; continue;
    }
    const a = clamp01((L.far - dist) / (L.far * 0.25));
    if (a < 0.03) { L.el.style.opacity = '0'; continue; }

    const cx = (_vl.x + 1) / 2 * Ww;
    const cy = (1 - _vl.y) / 2 * Hh;
    const fx = cx - L.w / 2;
    const fy = cy - L.h - 10;

    const rct = { x0: fx - 3, x1: fx + L.w + 3, y0: fy - 3, y1: fy + L.h + 3 };
    const hits = q => rct.x0 < q.x1 && rct.x1 > q.x0 && rct.y0 < q.y1 && rct.y1 > q.y0;

    if (rct.x0 < 6 || rct.x1 > Ww - 6 || rct.y0 < 6 || (L.prio < 4 && placed.some(hits))) {
      L.el.style.opacity = '0'; continue;
    }
    placed.push(rct);
    L.el.style.opacity  = a.toFixed(3);
    L.el.style.transform = `translate3d(${fx.toFixed(1)}px,${fy.toFixed(1)}px,0)`;
  }
}

/* ── метка ядра ──────────────────────────────────────────────────────────── */
{
  const anchor = new THREE.Object3D();
  anchor.position.set(0, 7.8, 0);
  coreGroup.add(anchor);
  addLabel(anchor,
    `<span class="core-owner">${escHtml(D._owner.toUpperCase())}</span>` +
    (D._company ? `<span class="core-company">${escHtml(D._company)}</span>` : ''),
    'core-label', { prio: 5, far: 220 }
  );
}

/* ── цвета ролей ──────────────────────────────────────────────────────────── */
const ROLE_COLORS = [0xa58bff, 0x5ef0ff, 0x46e08a, 0xffc94d, 0xff7ab8, 0x7aa2ff, 0xdfe6ff];

/* ── кольца отделов + агенты ──────────────────────────────────────────────── */
const orbitGroups = [];

(D.roles || []).forEach((role, ri) => {
  const color = ROLE_COLORS[ri % ROLE_COLORS.length];
  const R     = 8.6 + ri * 2.35;
  const base  = ri * 2.39996 + .4;
  const speed = (.016 + .005 * (ri % 3)) * (ri % 2 ? 1 : -1);

  const tilt = new THREE.Group();
  const grp  = new THREE.Group();
  tilt.rotation.set(((ri % 3) - 1) * .13 + .04, 0, (ri % 2 ? 1 : -1) * .06 * (1 + ri % 3));
  tilt.add(grp);
  scene.add(tilt);
  orbitGroups.push({ grp, speed });

  // Полное кольцо (тусклое)
  const rpts = [];
  for (let k = 0; k <= 256; k++) {
    const a = k / 256 * Math.PI * 2;
    rpts.push(new THREE.Vector3(Math.cos(a) * R, 0, Math.sin(a) * R));
  }
  grp.add(new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(rpts),
    new THREE.LineBasicMaterial({ color, transparent: true, opacity: .13 })
  ));

  // Агенты на этом кольце
  const roleAgents = (D.agents || []).filter(a => a.role === role.id);
  const n    = roleAgents.length;
  const step = Math.min(.36, 2.1 / Math.max(n, 1));

  roleAgents.forEach((ag, k) => {
    const ang = base + (k - (n - 1) / 2) * step;
    const rr  = R + (hash(ag.id) - .5) * 1.5;
    const y   = (hash(ag.id + 'y') - .5) * 1.4;
    const node = new THREE.Group();
    node.position.set(Math.cos(ang) * rr, y, Math.sin(ang) * rr);
    node.userData = { ag };

    const rad      = .09 + Math.min(.17, Math.log10(1 + (ag.done_24h || 0)) * .06);
    const isActive = ag.state === 'fresh';
    const isWarm   = ag.state === 'warm';

    // Шар агента
    const col3 = ag.blocked ? new THREE.Color(0xff4466) :
                 (isActive ? hdr(color, 2.0) :
                 (isWarm   ? hdr(color,  .95) : hdr(0x6e7698, .55)));
    node.add(new THREE.Mesh(
      new THREE.SphereGeometry(rad, 24, 16),
      new THREE.MeshBasicMaterial({ color: col3 })
    ));

    // Гало агента
    const haloColor   = ag.blocked ? 0xff4466 : ((isActive || isWarm) ? color : 0x6e7698);
    const haloOpacity = isActive ? .3 : isWarm ? .16 : .05;
    node.add(glowSprite(haloColor, rad * (isActive ? 8 : 5.5), haloOpacity));

    grp.add(node);
    if (isActive || isWarm) {
      addLabel(node, `<span>${escHtml(ag.label)}</span>`, 'agent-label', {
        prio: isActive ? 2 : 1,
        far: isActive ? 72 : 38,
      });
    }
  });

  // Метка кольца — вращается вместе с группой, поэтому всегда у своих агентов
  const labAnchor = new THREE.Object3D();
  labAnchor.position.set(Math.cos(base) * (R + 2.6), 1.6, Math.sin(base) * (R + 2.6));
  grp.add(labAnchor);
  const activeN = roleAgents.filter(a => a.state === 'fresh').length;
  addLabel(labAnchor,
    `<span class="ring-name">${escHtml(role.label)}</span>` +
    (activeN > 0 ? `<span class="ring-sub">${activeN}\u00a0акт.</span>` : ''),
    'ring-label', { prio: 3, far: 150 }
  );
});

/* ── маяки решений ───────────────────────────────────────────────────────── */
const decBeacons = [];

(D.decisions || []).slice(0, 5).forEach((dec, di) => {
  const n     = Math.min((D.decisions || []).length, 5);
  const angle = (di / Math.max(n, 1)) * Math.PI * 2 + Math.PI / 2;
  const g     = new THREE.Group();
  g.position.set(8.5 * Math.cos(angle), 0, 8.5 * Math.sin(angle));
  g.userData  = { dec, angle };

  const h   = 5.5;
  const col = 0xffc94d;

  // Луч (прозрачный цилиндр)
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(.15, .15, h, 20, 1, true),
    new THREE.MeshBasicMaterial({ color: hdr(col, .6), transparent: true, opacity: .6,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
  );
  beam.position.y = h / 2;
  g.add(beam);

  // Стержень
  const spine = new THREE.Mesh(
    new THREE.CylinderGeometry(.02, .02, h, 8),
    new THREE.MeshBasicMaterial({ color: hdr(col, 2.2) })
  );
  spine.position.y = h / 2;
  g.add(spine);

  // Верхушка
  const tip = new THREE.Mesh(
    new THREE.SphereGeometry(.2, 16, 12),
    new THREE.MeshBasicMaterial({ color: hdr(col, 3.2) })
  );
  tip.position.y = h;
  g.add(tip);

  // Кольцо у основания
  const base = new THREE.Mesh(
    new THREE.RingGeometry(.42, .5, 48),
    new THREE.MeshBasicMaterial({ color: hdr(col, 1.4), transparent: true, opacity: .9, side: THREE.DoubleSide })
  );
  base.rotation.x = -Math.PI / 2;
  g.add(base);

  // Гало на верхушке
  const halo = glowSprite(col, 2.6, .4);
  halo.position.y = h;
  g.add(halo);

  decBeacons.push(g);
  scene.add(g);
  // Decision labels moved to #decisions-list HTML panel (no floating 3D labels)
});

/* ── список решений (HTML-панель, верхний левый угол) ────────────────────── */
{
  const dl = $('decisions-list');
  if (dl) {
    if (D.decisions && D.decisions.length) {
      dl.innerHTML =
        `<div class="dec-list-title">Ждут решения</div>` +
        D.decisions.map(d =>
          `<div class="dec-list-item">${escHtml(d.title)}</div>`
        ).join('');
      // Toggle collapsed on mobile by clicking the title
      dl.querySelector('.dec-list-title').addEventListener('click', () =>
        dl.classList.toggle('collapsed')
      );
    } else {
      dl.style.display = 'none';
    }
  }
}

/* ── облако знаний ───────────────────────────────────────────────────────── */
{
  const topics = D._knowledge || [];
  if (topics.length) {
    const perTopic = 50;
    const N   = topics.length * perTopic;
    const pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const ti        = Math.floor(i / perTopic);
      const baseAngle = (ti / topics.length) * Math.PI * 2;
      const spread    = (Math.random() - .5) * .65;
      const r         = 38 + Math.random() * 7;
      const θ         = baseAngle + spread;
      const φ         = (Math.random() - .5) * .38;
      pos[i*3]   = r * Math.cos(θ);
      pos[i*3+1] = r * Math.tan(φ) * 5;
      pos[i*3+2] = r * Math.sin(θ);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    scene.add(new THREE.Points(geo, new THREE.PointsMaterial({
      size: .28, color: 0x2277aa, transparent: true, opacity: .55,
      blending: THREE.AdditiveBlending,
    })));

    topics.forEach((topic, ti) => {
      const θ = (ti / topics.length) * Math.PI * 2;
      const r = 46;
      const anchor = new THREE.Object3D();
      anchor.position.set(r * Math.cos(θ), 2, r * Math.sin(θ));
      scene.add(anchor);
      addLabel(anchor, `<span>${escHtml(topic)}</span>`, 'kg-label', { prio: 1, far: 80 });
    });
  }
}

/* ── верхняя панель ──────────────────────────────────────────────────────── */
{
  const brand  = $('brand');
  const freshN = (D.agents || []).filter(a => a.state === 'fresh').length;
  const deptN  = (D.roles  || []).length;
  if (brand) {
    brand.innerHTML =
      `<span class="brand-name">${escHtml(D._company || D._owner)}</span>` +
      `<span class="brand-sep">·</span>` +
      `<span class="brand-stat">${freshN}\u00a0активных</span>` +
      `<span class="brand-sep">·</span>` +
      `<span class="brand-stat">${deptN}\u00a0отделов</span>`;
  }
}

/* ── лента событий ───────────────────────────────────────────────────────── */
{
  const feed = $('events');
  if (feed && D.events && D.events.length) {
    feed.innerHTML = D.events.slice(0, 7).map(ev =>
      `<div class="ev-item">` +
        `<span class="ev-ago">${formatAgo(ev.tms)}</span>` +
        `<span class="ev-text">${escHtml(ev.label)}</span>` +
      `</div>`
    ).join('');
  }
}

/* ── воронка клиентов ────────────────────────────────────────────────────── */
{
  const funnelEl = $('funnel');
  if (funnelEl && D.clients && D.clients.length) {
    const max = Math.max(...D.clients.map(s => s.count || 0), 1);
    funnelEl.innerHTML = D.clients.map(s => {
      const pct = Math.round(((s.count || 0) / max) * 100);
      return `<div class="funnel-stage">` +
        `<span class="funnel-label">${escHtml(s.label)}</span>` +
        `<div class="funnel-bar"><div class="funnel-fill" style="width:${pct}%"></div></div>` +
        `<span class="funnel-count">${s.count ?? '—'}</span>` +
      `</div>`;
    }).join('');
  }
}

/* ── HUD-карточка ────────────────────────────────────────────────────────── */
function buildHud() {
  const hud = $('hud');
  if (!hud) return;
  const freshN    = (D.agents || []).filter(a => a.state === 'fresh').length;
  const doneToday = (D.agents || []).reduce((s, a) => s + (a.done_24h || 0), 0);
  const stuckN    = (D.agents || []).filter(a => a.blocked).length;
  const decN      = (D.decisions || []).length;
  hud.innerHTML =
    `<div class="hud-title">${escHtml(D._company || D._owner)}</div>` +
    `<div class="hud-row"><span>Агентов работает</span><span>${freshN}</span></div>` +
    `<div class="hud-row"><span>Задач за день</span><span>${doneToday}</span></div>` +
    `<div class="hud-row"><span>Заблокировано</span><span class="${stuckN ? 'hud-warn' : ''}">${stuckN}</span></div>` +
    `<div class="hud-row"><span>Решений ожидают</span><span>${decN}</span></div>` +
    `<div class="hud-row"><span>Этапов воронки</span><span>${(D.clients || []).length}</span></div>` +
    `<div class="hud-hint">Нажмите ещё раз, чтобы скрыть</div>`;
}
buildHud();

let hudVisible = false;
renderer.domElement.addEventListener('click', e => {
  if (e.target.closest('#hud, #settings, #controls, #events, #funnel, .node-label, #cinema-caption, #decisions-list, #feed-sheet')) return;
  hudVisible = !hudVisible;
  $('hud').classList.toggle('visible', hudVisible);
});

/* ── кнопки ──────────────────────────────────────────────────────────────── */
const btnCinema   = $('btn-cinema');
const btnSettings = $('btn-settings');

btnCinema   && btnCinema.addEventListener('click', () => cinemaMode ? stopCinema() : startCinema());
btnSettings && btnSettings.addEventListener('click', () => {
  const p = $('settings');
  if (p) p.classList.toggle('visible');
});

/* ── кино-режим ──────────────────────────────────────────────────────────── */
const CINEMA = D._cinema || { an: false, acts: [] };

const CINEMA_CAMS = [
  { px:  0, py: 24, pz: 68 },
  { px: 32, py: 10, pz: 28 },
  { px:-22, py: 15, pz:-38 },
  { px:  0, py: 65, pz:  2 },
];

let cinemaMode  = false;
let cinemaTimer = null;
let cinemaAct   = 0;

const camTween = {
  active: false, elapsed: 0, duration: 1600,
  fromPos: new THREE.Vector3(), toPos: new THREE.Vector3(), cb: null,
};

function tweenCamTo(px, py, pz, cb) {
  camTween.fromPos.copy(camera.position);
  camTween.toPos.set(px, py, pz);
  camTween.elapsed  = 0;
  camTween.duration = 1600;
  camTween.cb       = cb || null;
  camTween.active   = true;
}

function startCinema() {
  if (!CINEMA.an) return;
  cinemaMode = true;
  cinemaAct  = 0;
  controls.autoRotate = false;
  controls.enabled    = false;
  btnCinema && (btnCinema.textContent = '■');
  runAct();
}

function runAct() {
  if (!cinemaMode) return;
  if (cinemaAct >= CINEMA_CAMS.length) { stopCinema(); return; }
  const { px, py, pz } = CINEMA_CAMS[cinemaAct];
  const text = (CINEMA.acts || [])[cinemaAct] || '';
  showCaption(text);
  tweenCamTo(px, py, pz, () => {
    cinemaTimer = setTimeout(() => { cinemaAct++; runAct(); }, 14000);
  });
}

function stopCinema() {
  cinemaMode = false;
  clearTimeout(cinemaTimer);
  hideCaption();
  controls.autoRotate = true;
  controls.enabled    = true;
  camera.position.set(0, 24, 68);
  camera.lookAt(0, 0, 0);
  btnCinema && (btnCinema.textContent = '▶');
}

function showCaption(text) {
  const el = $('cinema-caption');
  if (!el) return;
  el.textContent = text;
  el.classList.add('visible');
}
function hideCaption() {
  const el = $('cinema-caption');
  if (el) el.classList.remove('visible');
}

/* ── панель настроек (полная: все агенты, добавление/удаление, отделы) ───── */
function loadSrc() {
  const base = JSON.parse(JSON.stringify(window.MY_SYSTEM || {}));
  try {
    const stored = localStorage.getItem('sistema_starter_data');
    if (stored) {
      const p = JSON.parse(stored);
      if (p && p.owner) {
        // Always fall back to MY_SYSTEM arrays so agents/departments never disappear
        if (!p.agents      || !p.agents.length)      p.agents      = base.agents      || [];
        if (!p.departments || !p.departments.length)  p.departments = base.departments || [];
        return p;
      }
    }
  } catch (e) { /* ignore */ }
  return base;
}

function saveSrc(obj) {
  try {
    localStorage.setItem('sistema_starter_data', JSON.stringify(obj));
  } catch (e) { /* ignore */ }
}

function buildDeptOpts(depts, selectedId) {
  return (depts || []).map(d =>
    `<option value="${escHtml(d.id)}"${d.id === selectedId ? ' selected' : ''}>${escHtml(d.name)}</option>`
  ).join('');
}

function buildSettingsPanel() {
  const panel = $('settings');
  if (!panel) return;

  const src   = loadSrc();
  const depts = src.departments || [];

  const deptRows = depts.map((d, i) =>
    `<div class="sf-dept-row">` +
      `<input class="sf-input sf-dept-name" data-i="${i}" value="${escHtml(d.name)}" placeholder="Название отдела">` +
      `<button class="sf-btn sf-btn-warn sf-dept-del" data-i="${i}">✕</button>` +
    `</div>`
  ).join('');

  const agentRows = (src.agents || []).map((a, i) =>
    `<div class="sf-agent-row">` +
      `<input class="sf-input sf-ag-name" data-i="${i}" placeholder="Имя" value="${escHtml(a.name || '')}">` +
      `<select class="sf-select sf-ag-dept" data-i="${i}" title="Отдел">${buildDeptOpts(depts, a.department || '')}</select>` +
      `<select class="sf-select sf-ag-status" data-i="${i}">` +
        ['работает','ждёт','застрял','спит'].map(s =>
          `<option${a.status === s ? ' selected' : ''}>${s}</option>`
        ).join('') +
      `</select>` +
      `<button class="sf-btn sf-btn-warn sf-ag-del" data-i="${i}" title="Удалить агента">✕</button>` +
    `</div>`
  ).join('');

  panel.innerHTML =
    `<div class="settings-header">` +
      `<span>Настроить систему</span>` +
      `<button class="settings-close" id="sf-close">✕</button>` +
    `</div>` +
    `<div class="settings-body">` +
      `<label class="sf-label">Имя владельца<input id="sf-owner" class="sf-input" value="${escHtml(src.owner || '')}"></label>` +
      `<label class="sf-label">Компания<input id="sf-company" class="sf-input" value="${escHtml(src.company || '')}"></label>` +
      `<div class="sf-section">Отделы</div>` +
      `<div id="sf-depts">${deptRows}</div>` +
      `<button id="sf-add-dept" class="sf-btn">+ Добавить отдел</button>` +
      `<div class="sf-section">Агенты</div>` +
      `<div id="sf-agents">${agentRows}</div>` +
      `<button id="sf-add-agent" class="sf-btn">+ Добавить агента</button>` +
      `<div class="sf-actions">` +
        `<button id="sf-save" class="sf-btn sf-btn-primary">Сохранить</button>` +
        `<button id="sf-export" class="sf-btn">Экспорт</button>` +
        `<button id="sf-import-btn" class="sf-btn">Импорт</button>` +
        `<input id="sf-import" type="file" accept=".js" style="display:none">` +
        `<button id="sf-reset" class="sf-btn sf-btn-warn">Сброс</button>` +
      `</div>` +
      `<div id="sf-msg" class="sf-msg"></div>` +
    `</div>`;

  $('sf-close').onclick = () => panel.classList.remove('visible');

  // Удаление отдела
  panel.querySelectorAll('.sf-dept-del').forEach(btn => {
    btn.onclick = () => {
      const s = loadSrc();
      s.departments.splice(+btn.dataset.i, 1);
      saveSrc(s);
      buildSettingsPanel();
    };
  });

  // Добавление отдела
  $('sf-add-dept').onclick = () => {
    const s  = loadSrc();
    const id = 'dept' + Date.now();
    (s.departments = s.departments || []).push({ id, name: 'Новый отдел', what: '' });
    saveSrc(s);
    buildSettingsPanel();
  };

  // Удаление агента
  panel.querySelectorAll('.sf-ag-del').forEach(btn => {
    btn.onclick = () => {
      const s = loadSrc();
      s.agents.splice(+btn.dataset.i, 1);
      saveSrc(s);
      buildSettingsPanel();
    };
  });

  // Добавление агента
  $('sf-add-agent').onclick = () => {
    const s = loadSrc();
    const firstDeptId = ((s.departments || [])[0] || {}).id || '';
    (s.agents = s.agents || []).push({
      name: 'Новый агент', department: firstDeptId,
      what: '', status: 'спит', done_today: 0,
    });
    saveSrc(s);
    buildSettingsPanel();
  };

  // Сохранить
  $('sf-save').onclick = () => {
    const s = loadSrc();
    const ownerVal   = $('sf-owner').value.trim();
    const companyVal = $('sf-company').value.trim();
    if (ownerVal)   s.owner   = ownerVal;
    if (companyVal) s.company = companyVal;

    panel.querySelectorAll('.sf-dept-name').forEach((inp, i) => {
      if (s.departments && s.departments[i]) {
        const v = inp.value.trim();
        if (v) s.departments[i].name = v;
      }
    });

    panel.querySelectorAll('.sf-agent-row').forEach((row, i) => {
      if (!s.agents || !s.agents[i]) return;
      const name = row.querySelector('.sf-ag-name').value.trim();
      if (name) s.agents[i].name = name;
      s.agents[i].department = row.querySelector('.sf-ag-dept').value;
      s.agents[i].status     = row.querySelector('.sf-ag-status').value;
    });

    saveSrc(s);
    _sfMsg('✓ Сохранено. Перезагрузите страницу для применения.', '#00e5ff');
  };

  // Экспорт
  $('sf-export').onclick = () => {
    const data = loadSrc();
    const js   = 'window.MY_SYSTEM = ' + JSON.stringify(data, null, 2) + ';\n';
    const a    = document.createElement('a');
    a.href     = URL.createObjectURL(new Blob([js], { type: 'text/javascript' }));
    a.download = 'my-system.js';
    a.click();
  };

  // Импорт
  $('sf-import-btn').onclick = () => $('sf-import').click();
  $('sf-import').onchange = e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      try {
        const tmpWin = {};
        const fn  = new Function('window', ev.target.result + '; return window.MY_SYSTEM;');
        const obj = fn(tmpWin) || tmpWin.MY_SYSTEM;
        if (!obj || !obj.owner) throw new Error('Файл не содержит корректный MY_SYSTEM');
        saveSrc(obj);
        _sfMsg('✓ Импортировано. Перезагрузите страницу.', '#00e5ff');
      } catch (err) {
        _sfMsg('Ошибка импорта: ' + err.message, '#ff4466');
      }
    };
    reader.readAsText(file);
  };

  // Сброс
  $('sf-reset').onclick = () => {
    if (!confirm('Сбросить к примеру? Текущие настройки будут удалены.')) return;
    localStorage.removeItem('sistema_starter_data');
    location.reload();
  };
}

function _sfMsg(text, color) {
  const el = $('sf-msg');
  if (!el) return;
  el.textContent = text;
  el.style.color = color || '#aaccee';
}

buildSettingsPanel();

/* ── мобильная лента событий (bottom sheet) ──────────────────────────────── */
{
  const sheet   = $('feed-sheet');
  const btnFeed = $('btn-feed');
  if (sheet && D.events && D.events.length) {
    sheet.innerHTML =
      `<div class="feed-sheet-header">` +
        `<span>Лента событий</span>` +
        `<button class="feed-sheet-close" id="feed-sheet-close">✕</button>` +
      `</div>` +
      D.events.slice(0, 7).map(ev =>
        `<div class="ev-item">` +
          `<span class="ev-ago">${formatAgo(ev.tms)}</span>` +
          `<span class="ev-text">${escHtml(ev.label)}</span>` +
        `</div>`
      ).join('');
    $('feed-sheet-close').addEventListener('click', e => {
      e.stopPropagation();
      sheet.classList.remove('open');
    });
  }
  if (btnFeed) {
    btnFeed.addEventListener('click', () => sheet && sheet.classList.toggle('open'));
  }
}

/* ── авто-старт кино ─────────────────────────────────────────────────────── */
if (CINEMA.an) setTimeout(startCinema, 2800);

/* ── ресайз ──────────────────────────────────────────────────────────────── */
window.addEventListener('resize', () => {
  const w = W(), h = H();
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
  bloomPass.resolution.set(w, h);
  _labelsMeasured = false; // re-measure on resize
});

/* ── анимационный цикл ───────────────────────────────────────────────────── */
let _t = 0;

function animate() {
  requestAnimationFrame(animate);
  _t += 0.008;

  // Вращение орбитальных групп
  orbitGroups.forEach(og => { og.grp.rotation.y += og.speed * 0.01; });

  // Маяки решений — обращение и пульсация гало
  decBeacons.forEach((g, di) => {
    g.userData.angle += 0.0035 + di * 0.0008;
    const a  = g.userData.angle;
    const py = Math.sin(_t * 1.8 + di * 1.2) * 0.3;
    g.position.set(8.5 * Math.cos(a), py, 8.5 * Math.sin(a));
    // Вращение верхушки через дочерний узел
    const tip = g.children.find(c => c.geometry && c.geometry.type === 'SphereGeometry');
    if (tip) tip.rotation.y += 0.02;
  });

  // Вращение короны ядра
  coronaRings.forEach((m, i) => {
    m.rotation.x += 0.003 + i * 0.001;
    m.rotation.z += 0.002 + i * 0.0005;
  });

  // Пульсация гало ядра
  if (coreHalo) {
    const pulse = 1 + Math.sin(_t * 2.1) * 0.06;
    coreHalo.scale.setScalar(4.6 * pulse);
  }

  // Плавный перелёт камеры
  if (camTween.active) {
    camTween.elapsed += 16;
    const raw   = Math.min(camTween.elapsed / camTween.duration, 1);
    const eased = 1 - Math.pow(1 - raw, 3);
    camera.position.lerpVectors(camTween.fromPos, camTween.toPos, eased);
    camera.lookAt(0, 0, 0);
    if (raw >= 1) {
      camTween.active = false;
      if (camTween.cb) { camTween.cb(); camTween.cb = null; }
    }
  }

  controls.update();
  updateLabels();
  composer.render();
}

animate();
