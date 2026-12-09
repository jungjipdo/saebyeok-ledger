// Milestones column ("sceneOldAwards"): four crisp milestone plates rise past the camera; as
// each one passes, its procedural metallic/glass trophy pops in and the plate goes fully
// opaque. Miniature glass rings, octahedrons and prisms are scattered around. Transforms are
// copied from the original awards column.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { gsap, ScrollTrigger } from "./gsap";
import { at, deg } from "./lib";
import type { Engine } from "./core";
import { facetedPrism } from "./hero";
import { makeMilestoneTexture } from "./textures";

type Six = [number, number, number, number, number, number];

const RINGS: Six[] = [
  [3.091229620715347, -1.0209291303814507, -1.038124093395366, 0.735505412877213, 3.179224151884239, 6.061592806286825],
  [3.2447212333983337, -3.031783685368125, -2.6543003931540765, 1.1369937481750532, 2.844704592581168, 2.2294912939842613],
  [-0.2816916138886141, -0.09494995814449458, -2.7960475343192, 4.5781565774960296, 0.3020315400657062, 1.3763661779639689],
  [3.3845356775836155, -5.767919714903246, -3.82931635268491, 5.865682773087956, 3.271817282400636, 0.9776807814560885],
  [-3.286642821995872, -0.11302321578883356, -3.5375148819040882, 2.83416755877932, 2.110962799975008, 5.370919890977537],
  [1.2884398612924812, -4.03134925239821, -3.3999514878524097, 5.28479485887131, 2.0622961217099003, 0.7892762875067695],
  [1.4, -9.3, -3, 0.2, 0.1, 2.276468073447083],
];
const OCTAS: Six[] = [
  [-0.6387337415474876, -4.806907042871226, -1.1813082688222383, 0.10907394091462097, 0.2659007336603393, 4.786592157566984],
  [-2.2006938659561817, -3.8241430565136136, -3.0352130000778286, 2.557735218440054, 0.24843836725957258, 5.182764333719566],
  [3.2770382792116486, -2.2879545884991774, -1.6308673206862965, 1.072486784513705, 1.498317128962352, 3.4720071781910278],
  [1, -0.6, -2.3244211825055276, 3.05363368560036, 0.3, 5.897647818133204],
  [-2.1848711577711635, -0.5874246008156117, -1.5636663087101557, 2.2972085302594105, 6.119594209658175, 2.2871421174151183],
  [-2.1604166986048687, -6.431804503825495, -2.6852430547162616, 2.4966675785836956, 1.3598141495464509, 5.770356149542153],
  [-3, -9.4, -3.1, 0.5, 0.2, 0.4],
];
const PRISMS: Six[] = [
  [-3.9892735497064873, -1.5288106952262899, -1.6645680808441572, 4.4761778674966815, 2.3612473891115795, 2.0285012294232647],
  [2.7346338041604916, -2.415841589660915, -2.6878928364639543, 3.533973943606362, 3.7512589906824085, 2.332387289567175],
  [0.29909084602937863, -2.490451367682847, -3.2624223131761654, 4.443268092113262, 0.5600472581085163, 5.002591784974009],
  [-2.911260368816083, -4.888065379820794, -2.246182219236697, 4.634330936108726, 1.6106659029359272, 2.156844149407799],
  [3.165037395608559, -4.122840253231299, -2.499805126954082, 0.3192673228274634, 3.2399554529654475, 1.7104813061414461],
  [-2.886651618036426, -6.846413586333171, -3.4391701803979506, 2.4365335242703448, 5.862595663810135, 5.665804792732786],
  [-0.4, -9.246413586333171, -2, 1.1, 1.123, 0.1],
];

const TILT = { x: deg(-2), y: deg(40), z: deg(-5) };
/** Plates are ~41% of the frame width at the column's 14.2-unit distance. */
const PLATE_PX_PER_UNIT = 350;
const PLATE_X = -0.7;
const PLATE_GAP = 2.5;
const TROPHY_X = 2.3;
const CAMERA_Y = 11.443;
const RISE = { start: 1680, end: 2060, fromY: 6.5 };
const RISE_TO_Y = CAMERA_Y + PLATE_GAP * 3; // plate 4 is centred in frame at the end of the rise
/** Scroll unit at which plate i is centred in the frame. */
const centred = (i: number) =>
  Math.round(RISE.start + ((CAMERA_Y + PLATE_GAP * i - RISE.fromY) / (RISE_TO_Y - RISE.fromY)) * (RISE.end - RISE.start));
const FLAT = { x: 0, y: 0, z: 0 };
const AWAY = { x: deg(2), y: deg(-40), z: deg(5) };

function metal(E: Engine, color: number, roughness = 0.22, intensity = 1.8) {
  return new THREE.MeshPhysicalMaterial({ color, metalness: 1, roughness, clearcoat: 0.8, clearcoatRoughness: 0.15, envMap: E.S.hdri, envMapIntensity: intensity });
}

function crownTrophy(E: Engine) {
  const g = new THREE.Group();
  const mat = metal(E, 0xd8cbe8, 0.18, 2.2);
  g.add(new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.12, 32, 120), mat));
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.42, 16), E.S.glass ?? mat);
    spike.position.set(Math.cos(a) * 0.55, 0.3, Math.sin(a) * 0.55);
    g.add(spike);
  }
  g.rotation.x = deg(-20);
  const holder = new THREE.Group();
  holder.add(g);
  return holder;
}

function shieldTrophy(E: Engine) {
  const g = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.OctahedronGeometry(1.4, 0), metal(E, 0xed544d, 0.26, 2));
  shell.scale.set(1, 1.3, 0.45);
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(1.05, 0), E.S.glass ?? undefined);
  core.scale.set(1, 1.3, 0.7);
  core.position.z = 0.35;
  g.add(shell, core);
  return g;
}

function twinCubesTrophy(E: Engine) {
  const g = new THREE.Group();
  const a = new THREE.Mesh(new RoundedBoxGeometry(1.2, 1.2, 1.2, 5, 0.16), E.S.glass ?? undefined);
  a.position.set(-0.55, 0, 0);
  a.rotation.set(deg(20), deg(30), 0);
  const b = new THREE.Mesh(new RoundedBoxGeometry(1.0, 1.0, 1.0, 5, 0.14), metal(E, 0x2b2833, 0.3, 2.4));
  b.position.set(0.7, 0.45, -0.2);
  b.rotation.set(deg(-15), deg(-25), deg(10));
  g.add(a, b);
  return g;
}

function spireTrophy(E: Engine) {
  const g = new THREE.Group();
  const spire = new THREE.Mesh(facetedPrism(), E.S.glass ?? undefined);
  spire.scale.set(1.1, 1.8, 1.1);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.05, 0.28, 48), metal(E, 0xc9cfe0, 0.2, 2));
  base.position.y = -2.4;
  g.add(spire, base);
  return g;
}

export function initAwardsScene(E: Engine) {
  const scene = E.S.scene;
  if (!scene) return;
  const column = new THREE.Group();
  let planes: THREE.Mesh[] = [];

  const show = (trophy: THREE.Object3D, scale: number, plane: THREE.Mesh) =>
    E.gs(() => {
      gsap.to(trophy.scale, { x: scale, y: scale, z: scale, duration: 0.4, ease: "power2.inOut" });
      gsap.to(plane.material, { opacity: 1, duration: 0.4, ease: "power2.inOut" });
    });
  const hide = (trophy: THREE.Object3D, plane: THREE.Mesh) =>
    E.gs(() => {
      gsap.to(trophy.scale, { x: 0, y: 0, z: 0, duration: 0.4, ease: "power2.inOut" });
      gsap.to(plane.material, { opacity: 0.6, duration: 0.4, ease: "power2.inOut" });
    });

  // plates
  const items = E.opts.content.milestonesSection.items;
  planes = items.slice(0, 4).map((item, i) => {
    const tex = E.canvasTex(makeMilestoneTexture(item, i));
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(tex.canvas.width / PLATE_PX_PER_UNIT, tex.canvas.height / PLATE_PX_PER_UNIT, 1),
      new THREE.MeshBasicMaterial({ map: tex.texture, transparent: true, opacity: 0.6, toneMapped: false, side: THREE.DoubleSide }),
    );
    plane.position.set(PLATE_X, -PLATE_GAP * i, 0);
    plane.rotation.set(TILT.x, TILT.y, TILT.z);
    column.add(plane);
    return plane;
  });
  column.position.set(24, 7.5, -10);
  column.rotation.set(-0.07768455321232161, 0.010347156116085733, 0.0008054205432543151);
  column.visible = false;
  scene.add(column);

  // scattered miniatures (one shared geometry per kind)
  const ringGeo = new THREE.TorusGeometry(0.16, 0.055, 20, 64);
  const octaGeo = new THREE.OctahedronGeometry(0.17, 0);
  const prismGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.34, 3, 1).toNonIndexed();
  prismGeo.computeVertexNormals();
  const scatter = (geo: THREE.BufferGeometry, list: Six[]) => {
    for (const [x, y, z, rx, ry, rz] of list) {
      const o = new THREE.Mesh(geo, E.S.glass ?? undefined);
      o.position.set(x, y + 1, z);
      o.rotation.set(rx, ry, rz);
      column.add(o);
    }
  };
  scatter(ringGeo, RINGS);
  scatter(octaGeo, OCTAS);
  scatter(prismGeo, PRISMS);

  // trophies
  const crown = crownTrophy(E);
  crown.scale.set(0, 0, 0);
  crown.position.set(TROPHY_X, 0, 1);
  crown.rotation.set(deg(-4), 0, deg(-10));
  const shield = shieldTrophy(E);
  shield.scale.set(0, 0, 0);
  shield.position.set(TROPHY_X, -PLATE_GAP, 1);
  shield.rotation.set(deg(-4), 0, deg(-10));
  const twins = twinCubesTrophy(E);
  twins.scale.set(0, 0, 0);
  twins.position.set(TROPHY_X, -PLATE_GAP * 2, 1);
  twins.rotation.set(deg(-15), deg(170), deg(-7));
  const spire = spireTrophy(E);
  spire.scale.set(0, 0, 0);
  spire.position.set(TROPHY_X, -PLATE_GAP * 3, 1);
  spire.rotation.set(deg(-8), deg(10), deg(-10));
  column.add(crown, shield, twins, spire);

  const [p1, p2, p3, p4] = planes;
  if (!p1 || !p2 || !p3 || !p4) return;

  E.gs(() => {
    const rise = gsap.timeline();
    const tilt = gsap.timeline();
    const spin = gsap.timeline();
    const bob = gsap.timeline();
    spin.pause();
    bob.pause();

    const pop = (a: number, b: number, trophy: THREE.Object3D, scale: number, plane: THREE.Mesh) =>
      ScrollTrigger.create({
        trigger: document.body,
        start: at(a),
        end: at(b),
        onEnter: () => show(trophy, scale, plane),
        onEnterBack: () => show(trophy, scale, plane),
        onLeaveBack: () => hide(trophy, plane),
      });
    // trophies (~1.0-1.3 units tall) pop just before their plate reaches the centre
    const c = [0, 1, 2, 3].map(centred);
    pop(c[0] - 60, c[0] + 30, crown, 0.85, p1);
    pop(c[1] - 60, c[1] + 30, shield, 0.36, p2);
    pop(c[2] - 60, c[2] + 30, twins, 0.5, p3);
    pop(c[3] - 60, c[3] + 50, spire, 0.27, p4);

    spin.to([crown.rotation, shield.rotation], { y: `+=${2 * Math.PI}`, ease: "none", repeat: -1, duration: 10 });
    bob.to([twins.position, spire.position], { y: (_i: number, t: THREE.Vector3) => t.y + 0.2, ease: "sine.inOut", repeat: -1, yoyo: true, duration: 5 }, 0);
    bob.to([twins.rotation, spire.rotation], { y: (_i: number, t: THREE.Euler) => t.y + 0.08, ease: "sine.inOut", repeat: -1, yoyo: true, duration: 5 }, 0);

    // each plate turns to face the camera as it reaches the centre, then turns away
    const turn = (plane: THREE.Mesh, inA: number, inB: number, outA: number, outB: number) => {
      tilt.fromTo(plane.rotation, { ...TILT }, {
        ...FLAT,
        ease: "none",
        scrollTrigger: { trigger: document.body, start: at(inA), end: at(inB), scrub: true },
      }).fromTo(plane.rotation, { ...FLAT }, {
        ...AWAY,
        ease: "none",
        scrollTrigger: { trigger: document.body, start: at(outA), end: at(outB), scrub: true },
      });
    };
    [p1, p2, p3, p4].forEach((p, i) => turn(p, c[i] - 80, c[i], c[i] + 15, c[i] + 110));

    rise
      .fromTo(column.position, { x: 23.15, y: RISE.fromY, z: -10 }, {
        x: 23.15, y: RISE_TO_Y, z: -10, ease: "none",
        scrollTrigger: {
          trigger: document.body, start: at(RISE.start), end: at(RISE.end), scrub: true,
          onEnter: () => { column.visible = true; spin.play(); bob.play(); },
          onLeaveBack: () => { column.visible = false; spin.pause(); bob.pause(); },
          onEnterBack: () => { column.visible = true; spin.play(); bob.play(); },
          onLeave: () => { spin.pause(); bob.pause(); },
        },
      })
      .fromTo(column.position, { x: 23.15, y: RISE_TO_Y, z: -10 }, {
        x: 23.15, y: RISE_TO_Y + 3, z: -10, ease: "none",
        scrollTrigger: { trigger: document.body, start: at(RISE.end), end: at(RISE.end + 100), scrub: true },
      })
      .fromTo(column.position, { x: 23.15, y: RISE_TO_Y + 3, z: -10 }, {
        x: 23.15, y: RISE_TO_Y + 6, z: -10, ease: "none",
        scrollTrigger: { trigger: document.body, start: at(RISE.end + 100), end: at(RISE.end + 150), scrub: true },
      })
      .fromTo(column.position, { x: 23.15, y: 6.5, z: -10 }, { x: 23.15, y: 6.5, z: -10 });
  });
  E.timeout(() => ScrollTrigger.refresh(), 100);
}
