// Proofs: four beveled glass slabs (each with a crisp Devnet proof face) arc in along a GSAP
// motion path, the giant "ON-CHAIN PROOFS" headline rises, and the DOM paragraph is pinned
// to the projected top edge of that headline every frame.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { gsap } from "./gsap";
import { deg, sp } from "./lib";
import { titleMaterial, topLeftPlane, type Engine } from "./core";
import { makeProofCardTexture, makeTitleTexture } from "./textures";

const CARDS = [
  { rotationY: 120, path: [1300, 1750], rotY: [1320, 1770], rotXZ: [1500, 1850] },
  { rotationY: 120, path: [1325, 1775], rotY: [1345, 1795], rotXZ: [1525, 1875] },
  { rotationY: 130, path: [1350, 1800], rotY: [1370, 1820], rotXZ: [1550, 1900] },
  { rotationY: 140, path: [1375, 1825], rotY: [1395, 1845], rotXZ: [1575, 1925] },
] as const;
const GROUP_RISE = { from: { x: 20.8, y: 11, z: -5 }, to: { x: 20.8, y: 14.3, z: -5 }, range: [1380, 1500] as const };
const MOTION_PATH = [{ x: 10, y: -4 }, { x: 3.2, y: -1 }, { x: -7, y: -4 }];
const FACING = { y: 0.010347156116083892, z: 0.0008054205432541717, x: -0.07768455321232161 };

const TITLE_W = 3.75;
const TITLE_H = 0.82;
const CARD_W = 1.25;
const CARD_H = 1.5625;
/** Headline sits 1.4 units behind the card lane and lifted clear of every card apex. */
const TITLE_Y = 0.54;
const TITLE_Z = -1.2;
/** Arc nudged down so Card 03 clears the headline while keeping card signatures in frame. */
const PATH_Y_OFFSET = -0.68;
/** Paragraph aligns cleanly with the raised headline top edge. */
const TEXT_OFFSET_PX = 4;

const scrub = (a: number, b: number) => ({
  trigger: document.body,
  start: () => `${sp(a)} top`,
  end: () => `${sp(b)} top`,
  scrub: true,
  invalidateOnRefresh: true,
});

export function initTestimonials(E: Engine) {
  const textEl = E.q(".testimonails-text");
  const corners = [
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(TITLE_W, 0, 0),
    new THREE.Vector3(0, -TITLE_H, 0),
    new THREE.Vector3(TITLE_W, -TITLE_H, 0),
  ];
  const tmp = new THREE.Vector3();
  let group: THREE.Group | null = null;
  let title: THREE.Mesh | null = null;
  let cards: THREE.Group[] = [];

  let lastTop = Infinity;

  // keep the paragraph aligned with the top of the 3D title
  const follow = () => {
    if (!textEl || !title || !group?.visible || !E.S.camera) return;
    title.updateWorldMatrix(true, false);
    let top = Infinity;
    for (const c of corners) {
      tmp.copy(c).applyMatrix4(title.matrixWorld).project(E.S.camera);
      top = Math.min(top, ((1 - tmp.y) * window.innerHeight) / 2);
    }
    if (Math.abs(top - lastTop) > 0.4) {
      lastTop = top;
      textEl.style.transform = `translateY(${top + TEXT_OFFSET_PX}px)`;
    }
  };

  const buildTitle = () => {
    if (!group) return;
    const lines = E.opts.content.proofsSection.titleLines.filter(Boolean);
    const tex = E.canvasTex(makeTitleTexture(lines, { width: 2048, height: Math.round((2048 * TITLE_H) / TITLE_W), weight: 700, lineHeight: 0.98 }));
    title = new THREE.Mesh(topLeftPlane(TITLE_W, TITLE_H), titleMaterial(tex.texture));
    title.position.set(-0.1, TITLE_Y, TITLE_Z);
    title.rotation.set(-0.07768455321232161, 0.010347156116083892, 0.0008054205432541717);
    group.add(title);
    E.onFrame(follow);
  };

  const buildCards = () => {
    if (!group || !E.S.glass) return;
    const slabGeo = new RoundedBoxGeometry(CARD_W, CARD_H, 0.07, 4, 0.03);
    const faceGeo = new THREE.PlaneGeometry(CARD_W * 0.985, CARD_H * 0.985);
    const backing = E.S.glass.clone();
    backing.opacity = 0.88;
    backing.depthWrite = true;
    cards = CARDS.map((cfg, i) => {
      const data = E.opts.proofCards[i];
      const card = new THREE.Group();
      const inner = new THREE.Group();
      const slab = new THREE.Mesh(slabGeo, backing);
      inner.add(slab);
      if (data) {
        const tex = E.canvasTex(makeProofCardTexture(data));
        const face = new THREE.Mesh(faceGeo, new THREE.MeshBasicMaterial({ map: tex.texture, transparent: true, toneMapped: false }));
        face.position.z = 0.038;
        face.renderOrder = 2;
        inner.add(face);
      }
      card.add(inner);
      card.position.set(10, -4 + PATH_Y_OFFSET, 0.2);
      card.rotation.y = deg(cfg.rotationY);
      card.rotation.z = deg(3);
      card.rotation.x = deg(-8);
      group!.add(card);
      return card;
    });
    group.visible = false;
  };

  const choreograph = () => {
    if (!group) return;
    const g = group;
    E.gs(() => {
      const float = gsap.timeline({ paused: true });
      const inners = cards.map((c) => c.children[0]?.position).filter(Boolean) as THREE.Vector3[];
      if (inners.length > 0) {
        float.to(inners, { ease: "sine.inOut", y: "random([0.14, 0.2, 0.24])", duration: "random([2.5, 2, 3])", repeat: -1, yoyo: true });
      }
      E.onRange(GROUP_RISE.range[0], 1980, (active) => {
        g.visible = active;
        float.paused(!active);
        if (!active && textEl) {
          textEl.style.transform = "translateY(190vh)";
          lastTop = Infinity;
        }
      });
      g.position.set(GROUP_RISE.from.x, GROUP_RISE.from.y, GROUP_RISE.from.z);
      gsap.timeline().fromTo(g.position, { ...GROUP_RISE.from }, {
        ...GROUP_RISE.to,
        ease: "power2.out",
        immediateRender: false,
        scrollTrigger: scrub(GROUP_RISE.range[0], GROUP_RISE.range[1]),
      });
      CARDS.forEach((cfg, i) => {
        const card = cards[i];
        const proxy = { x: 10, y: 0 };
        gsap.to(proxy, {
          ease: "none",
          motionPath: { path: MOTION_PATH, useRadians: true },
          immediateRender: false,
          scrollTrigger: scrub(cfg.path[0], cfg.path[1]),
          onUpdate: () => {
            card.position.x = proxy.x;
            card.position.y = proxy.y + PATH_Y_OFFSET;
          },
        });
        gsap.to(card.rotation, { y: FACING.y, ease: "power2.out", immediateRender: false, scrollTrigger: scrub(cfg.rotY[0], cfg.rotY[1]) });
        gsap.to(card.rotation, { z: FACING.z, x: FACING.x, ease: "power2.out", immediateRender: false, scrollTrigger: scrub(cfg.rotXZ[0], cfg.rotXZ[1]) });
      });
    });
  };

  if (!E.S.scene) return;
  group = new THREE.Group();
  group.position.set(20.8, 11, -5);
  E.S.scene.add(group);
  buildCards();
  buildTitle();
  choreograph();
  E.refresh();
}
