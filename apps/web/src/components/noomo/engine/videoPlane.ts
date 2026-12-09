// Showreel plane: a <video> texture on a tilted plane that straightens up as the camera
// arrives, with a procedural glass "play / sound-off" badge (raycast hover + click toggles mute).
import * as THREE from "three";
import { gsap } from "./gsap";
import { at, deg, vh } from "./lib";
import type { Engine } from "./core";

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}
`;
const FRAG = /* glsl */ `
varying vec2 vUv;
uniform sampler2D texture1;
uniform vec4 res;
void main() {
  vec2 uv = vUv;
  vec2 myUV = (uv - vec2(0.5))*res.zw + vec2(0.5);
  gl_FragColor = texture2D(texture1, myUV);
}
`;

function playBadge(glass: THREE.Material) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.TorusGeometry(1.8, 0.3, 16, 64), glass));
  const coneGeo = new THREE.ConeGeometry(0.95, 0.5, 3, 1);
  coneGeo.rotateX(Math.PI / 2);
  coneGeo.rotateZ(Math.PI / 2);
  const cone = new THREE.Mesh(coneGeo, glass);
  cone.position.x = 0.18;
  g.add(cone);
  return g;
}

function soundOffBadge(glass: THREE.Material) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.TorusGeometry(2.7, 0.42, 16, 64), glass));
  [1.6, 2.6, 2.0].forEach((h, i) => {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.55, h, 0.55), glass);
    bar.position.x = (i - 1) * 0.95;
    g.add(bar);
  });
  return g;
}

export function initVideoPlane(E: Engine) {
  const scene = E.S.scene;
  const video = E.q<HTMLVideoElement>(".home-real video");
  if (!scene || !video || !E.S.glass) return;
  const glass = E.S.glass;

  const texture = E.texture(new THREE.VideoTexture(video));
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  const material = new THREE.ShaderMaterial({
    uniforms: {
      texture1: { value: texture },
      res: { value: new THREE.Vector4(1600 / 2, 900 / 2, 1, 1) },
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
  });
  video.muted = true;

  const plane = new THREE.Mesh(new THREE.PlaneGeometry(16 / 8, 9 / 8, 1), material);
  plane.position.set(23.3, 15, -4);
  plane.rotation.set(deg(-10), deg(30), 0);
  plane.visible = false;
  scene.add(plane);

  const button = new THREE.Group();
  const inner = new THREE.Group();
  button.visible = false;
  button.add(inner);
  const playMesh = playBadge(glass);
  playMesh.rotation.set(0, deg(-12), 0);
  playMesh.scale.set(0.036, 0.036, 0.036);
  const soundOff = soundOffBadge(glass);
  soundOff.scale.set(0, 0, 0);
  soundOff.rotation.set(0, deg(-12), 0);
  inner.add(playMesh, soundOff);
  inner.position.set(0.84, -0.43, 0);
  button.position.set(23.25, 15.15, -2.78);
  scene.add(button);

  E.gs(() => {
    const tl = gsap.timeline();
    tl.fromTo(plane.rotation, { x: deg(-15), y: deg(40), z: 0 }, {
      x: -0.07768455321232068,
      y: 0.010347156116085733,
      z: 0.0008054205432543054,
      duration: 1,
      ease: "power2.inOut",
      scrollTrigger: {
        trigger: document.body,
        start: at(1080),
        end: at(1260),
        scrub: true,
      },
    });
    tl.fromTo(plane.rotation, { x: deg(-15), y: deg(40), z: 0 }, { x: deg(-15), y: deg(40), z: 0 });
    tl.fromTo(plane.position, { x: 23.25, y: 15.15, z: -3 }, {
      x: 23.27, y: 15.3, z: 0, ease: "power1.inOut",
      scrollTrigger: { trigger: document.body, start: at(1120), end: at(1260), scrub: true },
    }).fromTo(plane.position, { x: 23.25, y: 15.15, z: -3 }, { x: 23.25, y: 15.15, z: -3 });
  });
  const mute = () => {
    E.gs(() => {
      gsap.fromTo(video, { volume: video.muted ? 0 : 1 }, { volume: 0, duration: 0.6, ease: "power2.inOut", onComplete: () => { video.muted = true; } });
      gsap.to(playMesh.scale, { x: 0.036, y: 0.036, z: 0.036, ease: "power2.inOut", duration: 0.6 });
      gsap.to(soundOff.scale, { x: 0, y: 0, z: 0, ease: "power2.inOut", duration: 0.6 });
    });
  };
  const unmute = () => {
    gsap.killTweensOf(video, "volume");
    video.muted = false;
    video.play().catch(() => undefined);
    E.gs(() => {
      gsap.fromTo(video, { volume: 0 }, { volume: 1, duration: 0.6, ease: "power1.inOut" });
      gsap.to(playMesh.scale, { x: 0, y: 0, z: 0, ease: "power1.inOut", duration: 0.6 });
      gsap.to(soundOff.scale, { x: 0.026, y: 0.026, z: 0.026, ease: "power1.inOut", duration: 0.6 });
    });
  };

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2(-9, -9);
  const hits = [plane, playMesh, soundOff];
  const hovering = () => {
    if (!plane.visible || !E.S.camera) return false;
    raycaster.setFromCamera(pointer, E.S.camera);
    return raycaster.intersectObjects(hits, true).length > 0;
  };
  const onMove = (e: Event) => {
    const me = e as MouseEvent;
    pointer.x = (me.clientX / window.innerWidth) * 2 - 1;
    pointer.y = -(me.clientY / window.innerHeight) * 2 + 1;
    document.body.classList.toggle("cursor-active", hovering());
  };
  const onClick = (e: Event) => {
    const target = e.target as Element | null;
    if (target?.closest?.("a, button, input, label, [role='button'], header, .cases-texts")) return;
    if (!hovering()) return;
    if (video.muted) {
      E.gs(() => gsap.to(window, { scrollTo: vh(1270), duration: 0.8, ease: "power2.inOut" }));
      unmute();
      return;
    }
    mute();
  };

  E.gs(() => {
    gsap.timeline()
      .fromTo(button.position, { x: 23.25, y: 15.15, z: -2.78 }, {
        x: 23.27, y: 15.3, z: 0.18, ease: "power1.inOut",
        scrollTrigger: { trigger: document.body, start: at(1120), end: at(1260), scrub: true },
      })
      .fromTo(button.position, { x: 23.25, y: 15.15, z: -2.78 }, { x: 23.25, y: 15.15, z: -2.78 });
    const idle = gsap.timeline({ paused: true });
    idle.to([playMesh.position, soundOff.position], { y: 0.02, ease: "sine.inOut", duration: 2.6, yoyo: true, repeat: -1 }, 0);
    idle.fromTo([playMesh.rotation, soundOff.rotation], { y: deg(-14), x: deg(-6) }, {
      y: deg(14), x: deg(6), ease: "sine.inOut", duration: 2.6, yoyo: true, repeat: -1,
    }, 0);
    E.onRange(1040, 1460, (active) => {
      plane.visible = button.visible = active;
      idle.paused(!active);
      if (active) {
        window.addEventListener("mousemove", onMove, { passive: true });
        window.addEventListener("click", onClick);
        void video.play().catch(() => undefined);
      } else {
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("click", onClick);
        document.body.classList.remove("cursor-active");
        video.pause();
        video.muted = true;
        gsap.killTweensOf([video, playMesh.scale, soundOff.scale, inner.position]);
        playMesh.scale.setScalar(0.036);
        soundOff.scale.setScalar(0);
        inner.position.set(0.84, -0.43, 0);
        pointer.set(-9, -9);
      }
    });
  });
  E.refresh();
}
