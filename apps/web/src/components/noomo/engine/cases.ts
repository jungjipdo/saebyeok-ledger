// The four case "islands" the camera flies past. Each group's children are, in order:
// [headline, hero sculpture, platform ring, prop A, prop B] — the order flyAway() relies on.
//
// Layout bands (group-local y): the giant ivory headline lives in the UPPER band (top edge at
// TITLE_TOP), the sculpture + ring pedestal in the CENTER-LOWER band, so no sculpture ever
// crosses a letter. Island positions, headline rotations and the camera rig are the original's.
import * as THREE from "three";
import { gsap } from "./gsap";
import { at, deg } from "./lib";
import { titleMaterial, topLeftPlane, type Engine } from "./core";
import { makePhoneTexture, makeWordTexture } from "./textures";
import {
  bukangi,
  dawnRing,
  glassTile,
  gwanganBridge,
  lighthouse,
  limitGate,
  phoneCard,
  solanaLogo,
  stopBar,
} from "./models";

export type CaseId = "auction" | "blocked" | "waterfall" | "terminal";

const IVORY = "#F4F7FF";
/** Top edge of every headline, group-local. */
const TITLE_TOP = 2.75;
/** Headline cap plate height (letters ~0.75 of it). */
const TITLE_H = 1.45;
/** Ring pedestal height; sculptures float just above it. */
const PLATFORM_Y = -0.85;
/** "View project" exit: 450 ms fly-away (was 1.5 s). */
export const FLY_DURATION = 0.45;

// Allow the next sculpture to enter at the edge of tall desktop viewports during a camera flight.
function islandMotion(E: Engine, group: THREE.Group, start: number, end: number) {
  const idle = gsap.timeline({ paused: true });
  E.onRange(start, end, (active) => {
    group.visible = active;
    idle.paused(!active);
  });
  const forever = (target: object, vars: gsap.TweenVars) => idle.to(target, { repeat: -1, ...vars }, 0);
  const spinY = (target: THREE.Euler, turns: number, duration: number) =>
    forever(target, { y: `+=${2 * Math.PI * turns}`, duration, ease: "none" });
  const bobY = (target: THREE.Vector3, amount: number, duration: number) =>
    forever(target, { y: target.y + amount, duration, yoyo: true, ease: "sine.inOut" });
  return { forever, spinY, bobY };
}

/** Glass ring pedestal (replaces Platform-O.glb), lying flat under each sculpture. */
function addPlatform(E: Engine, group: THREE.Group, scale: number, rotZ = 0) {
  const s = scale / 0.6;
  const p = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.2, 20, 64), E.S.glass2 ?? undefined);
  p.position.y = PLATFORM_Y;
  p.scale.set(s, s, s * 0.9);
  p.rotation.set(deg(90), 0, rotZ);
  group.add(p);
  return p;
}

function addTitle(E: Engine, group: THREE.Group, word: string) {
  const tex = E.canvasTex(makeWordTexture(word, IVORY));
  const width = TITLE_H * tex.aspect;
  const mesh = new THREE.Mesh(topLeftPlane(width, TITLE_H), titleMaterial(tex.texture));
  group.add(mesh);
  return { mesh, width };
}

function sceneWord(E: Engine, id: CaseId, fallback: string) {
  return E.opts.content.cases.find((c) => c.id === id)?.sceneTitle || fallback;
}

/** Fly-away: the headline first, then sculpture / platform / props with a tiny stagger. */
function flyAway(E: Engine, group: THREE.Group, dz: number) {
  E.gs(() => {
    const first = group.children[0];
    if (first) {
      gsap.to(first.position, { x: first.position.x + 10, z: first.position.z + dz, duration: FLY_DURATION, ease: "back.in(1.2)" });
    }
    const rest = [1, 2, 3, 4].map((i) => group.children[i]?.position).filter(Boolean) as THREE.Vector3[];
    gsap.to(rest, {
      ease: "back.in(1.2)",
      duration: FLY_DURATION,
      delay: 0.03,
      stagger: 0.015,
      x: (_i: number, t: THREE.Vector3) => t.x + 10,
      z: (_i: number, t: THREE.Vector3) => t.z + dz,
    });
  });
}

/* ---------- 1. BUKANG-I — 부캉이, the Busan north-harbour shark ---------- */
function auctionCase(E: Engine, groups: Map<CaseId, THREE.Group>) {
  const group = new THREE.Group();
  const { mesh: title } = addTitle(E, group, sceneWord(E, "auction", "BUKANG-I"));
  title.rotation.set(-0.14367943081447843, -0.33570464463124655, -0.047625352784444464);
  title.position.set(-3.3, TITLE_TOP - 0.28, -4.7);

  const shark = bukangi(E);
  const hero = new THREE.Group();
  hero.add(shark.group);
  shark.group.scale.setScalar(0.62);
  shark.group.rotation.set(0, deg(-28), deg(4));
  hero.position.set(0, 0.05, 0);
  group.add(hero);
  addPlatform(E, group, 0.6);

  const sol = solanaLogo(E, true);
  sol.scale.setScalar(0.3);
  sol.position.set(3.8, 0.38676077316535007, -0.6);
  sol.rotation.set(-0.2681525480414097, 0.030936842054125738, -0.20632926978184368);
  const ring = dawnRing(E, 0.5);
  ring.position.set(-3, 0.6, 0.5);
  ring.rotation.set(deg(64), deg(10), 0);
  group.add(sol, ring);

  E.gs(() => {
    const { forever, bobY } = islandMotion(E, group, 0, 400);
    forever(shark.tail.rotation, { y: 0.38, duration: 0.55, yoyo: true, ease: "sine.inOut", startAt: { y: -0.38 } });
    bobY(hero.position, 0.16, 2.2);
    forever(hero.rotation, { y: deg(18), duration: 4.5, yoyo: true, ease: "sine.inOut", startAt: { y: deg(-18) } });
    forever(shark.group.rotation, { z: deg(-4), duration: 2.2, yoyo: true, ease: "sine.inOut" });
    forever(ring.rotation, { z: `+=${Math.PI * 2}`, duration: 30, ease: "none" });
    bobY(sol.position, 0.2, 4);
  });

  group.position.set(3.1, 1.6, 14);
  E.S.scene!.add(group);
  groups.set("auction", group);
}

/* ---------- 2. STOP 0 — Solana core inside the 3-ring limit gate ---------- */
function blockedCase(E: Engine, groups: Map<CaseId, THREE.Group>) {
  const group = new THREE.Group();
  const { mesh: title } = addTitle(E, group, sceneWord(E, "blocked", "STOP 0"));
  title.rotation.set(-0.2341144558583839, -0.6486472821282028, -0.14308789826248944);
  title.position.set(-1.83, TITLE_TOP, -4.7);

  const gate = limitGate(E);
  gate.group.scale.setScalar(0.68);
  gate.group.position.set(0, 0.28, 0);
  gate.group.rotation.y = deg(-20);
  group.add(gate.group);
  addPlatform(E, group, 0.54, deg(22));

  const sol = solanaLogo(E, true);
  sol.scale.setScalar(0.28);
  sol.position.set(-0.7502921512578862, 0.6, -3.2612111150880527);
  sol.rotation.set(-0.12242068161801262, -0.3458100628227039, -0.15408801727928087);
  const bar = stopBar(E);
  bar.position.set(2.5, 0.55, 1.146540339260362);
  bar.rotation.set(-0.2124115806354755, -0.928414871018741, -0.18451565978168002);
  group.add(sol, bar);

  E.gs(() => {
    const { forever, bobY, spinY } = islandMotion(E, group, 0, 680);
    bobY(gate.group.position, 0.18, 4);
    const [ice, violet, stop] = gate.rings;
    forever(ice.rotation, { z: `+=${Math.PI * 2}`, duration: 12, ease: "none" });
    forever(violet.rotation, { z: `-=${Math.PI * 2}`, duration: 16, ease: "none" });
    forever(stop.rotation, { z: `+=${Math.PI * 2}`, duration: 22, ease: "none" });
    forever(gate.core.rotation, { y: `+=${Math.PI * 2}`, duration: 14, ease: "none" });
    bobY(bar.position, 0.25, 6);
    spinY(sol.rotation, 1, 30);
  });

  group.position.set(7, 7, 7.1);
  E.S.scene!.add(group);
  groups.set("blocked", group);
}

/* ---------- 3. GWANGAN — 광안대교 suspension bridge ---------- */
function waterfallCase(E: Engine, groups: Map<CaseId, THREE.Group>) {
  const group = new THREE.Group();
  const { mesh: title } = addTitle(E, group, sceneWord(E, "waterfall", "GWANGAN"));
  title.rotation.set(-0.15507368665806281, -0.8234210472180951, -0.11416476397515665);
  title.position.set(-1.9, TITLE_TOP, -3.7103185120602022);

  const bridge = gwanganBridge(E);
  const hero = new THREE.Group();
  hero.add(bridge);
  bridge.scale.setScalar(0.82);
  hero.position.set(0, PLATFORM_Y + 0.12, 0);
  hero.rotation.set(deg(4), deg(-28), 0);
  group.add(hero);
  addPlatform(E, group, 0.62);

  const beacon = lighthouse(E);
  beacon.position.set(4.597668719417301, 0.7, -0.3845412883828274);
  const ring = dawnRing(E, 0.42);
  ring.position.set(-0.8229407406934666, 0.45, -2.1767099291902507);
  ring.rotation.set(deg(20), -0.49157066441635333, 0);
  group.add(beacon, ring);

  E.gs(() => {
    const { forever, bobY } = islandMotion(E, group, 220, 790);
    // gentle ping-pong sway (the Cards2Anim LoopPingPong feel), transform-only
    forever(hero.rotation, { y: deg(-10), duration: 3.2, yoyo: true, ease: "sine.inOut", repeatDelay: 0.4 });
    bobY(hero.position, 0.08, 3.2);
    bobY(beacon.position, 0.3, 8);
    forever(ring.rotation, { z: `-=${Math.PI * 2}`, duration: 30, ease: "none" });
  });

  group.position.set(11.95, 12.1, 3);
  E.S.scene!.add(group);
  groups.set("waterfall", group);
}

/* ---------- 4. SOLANA — 3-bar emblem beside the field phone terminal ---------- */
function terminalCase(E: Engine, groups: Map<CaseId, THREE.Group>) {
  const group = new THREE.Group();
  const { mesh: title, width: titleW } = addTitle(E, group, sceneWord(E, "terminal", "SOLANA"));
  // Face the camera at the end of the "bunny" segment (4.024, 22.301, 7.031); sit behind the
  // sculptures on that sightline, upper band.
  const ISLAND = new THREE.Vector3(20, 19.5, -1);
  const toCam = new THREE.Vector2(4.024 - ISLAND.x, 7.031 - ISLAND.z).normalize(); // (x, z)
  const yaw = Math.atan2(toCam.x, toCam.y); // ~ -1.105 rad
  const axis = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)); // reading direction
  const behind = new THREE.Vector3(-toCam.x * 3.2, 0, -toCam.y * 3.2);
  const titleStart = behind.clone().addScaledVector(axis, -titleW / 2).setY(TITLE_TOP);
  const titleEnd = titleStart.clone().addScaledVector(axis, -1.6).add(new THREE.Vector3(0, 0.5, 0));
  title.rotation.set(-0.06, yaw, -0.03);
  title.position.copy(titleStart);

  // sculpture pair sits side by side across the sightline
  const hero = new THREE.Group();
  const emblem = solanaLogo(E);
  emblem.scale.setScalar(0.55);
  emblem.position.copy(axis.clone().multiplyScalar(-0.75)).setY(0.15);
  emblem.rotation.set(deg(-8), yaw + deg(18), deg(-10));
  const screen = E.canvasTex(makePhoneTexture(E.opts.monthly));
  const phone = phoneCard(E, screen.texture);
  phone.position.copy(axis.clone().multiplyScalar(0.65)).setY(0.12);
  phone.rotation.set(deg(-6), yaw - deg(14), deg(5));
  phone.scale.setScalar(0.82);
  hero.add(emblem, phone);
  group.add(hero);
  addPlatform(E, group, 0.5, 1.1301860382219284);

  const qr = glassTile(E);
  qr.position.set(2.8369190583170614, 0.3, 2.317494848921044);
  qr.rotation.set(-3.09136361874016, -0.9763789456674244, 3.0105481992257004);
  const ring = dawnRing(E, 0.36);
  ring.position.set(0.21116522407504235, 0.6, -3.5761768946905796);
  ring.rotation.set(-0.042360808989682724, -0.7262661115824585, -0.06374018472620964);
  group.add(qr, ring);

  E.gs(() => {
    const { forever, bobY, spinY } = islandMotion(E, group, 450, 1150);
    forever(emblem.rotation, { y: yaw + deg(-14), duration: 3, ease: "sine.inOut", yoyo: true, repeatDelay: 0.6 });
    bobY(emblem.position, 0.14, 2.6);
    bobY(phone.position, 0.08, 3.4);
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
    bobY(ring.position, 0.2, 4);
    spinY(qr.rotation, 1, 20);
    gsap.timeline().fromTo(
      qr.position,
      { x: 2.8369190583170614, y: 0.3, z: 2.317494848921044 },
      {
        x: 2.8369190583170614,
        y: 0.8,
        z: 2.317494848921044,
        ease: "power2.inOut",
        scrollTrigger: { trigger: document.body, start: at(805), end: at(1000), scrub: true },
      },
    );
  });

  group.position.copy(ISLAND);
  E.S.scene!.add(group);
  groups.set("terminal", group);
}

const FLY_DZ: Record<CaseId, number> = { auction: 8, blocked: 8, waterfall: 8, terminal: 15 };

export function initCases(E: Engine) {
  const groups = new Map<CaseId, THREE.Group>();
  E.store.on(({ name, args }) => {
    if (name === "sceneCreate" && E.S.scene) {
      // same mount order as the original template
      auctionCase(E, groups);
      blockedCase(E, groups);
      waterfallCase(E, groups);
      terminalCase(E, groups);
      queueMicrotask(() => E.store.act("bunnyLoad"));
    }
    if (name === "triggerGoToWork") {
      const id = args[0] as CaseId;
      const g = groups.get(id);
      if (g) flyAway(E, g, FLY_DZ[id] ?? 8);
    }
  });
}
