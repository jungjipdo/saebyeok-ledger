// Procedural Busan + Solana sculpture kit: Solana 3-bar logo, dawn ring, 부캉이 (Bukang-i shark),
// 3-ring limit gate, 광안대교 (Gwangan bridge) and the field phone terminal.
// One kit per engine: geometries and materials are created lazily and shared by every
// instance (island, hero, info block, milestones), so the scene stays lean. Everything is
// animated with group transforms only — no per-frame vertex work.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { glassMaterial, type Engine } from "./core";

export const SOLANA_TOP = 0x14f195;
export const SOLANA_MID = 0x38bdf8;
export const SOLANA_BOTTOM = 0x9945ff;
export const SHARK_BLUE = 0x4bb4f5;
export const SHARK_BELLY = 0xf4f9ff;
export const CORAL = 0xff5b4a;

type MatKey =
  | "solTop" | "solMid" | "solBottom" | "sharkBody" | "sharkBelly" | "eye" | "white" | "gill"
  | "silver" | "skyAccent" | "ice" | "violet" | "coral" | "coralHalo" | "dawn" | "dawnHalo" | "phone";

interface Kit {
  geo: Map<string, THREE.BufferGeometry>;
  mat: Map<MatKey, THREE.Material>;
}

const kits = new WeakMap<Engine, Kit>();

function kit(E: Engine): Kit {
  let k = kits.get(E);
  if (!k) {
    k = { geo: new Map(), mat: new Map() };
    kits.set(E, k);
  }
  return k;
}

function geo(E: Engine, key: string, make: () => THREE.BufferGeometry) {
  const k = kit(E);
  let g = k.geo.get(key);
  if (!g) {
    g = make();
    k.geo.set(key, g);
  }
  return g;
}

function physical(E: Engine, p: THREE.MeshPhysicalMaterialParameters) {
  return new THREE.MeshPhysicalMaterial({ envMap: E.S.hdri, envMapIntensity: 1.5, ...p });
}

function mat(E: Engine, key: MatKey): THREE.Material {
  const k = kit(E);
  let m = k.mat.get(key);
  if (m) return m;
  const solana = (color: number) =>
    physical(E, { color, metalness: 0.55, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08, emissive: color, emissiveIntensity: 0.16, envMapIntensity: 1.7 });
  const glow = (color: number, opacity?: number) =>
    opacity == null
      ? new THREE.MeshBasicMaterial({ color, toneMapped: false })
      : new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  switch (key) {
    case "solTop": m = solana(SOLANA_TOP); break;
    case "solMid": m = solana(SOLANA_MID); break;
    case "solBottom": m = solana(SOLANA_BOTTOM); break;
    case "sharkBody": m = physical(E, { color: SHARK_BLUE, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.12, sheen: 0.4, sheenColor: new THREE.Color(0xbfe6ff), envMapIntensity: 1.2 }); break;
    case "sharkBelly": m = physical(E, { color: SHARK_BELLY, roughness: 0.42, clearcoat: 0.6, envMapIntensity: 1.1 }); break;
    case "eye": m = physical(E, { color: 0x0b1328, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 2 }); break;
    case "white": m = glow(0xffffff); break;
    case "gill": m = new THREE.MeshBasicMaterial({ color: 0x1e6fa8 }); break;
    case "silver": m = physical(E, { color: 0xece9e1, metalness: 0.85, roughness: 0.28, clearcoat: 0.5, envMapIntensity: 1.7 }); break;
    case "skyAccent": m = glow(0x7dd3fc); break;
    case "ice": m = physical(E, { color: 0xa5d8ff, metalness: 0.8, roughness: 0.2, clearcoat: 1, envMapIntensity: 1.8 }); break;
    case "violet": m = physical(E, { color: 0x8b5cf6, metalness: 0.7, roughness: 0.22, clearcoat: 1, emissive: 0x8b5cf6, emissiveIntensity: 0.12 }); break;
    case "coral": m = glow(CORAL); break;
    case "coralHalo": m = glow(0xff8a7a, 0.28); break;
    case "dawn": m = glow(0xfdba74); break;
    case "dawnHalo": m = glow(0xfb923c, 0.26); break;
    case "phone": m = physical(E, { color: 0x1b2440, metalness: 0.7, roughness: 0.26, clearcoat: 1, envMapIntensity: 1.5 }); break;
  }
  k.mat.set(key, m!);
  return m!;
}

const glass = (E: Engine) => E.S.glass ?? glassMaterial(E.S.hdri);

/* --------------------------------------------------------------- Solana */

const BAR_W = 2.0;
const BAR_H = 0.42;
const BAR_GAP = 0.2;
const BAR_SLANT = 0.36;

function barGeometry(dir: 1 | -1) {
  const half = BAR_W / 2;
  const s = new THREE.Shape();
  if (dir === 1) {
    s.moveTo(-half, 0);
    s.lineTo(half - BAR_SLANT, 0);
    s.lineTo(half, BAR_H);
    s.lineTo(-half + BAR_SLANT, BAR_H);
  } else {
    s.moveTo(-half + BAR_SLANT, 0);
    s.lineTo(half, 0);
    s.lineTo(half - BAR_SLANT, BAR_H);
    s.lineTo(-half, BAR_H);
  }
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.035, bevelSegments: 2, curveSegments: 1 });
  g.translate(0, -BAR_H / 2, -0.07);
  return g;
}

/** Solana 3-bar parallelogram logo (~2.1 × 1.7 units). `glassy` uses the shared glass. */
export function solanaLogo(E: Engine, glassy = false) {
  const g = new THREE.Group();
  const up = geo(E, "solBar+", () => barGeometry(1));
  const down = geo(E, "solBar-", () => barGeometry(-1));
  const rows: [THREE.BufferGeometry, MatKey, number][] = [
    [up, "solTop", BAR_H + BAR_GAP],
    [down, "solMid", 0],
    [up, "solBottom", -(BAR_H + BAR_GAP)],
  ];
  for (const [geometry, key, y] of rows) {
    const bar = new THREE.Mesh(geometry, glassy ? glass(E) : mat(E, key));
    bar.position.y = y;
    g.add(bar);
  }
  return g;
}

/** Thin glowing dawn horizon ring with a soft additive halo. */
export function dawnRing(E: Engine, radius = 1.2) {
  const g = new THREE.Group();
  const core = new THREE.Mesh(geo(E, `dawn${radius}`, () => new THREE.TorusGeometry(radius, 0.024, 10, 72)), mat(E, "dawn"));
  const halo = new THREE.Mesh(geo(E, `dawnHalo${radius}`, () => new THREE.TorusGeometry(radius, 0.08, 10, 72)), mat(E, "dawnHalo"));
  g.add(core, halo);
  return g;
}

/* ---------------------------------------------------------- 부캉이 shark */

function finGeometry() {
  const s = new THREE.Shape();
  s.moveTo(0.36, 0);
  s.quadraticCurveTo(0.08, 0.5, -0.3, 0.78);
  s.quadraticCurveTo(-0.16, 0.34, -0.4, 0);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2, curveSegments: 10 });
  g.translate(0, 0, -0.04);
  return g;
}

function tailGeometry() {
  const s = new THREE.Shape();
  s.moveTo(0.05, 0);
  s.quadraticCurveTo(-0.28, 0.32, -0.62, 0.86);
  s.quadraticCurveTo(-0.44, 0.3, -0.5, 0.02);
  s.quadraticCurveTo(-0.42, -0.24, -0.56, -0.62);
  s.quadraticCurveTo(-0.24, -0.3, 0.05, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2, curveSegments: 10 });
  g.translate(0, 0, -0.04);
  return g;
}

export interface Shark {
  group: THREE.Group;
  tail: THREE.Group;
}

/** Cute stylised 부캉이: plump sky-blue body (head toward +x), cream belly, fins, wagging tail. */
export function bukangi(E: Engine): Shark {
  const g = new THREE.Group();
  const sphere = geo(E, "sharkSphere", () => new THREE.SphereGeometry(1, 32, 20));
  const body = new THREE.Mesh(sphere, mat(E, "sharkBody"));
  body.scale.set(1.55, 0.95, 0.95);
  const belly = new THREE.Mesh(sphere, mat(E, "sharkBelly"));
  belly.scale.set(1.38, 0.66, 0.84);
  belly.position.set(0.08, -0.3, 0);
  g.add(body, belly);

  const fin = geo(E, "sharkFin", finGeometry);
  const dorsal = new THREE.Mesh(fin, mat(E, "sharkBody"));
  dorsal.position.set(-0.1, 0.8, 0);
  g.add(dorsal);
  for (const side of [1, -1]) {
    const pect = new THREE.Mesh(fin, mat(E, "sharkBody"));
    pect.scale.setScalar(0.62);
    pect.position.set(0.35, -0.45, side * 0.74);
    pect.rotation.set(side * 1.15, 0, -0.5);
    g.add(pect);
  }

  const tail = new THREE.Group();
  tail.position.set(-1.42, 0.06, 0);
  tail.add(new THREE.Mesh(geo(E, "sharkTail", tailGeometry), mat(E, "sharkBody")));
  g.add(tail);

  const eyeGeo = geo(E, "sharkEye", () => new THREE.SphereGeometry(0.13, 16, 12));
  const glintGeo = geo(E, "sharkGlint", () => new THREE.SphereGeometry(0.04, 10, 8));
  const gillGeo = geo(E, "sharkGill", () => new THREE.BoxGeometry(0.035, 0.34, 0.02));
  for (const side of [1, -1]) {
    const eye = new THREE.Mesh(eyeGeo, mat(E, "eye"));
    eye.position.set(1.02, 0.24, side * 0.55);
    const glint = new THREE.Mesh(glintGeo, mat(E, "white"));
    glint.position.set(1.1, 0.3, side * 0.62);
    g.add(eye, glint);
    for (let i = 0; i < 3; i += 1) {
      const x = 0.52 + i * 0.13;
      const gill = new THREE.Mesh(gillGeo, mat(E, "gill"));
      const zr = Math.sqrt(Math.max(0, 1 - (x / 1.55) ** 2)) * 0.95;
      gill.position.set(x, -0.02, side * (zr + 0.005));
      gill.rotation.set(0, side * -0.35, 0.18);
      g.add(gill);
    }
  }

  // small smile arc on the nose
  const arc = Math.PI * 0.62;
  const smile = new THREE.Mesh(geo(E, "sharkSmile", () => new THREE.TorusGeometry(0.2, 0.022, 8, 24, arc)), mat(E, "eye"));
  smile.rotation.z = -Math.PI / 2 - arc / 2;
  const smileHolder = new THREE.Group();
  smileHolder.add(smile);
  smileHolder.rotation.y = Math.PI / 2;
  smileHolder.position.set(1.47, -0.02, 0);
  g.add(smileHolder);

  return { group: g, tail };
}

/* ------------------------------------------------------- 3-ring limit gate */

export interface Gate {
  group: THREE.Group;
  rings: THREE.Object3D[];
  core: THREE.Group;
}

/** Solana core inside three tilted limit rings: market (ice), group (violet), stop barrier (coral). */
export function limitGate(E: Engine): Gate {
  const g = new THREE.Group();
  const core = solanaLogo(E);
  core.scale.setScalar(0.42);
  g.add(core);
  const ice = new THREE.Mesh(geo(E, "gateIce", () => new THREE.TorusGeometry(0.95, 0.045, 12, 72)), mat(E, "ice"));
  ice.rotation.set(Math.PI / 2 - 0.35, 0, 0.2);
  const violet = new THREE.Mesh(geo(E, "gateViolet", () => new THREE.TorusGeometry(1.15, 0.045, 12, 72)), mat(E, "violet"));
  violet.rotation.set(0.4, Math.PI / 2 - 0.3, 0);
  const stop = new THREE.Group();
  stop.add(
    new THREE.Mesh(geo(E, "gateStop", () => new THREE.TorusGeometry(1.36, 0.02, 10, 72)), mat(E, "coral")),
    new THREE.Mesh(geo(E, "gateStopHalo", () => new THREE.TorusGeometry(1.36, 0.075, 10, 72)), mat(E, "coralHalo")),
  );
  stop.rotation.set(Math.PI / 2 + 0.25, 0.15, 0);
  g.add(ice, violet, stop);
  return { group: g, rings: [ice, violet, stop], core };
}

/* ------------------------------------------------------- 광안대교 bridge */

/** Gwangan suspension bridge: twin H towers, catenary cables, suspenders, double deck (span 3.8). */
export function gwanganBridge(E: Engine, mini = false) {
  const g = new THREE.Group();
  const span = 3.8;
  const towerX = 0.95;
  const towerH = 1.55;
  const deckY = 0.34;
  const zs = [0.2, -0.2];
  const silver = mat(E, "silver");

  const deck = geo(E, "bridgeDeck", () => new THREE.BoxGeometry(span, 0.05, 0.46));
  const upper = new THREE.Mesh(deck, silver);
  upper.position.y = deckY;
  const lower = new THREE.Mesh(deck, silver);
  lower.position.y = deckY - 0.17;
  lower.scale.set(0.96, 1, 0.86);
  g.add(upper, lower);
  if (!mini) {
    const rail = geo(E, "bridgeRail", () => new THREE.BoxGeometry(span, 0.018, 0.018));
    for (const z of [0.235, -0.235]) {
      const r = new THREE.Mesh(rail, mat(E, "skyAccent"));
      r.position.set(0, deckY + 0.035, z);
      g.add(r);
    }
  }

  const leg = geo(E, "bridgeLeg", () => new THREE.BoxGeometry(0.075, towerH, 0.075));
  const beam = geo(E, "bridgeBeam", () => new THREE.BoxGeometry(0.075, 0.06, 0.48));
  for (const tx of [-towerX, towerX]) {
    for (const z of zs) {
      const l = new THREE.Mesh(leg, silver);
      l.position.set(tx, towerH / 2, z);
      g.add(l);
    }
    for (const by of [deckY + 0.2, towerH * 0.68, towerH - 0.05]) {
      const b = new THREE.Mesh(beam, silver);
      b.position.set(tx, by, 0);
      g.add(b);
    }
  }

  const cableY = (x: number) => {
    const ax = Math.abs(x);
    if (ax <= towerX) return deckY + 0.12 + (towerH - deckY - 0.12) * (ax / towerX) ** 2;
    const t = (ax - towerX) / (span / 2 - towerX);
    return towerH + (deckY + 0.02 - towerH) * Math.sqrt(t);
  };
  const cableGeo = geo(E, mini ? "bridgeCableMini" : "bridgeCable", () => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 24; i += 1) {
      const x = -span / 2 + (span * i) / 24;
      pts.push(new THREE.Vector3(x, cableY(x), 0));
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), mini ? 32 : 64, 0.015, 6, false);
  });
  for (const z of zs) {
    const c = new THREE.Mesh(cableGeo, silver);
    c.position.z = z;
    g.add(c);
  }

  const step = mini ? 0.32 : 0.16;
  const xs: number[] = [];
  for (let x = -span / 2 + 0.2; x <= span / 2 - 0.2 + 1e-6; x += step) {
    if (Math.abs(Math.abs(x) - towerX) > 0.06) xs.push(x);
  }
  const rodGeo = geo(E, "bridgeRod", () => new THREE.CylinderGeometry(0.006, 0.006, 1, 4));
  const rods = new THREE.InstancedMesh(rodGeo, silver, xs.length * zs.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  let i = 0;
  for (const x of xs) {
    for (const z of zs) {
      const top = cableY(x);
      const h = Math.max(0.02, top - deckY);
      m.compose(new THREE.Vector3(x, deckY + h / 2, z), q, new THREE.Vector3(1, h, 1));
      rods.setMatrixAt(i, m);
      i += 1;
    }
  }
  rods.instanceMatrix.needsUpdate = true;
  g.add(rods);
  return g;
}

/* ------------------------------------------------------ field phone */

/** Tilted mobile terminal card; the screen texture is drawn once by the caller. */
export function phoneCard(E: Engine, screen: THREE.Texture) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(geo(E, "phoneBody", () => new RoundedBoxGeometry(0.96, 1.86, 0.09, 4, 0.07)), mat(E, "phone"));
  const face = new THREE.Mesh(
    geo(E, "phoneFace", () => new THREE.PlaneGeometry(0.84, 1.68)),
    new THREE.MeshBasicMaterial({ map: screen, toneMapped: false }),
  );
  face.position.z = 0.048;
  g.add(body, face);
  return g;
}

/* ------------------------------------------------------ small props */

/** Lean glass prop: rounded tile (QR / vault). */
export function glassTile(E: Engine, w = 0.6, h = 0.6, d = 0.18) {
  return new THREE.Mesh(geo(E, `tile${w}x${h}x${d}`, () => new RoundedBoxGeometry(w, h, d, 4, 0.06)), glass(E));
}

/** Coral stop bar. */
export function stopBar(E: Engine) {
  return new THREE.Mesh(geo(E, "stopBar", () => new RoundedBoxGeometry(1.1, 0.2, 0.2, 4, 0.07)), mat(E, "coral"));
}

/** Little glass lighthouse (Busan harbour beacon). */
export function lighthouse(E: Engine) {
  const g = new THREE.Group();
  const tower = new THREE.Mesh(geo(E, "lhTower", () => new THREE.CylinderGeometry(0.16, 0.22, 0.9, 24)), glass(E));
  const cap = new THREE.Mesh(geo(E, "lhCap", () => new THREE.ConeGeometry(0.21, 0.24, 24)), mat(E, "coral"));
  cap.position.y = 0.57;
  const lamp = new THREE.Mesh(geo(E, "lhLamp", () => new THREE.SphereGeometry(0.08, 12, 10)), mat(E, "dawn"));
  lamp.position.y = 0.42;
  g.add(tower, lamp, cap);
  return g;
}

/** Thin glass bar used by the sparse milestone scatter. */
export function glassBar(E: Engine) {
  return new THREE.Mesh(geo(E, "scatterBar", () => new RoundedBoxGeometry(0.5, 0.1, 0.1, 2, 0.04)), glass(E));
}
