// The four case "islands" the camera flies past. Each is a group whose children are, in order:
// [headline, hero sculpture, glass platform ring, prop A, prop B] — the same order the original
// flyAway() relies on. Transforms are copied from homeOrcadCase / homeMiddleCase /
// homeSpaceCase / homeBunnyCase; the GLB models are replaced by procedural sculptures.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { gsap } from "./gsap";
import { at, deg, sp, wide } from "./lib";
import { titleMaterial, topLeftPlane, type Engine } from "./core";
import { makeChartTexture, makeWordTexture } from "./textures";

export type CaseId = "auction" | "blocked" | "waterfall" | "terminal";

const forever = (target: object, vars: gsap.TweenVars) => gsap.to(target, { repeat: -1, ...vars });
const spinY = (target: THREE.Euler, turns: number, duration: number) =>
  forever(target, { y: `+=${2 * Math.PI * turns}`, duration, ease: "none" });
const bobY = (target: THREE.Vector3, amount: number, duration: number) =>
  forever(target, { y: target.y + amount, duration, yoyo: true, ease: "sine.inOut" });

/** Faceted (flat-normal) copy of a geometry. */
function facet(geo: THREE.BufferGeometry) {
  const out = geo.index ? geo.toNonIndexed() : geo.clone();
  geo.dispose();
  out.computeVertexNormals();
  return out;
}

function physical(E: Engine, p: THREE.MeshPhysicalMaterialParameters) {
  return new THREE.MeshPhysicalMaterial({ envMap: E.S.hdri, ...p });
}

/** Glass "Platform-O" ring lying flat under each sculpture. */
function addPlatform(E: Engine, group: THREE.Group, { y, scale, rotZ }: { y: number; scale: number; rotZ: number }) {
  const s = scale / 0.6;
  const p = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.2, 40, 160), E.S.glass2 ?? undefined);
  p.position.y = y;
  p.scale.set(s, s, s * 0.9);
  p.rotation.x = deg(90);
  p.rotation.y = deg(0);
  p.rotation.z = rotZ;
  group.add(p);
  return p;
}

function addTitle(E: Engine, group: THREE.Group, word: string, height: number) {
  const tex = E.canvasTex(makeWordTexture(word));
  const width = height * tex.aspect;
  const mesh = new THREE.Mesh(topLeftPlane(width, height), titleMaterial(tex.texture));
  group.add(mesh);
  return mesh;
}

/** "View project" exit: the first child and the next four fly off with back.in easing. */
function flyAway(E: Engine, group: THREE.Group, dz: number) {
  E.gs(() => {
    const first = group.children[0];
    if (first) {
      gsap.to(first.position, { x: first.position.x + 10, z: first.position.z + dz, duration: 1.5, ease: "back.in(1.2)" });
    }
    const rest = [1, 2, 3, 4].map((i) => group.children[i]?.position).filter(Boolean) as THREE.Vector3[];
    gsap.to(rest, {
      ease: "back.in(1.2)",
      duration: 1.5,
      delay: 0.1,
      stagger: 0.03,
      x: (_i: number, t: THREE.Vector3) => t.x + 10,
      z: (_i: number, t: THREE.Vector3) => t.z + dz,
    });
  });
}

/* ---------- 1. AUCTION — wave core + concentric credit rings ---------- */
function auctionCase(E: Engine, groups: Map<CaseId, THREE.Group>) {
  const scene = E.S.scene!;
  const group = new THREE.Group();
  const s = wide() ? 2.1 : 1.0;
  const title = addTitle(E, group, sceneWord(E, "auction", "AUCTION"), s);
  title.rotation.set(-0.14367943081447843, -0.33570464463124655, -0.047625352784444464);
  title.position.set(wide() ? -3.3 : -1.25, wide() ? 1.47 : 1.3, wide() ? -4.7 : -3);

  const hero = new THREE.Group();
  const coreGeo = new THREE.SphereGeometry(0.5, 96, 64);
  const base = Float32Array.from(coreGeo.attributes.position.array as Float32Array);
  const core = new THREE.Mesh(
    coreGeo,
    physical(E, {
      color: 0x6a52ff,
      transmission: 0.9,
      roughness: 0.12,
      thickness: 0.9,
      ior: 1.45,
      attenuationColor: new THREE.Color(0x5b3fe6),
      attenuationDistance: 0.9,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
      iridescence: 0.55,
      iridescenceIOR: 1.3,
      envMapIntensity: 1.6,
    }),
  );
  hero.add(core);
  const ringColors = [0x3d2fd8, 0x5b46ee, 0x7d5cf5, 0x9c7cff];
  const rings = ringColors.map((c, i) => {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.78 + i * 0.2, 0.045 - i * 0.005, 24, 200),
      physical(E, { color: c, metalness: 0.25, roughness: 0.18, transmission: 0.55, thickness: 0.3, clearcoat: 1, envMapIntensity: 2 }),
    );
    ring.rotation.x = deg(90);
    hero.add(ring);
    return ring;
  });
  hero.scale.setScalar(0.95);
  hero.position.set(0, 0.45, 0);
  hero.rotation.set(deg(16), 0, deg(-12));
  group.add(hero);
  addPlatform(E, group, { y: -1, scale: 0.6, rotZ: deg(0) });

  const gate = new THREE.Mesh(facet(new THREE.CylinderGeometry(0.42, 0.42, 0.95, 3, 1)), E.S.glass ?? undefined);
  gate.position.set(3.8, 0.38676077316535007, -0.6);
  gate.rotation.set(-0.2681525480414097, 0.030936842054125738, -0.20632926978184368);
  const orbit = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.12, 32, 120), E.S.glass ?? undefined);
  orbit.position.set(-3, 0.6, 0.5);
  orbit.rotation.set(deg(64), deg(10), 0);
  group.add(gate, orbit);

  E.gs(() => {
    spinY(hero.rotation, 1, 30);
    rings.forEach((ring, i) => {
      forever(ring.scale, { x: 1.07, y: 1.07, z: 1.07, duration: 2.4, yoyo: true, ease: "sine.inOut", delay: i * 0.3 });
      forever(ring.position, { y: 0.09, duration: 2.4, yoyo: true, ease: "sine.inOut", delay: i * 0.3 });
    });
    forever(orbit.rotation, { z: `+=${Math.PI * 2}`, duration: 30, ease: "none" });
    bobY(gate.position, 0.2, 4);
  });

  // breathing wave on the core (CPU displacement, only while the island is in range)
  const pos = coreGeo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  E.onFrame((_d, t) => {
    if (window.scrollY > sp(480)) return;
    for (let i = 0; i < pos.count; i += 1) {
      v.set(base[i * 3], base[i * 3 + 1], base[i * 3 + 2]);
      n.copy(v).normalize();
      const w = Math.sin(n.y * 6 + t * 1.6) * 0.045 + Math.sin(n.x * 5 - t * 1.1) * Math.cos(n.z * 5 + t * 0.9) * 0.035;
      v.addScaledVector(n, w);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    pos.needsUpdate = true;
    coreGeo.computeVertexNormals();
  });

  group.position.set(3.1, 1.6, 14);
  scene.add(group);
  groups.set("auction", group);
}

/* ---------- 2. BLOCKED — gyroscope sphere with a split-limit barrier ---------- */
function blockedCase(E: Engine, groups: Map<CaseId, THREE.Group>) {
  const scene = E.S.scene!;
  const group = new THREE.Group();
  const s = wide() ? 1.7 : 0.75;
  const title = addTitle(E, group, sceneWord(E, "blocked", "BLOCKED"), s);
  title.rotation.set(-0.2341144558583839, -0.6486472821282028, -0.14308789826248944);
  title.position.set(wide() ? -1.83 : -0.25, wide() ? 1.473082388559254 : 1.3, wide() ? -4.7 : -3);

  const ball = new THREE.Group();
  const charcoal = physical(E, { color: 0x2b2833, metalness: 1, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.2, envMap: E.S.hdri, envMapIntensity: 2.5 });
  const coral = physical(E, { color: 0xed544d, metalness: 0.6, roughness: 0.28, clearcoat: 1, envMapIntensity: 2 });
  const silver = physical(E, { color: 0xc9cfe0, metalness: 1, roughness: 0.18, envMapIntensity: 2.2 });
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.55, 64, 48), charcoal);
  ball.add(sphere);
  const gimbals = [
    { r: 0.8, m: coral, rot: [deg(90), 0, 0] },
    { r: 0.93, m: charcoal, rot: [0, deg(90), 0] },
    { r: 1.06, m: silver, rot: [deg(45), deg(45), 0] },
  ].map(({ r, m, rot }) => {
    const g = new THREE.Mesh(new THREE.TorusGeometry(r, 0.05, 24, 180), m);
    g.rotation.set(rot[0], rot[1], rot[2]);
    ball.add(g);
    return g;
  });
  // split-limit barrier: two glowing coral arcs with a gap, plus a soft halo
  const barrier = new THREE.Group();
  const glow = new THREE.MeshBasicMaterial({ color: 0xed544d, toneMapped: false });
  const halo = new THREE.MeshBasicMaterial({ color: 0xff7a70, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  for (const k of [0, 1]) {
    const arc = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.018, 12, 160, Math.PI * 0.9), glow);
    arc.rotation.z = k * Math.PI + Math.PI * 0.05;
    const arcHalo = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.07, 12, 160, Math.PI * 0.9), halo);
    arcHalo.rotation.z = arc.rotation.z;
    barrier.add(arc, arcHalo);
  }
  barrier.rotation.x = deg(90);
  ball.add(barrier);
  ball.position.set(0, 0.8, 0);
  ball.rotation.y = deg(-20);
  group.add(ball);
  addPlatform(E, group, { y: -0.03, scale: 0.6, rotZ: deg(22) });

  const octa = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), E.S.glass ?? undefined);
  octa.position.set(-0.7502921512578862, 1.5441261362518603, -3.2612111150880527);
  octa.rotation.set(-0.12242068161801262, -0.3458100628227039, -0.15408801727928087);
  const bar = new THREE.Mesh(new RoundedBoxGeometry(1.15, 0.24, 0.24, 4, 0.08), E.S.glass ?? undefined);
  bar.position.set(2.5, 0.8841517416916815, 1.146540339260362);
  bar.rotation.set(-0.2124115806354755, -0.928414871018741, -0.18451565978168002);
  group.add(octa, bar);

  E.gs(() => {
    gsap.fromTo(ball.position, { y: 0.8 }, { y: 1, duration: 4, repeat: -1, yoyo: true, ease: "sine.inOut" });
    gsap.to(ball.rotation, { y: deg(340), repeat: -1, duration: 30, ease: "none" });
    gimbals.forEach((g, i) => forever(g.rotation, { [i === 1 ? "x" : "y"]: `+=${Math.PI * 2}`, duration: 9 + i * 4, ease: "none" }));
    forever(barrier.rotation, { z: `-=${Math.PI * 2}`, duration: 14, ease: "none" });
    forever(halo, { opacity: 0.45, duration: 1.6, yoyo: true, ease: "sine.inOut" });
    bobY(bar.position, 0.3, 8);
    spinY(octa.rotation, 1, 30);
  });

  group.position.set(7, 7, 7.1);
  scene.add(group);
  groups.set("blocked", group);
}

/* ---------- 3. WATERFALL — senior / mezzanine / junior glass tranche slabs ---------- */
function waterfallCase(E: Engine, groups: Map<CaseId, THREE.Group>) {
  const scene = E.S.scene!;
  const group = new THREE.Group();
  const s = wide() ? 1.7 : 1.1;
  const title = addTitle(E, group, sceneWord(E, "waterfall", "WATERFALL"), s);
  title.rotation.set(-0.15507368665806281, -0.8234210472180951, -0.11416476397515665);
  title.position.set(wide() ? -1.9 : 0.9, wide() ? 2.3 : 1.3, wide() ? -3.7103185120602022 : -3);

  const cards = new THREE.Group();
  const slabGeo = () => new RoundedBoxGeometry(2.3, 0.2, 1.6, 6, 0.08);
  const tranche = (p: THREE.MeshPhysicalMaterialParameters) =>
    physical(E, { metalness: 0.34, roughness: 0.24, thickness: 0.61, transmission: 1, clearcoat: 0, ior: 1.5, envMapIntensity: 4, ...p });
  const senior = new THREE.Mesh(slabGeo(), tranche({ color: new THREE.Color("#0040ff") }));
  const mezz = new THREE.Mesh(slabGeo(), tranche({ color: 0xc6d3ef, roughness: 0.42, metalness: 0.2 }));
  const junior = new THREE.Mesh(slabGeo(), tranche({ color: 0xffffff, roughness: 0.08, metalness: 0, clearcoat: 1, envMapIntensity: 2 }));
  const stack = [senior, mezz, junior];
  const rest = [
    { y: 1.0, x: 0, z: 0, ry: 0 },
    { y: 0.55, x: 0.05, z: 0.05, ry: deg(4) },
    { y: 0.1, x: 0.1, z: 0.1, ry: deg(8) },
  ];
  const spread = [
    { y: 1.55, x: -0.35, z: -0.25, ry: deg(-14) },
    { y: 0.62, x: 0.25, z: 0.2, ry: deg(10) },
    { y: -0.25, x: 0.6, z: 0.45, ry: deg(26) },
  ];
  stack.forEach((m, i) => {
    m.position.set(rest[i].x, rest[i].y, rest[i].z);
    m.rotation.y = rest[i].ry;
    cards.add(m);
  });
  cards.position.set(0, 0.6, 0);
  cards.rotation.x = deg(20);
  cards.rotation.z = deg(20);
  group.add(cards);
  addPlatform(E, group, { y: -0.09, scale: 0.4, rotZ: deg(0) });

  const vault = new THREE.Mesh(new RoundedBoxGeometry(0.7, 0.7, 0.7, 5, 0.1), E.S.glass ?? undefined);
  vault.position.set(4.597668719417301, 1.8173610796234847, -0.3845412883828274);
  vault.rotation.set(deg(18), -0.5095351005293394, deg(12));
  const column = new THREE.Mesh(facet(new THREE.CylinderGeometry(0.24, 0.24, 1.35, 8, 1)), E.S.glass ?? undefined);
  column.position.set(-0.8229407406934666, 1.001946966666361, -2.1767099291902507);
  column.rotation.set(0, -0.49157066441635333, 0);
  group.add(vault, column);

  E.gs(() => {
    // ping-pong like the Cards2Anim mixer (LoopPingPong, timeScale 0.5)
    const tl = gsap.timeline({ repeat: -1, yoyo: true, repeatDelay: 0.4, defaults: { duration: 2.6, ease: "sine.inOut" } });
    stack.forEach((m, i) => {
      tl.to(m.position, { x: spread[i].x, y: spread[i].y, z: spread[i].z }, 0);
      tl.to(m.rotation, { y: spread[i].ry }, 0);
    });
    bobY(vault.position, 0.3, 8);
    spinY(column.rotation, -1, 30);
  });

  group.position.set(11.95, 12.1, 3);
  scene.add(group);
  groups.set("waterfall", group);
}

/* ---------- 4. TERMINAL — frosted glass field monolith with the live BCFM chart ---------- */
function terminalCase(E: Engine, groups: Map<CaseId, THREE.Group>) {
  const scene = E.S.scene!;
  const group = new THREE.Group();
  const s = wide() ? 2.25 : 1.0;
  const title = addTitle(E, group, sceneWord(E, "terminal", "TERMINAL"), s);
  // Face the camera at the end of the "bunny" segment (4.024, 22.301, 7.031) and sit right
  // behind the monolith on that sightline, centred like AUCTION / BLOCKED / WATERFALL.
  // (The original Bespoke offset put the word off-frame for this procedural layout.)
  const ISLAND = new THREE.Vector3(20, 19.5, -1);
  const toCam = new THREE.Vector2(4.024 - ISLAND.x, 7.031 - ISLAND.z).normalize(); // (x, z)
  const yaw = Math.atan2(toCam.x, toCam.y); // ~ -1.105 rad: plane normal points at the camera
  title.geometry.computeBoundingBox();
  const bb = title.geometry.boundingBox!;
  const titleW = bb.max.x - bb.min.x;
  const axis = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)); // reading direction
  const behind = new THREE.Vector3(-toCam.x * 3.2, 1.3, -toCam.y * 3.2);
  const titleStart = behind.clone().addScaledVector(axis, -titleW / 2).add(new THREE.Vector3(0, s / 2, 0));
  const titleEnd = titleStart.clone().addScaledVector(axis, -1.6).add(new THREE.Vector3(0, 0.5, 0));
  title.rotation.set(-0.06, yaw, -0.03);
  title.position.copy(titleStart);

  let highlight = 0;
  const chart = E.canvasTex(makeChartTexture(E.opts.monthly, () => highlight));
  const monolith = new THREE.Group();
  const frosted = physical(E, {
    color: 0xf2f5ff,
    transmission: 1,
    roughness: 0.38,
    thickness: 0.4,
    ior: 1.45,
    clearcoat: 1,
    clearcoatRoughness: 0.12,
    envMap: E.S.hdri2,
    envMapIntensity: 1.4,
  });
  const body = new THREE.Mesh(new RoundedBoxGeometry(1.72, 2.29, 0.12, 5, 0.05), frosted);
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(1.6, 2.13),
    new THREE.MeshBasicMaterial({ map: chart.texture, transparent: true, toneMapped: false }),
  );
  face.position.z = 0.064;
  monolith.add(body, face);
  monolith.position.set(0, 1.28, 0);
  monolith.rotation.set(deg(-6), deg(-50), deg(3));
  group.add(monolith);
  addPlatform(E, group, { y: -0.13, scale: 0.5, rotZ: 1.1301860382219284 });

  const qr = new THREE.Mesh(new RoundedBoxGeometry(0.6, 0.6, 0.2, 4, 0.06), E.S.glass ?? undefined);
  qr.position.set(2.8369190583170614, 1.6, 2.317494848921044);
  qr.rotation.set(-3.09136361874016, -0.9763789456674244, 3.0105481992257004);
  const anchor = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.1, 32, 120), E.S.glass ?? undefined);
  anchor.position.set(0.21116522407504235, 1.4047631268965048, -3.5761768946905796);
  anchor.rotation.set(-0.042360808989682724, -0.7262661115824585, -0.06374018472620964);
  group.add(qr, anchor);

  E.gs(() => {
    // ping-pong with a one second pause at each end, like the Dendy3 mixer loop
    gsap.to(monolith.rotation, { y: deg(-14), duration: 3, ease: "sine.inOut", repeat: -1, yoyo: true, repeatDelay: 1 });
    gsap.timeline().fromTo(
      title.position,
      { x: titleStart.x, y: titleStart.y, z: titleStart.z },
      {
        x: titleEnd.x,
        y: titleEnd.y,
        z: titleEnd.z,
        ease: "power2.inOut",
        scrollTrigger: { trigger: document.body, start: at(805), end: at(1000), scrub: true },
      },
    );
    bobY(anchor.position, 0.2, 4);
    spinY(qr.rotation, 1, 20);
    gsap.timeline().fromTo(
      qr.position,
      { x: 2.8369190583170614, y: 1.4, z: 2.317494848921044 },
      {
        x: 2.8369190583170614,
        y: 1.9,
        z: 2.317494848921044,
        ease: "power2.inOut",
        scrollTrigger: { trigger: document.body, start: at(805), end: at(1000), scrub: true },
      },
    );
  });

  // live readout: sweep the highlighted month while the island is on screen
  let acc = 0;
  E.onFrame((d) => {
    const y = window.scrollY;
    if (y < sp(560) || y > sp(1060) || E.opts.monthly.length === 0) return;
    acc += d;
    if (acc < 0.7) return;
    acc = 0;
    highlight += 1;
    chart.redraw();
  });

  group.position.set(20, 19.5, -1);
  scene.add(group);
  groups.set("terminal", group);
}

function sceneWord(E: Engine, id: CaseId, fallback: string) {
  return E.opts.content.cases.find((c) => c.id === id)?.sceneTitle || fallback;
}

const FLY_DZ: Record<CaseId, number> = { auction: 8, blocked: 8, waterfall: 8, terminal: 15 };

export function initCases(E: Engine) {
  const groups = new Map<CaseId, THREE.Group>();
  E.store.on(({ name, args }) => {
    if (name === "sceneCreate" && E.S.scene) {
      // same mount order as the original template: Orcad, Middle, Space, Bunny
      auctionCase(E, groups);
      blockedCase(E, groups);
      waterfallCase(E, groups);
      terminalCase(E, groups);
      E.timeout(() => E.store.act("bunnyLoad"), 100);
    }
    if (name === "triggerGoToWork") {
      const id = args[0] as CaseId;
      const g = groups.get(id);
      if (g) flyAway(E, g, FLY_DZ[id] ?? 8);
    }
  });
}
