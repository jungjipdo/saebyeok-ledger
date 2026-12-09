import { gsap, ScrollSmoother, ScrollTrigger, registerGsap } from "./gsap";
import { detectDevice } from "./lib";
import { createEngine, createScene, disposeScene, startLoop, type Engine } from "./core";
import { initCameraRig } from "./camera";
import { initBackground, initLight } from "./background";
import { initCases } from "./cases";
import { initHero } from "./hero";
import { initSeoLetter } from "./seoLetter";
import { initTestimonials } from "./testimonials";
import { initVideoPlane } from "./videoPlane";
import { initAwardsScene } from "./awards";
import {
  fadeOutCasesTexts,
  hidePreloader,
  initCasesTexts,
  initHeader,
  initNews,
  initReviewsSlider,
  initServices,
  leaveTo,
} from "./dom";
import { ensureFonts } from "./textures";
import { initTheme } from "./theme";
import type { EngineHandle, EngineOptions } from "../types";

export interface MountOptions extends EngineOptions {
  /** Called if WebGL fails at runtime so the shell can fall back to the mobile flow. */
  onFallback?: () => void;
}

/** Case fly-away and route curtain both run 450 ms on this page. */
const EXIT_MS = 450;
const CURTAIN_S = 0.45;

const LABELS: Record<string, string> = {
  "/demo": "live demo",
  "/guide": "workflow",
  "/console": "console",
  "/mobile": "mobile",
  "/": "overview",
};

export function mountNoomoScene(root: HTMLElement, options: MountOptions): EngineHandle {
  registerGsap();
  ScrollTrigger.config({ ignoreMobileResize: true });
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  window.scrollTo(0, 0);

  const device = detectDevice();
  const E: Engine = createEngine(root, options, device);
  const desktop = options.mode === "desktop";
  let smoother: ScrollSmoother | null = null;

  const wrapper = E.q("#smooth-wrapper");
  const content = E.q("#smooth-content");
  if (desktop && wrapper && content) {
    smoother = ScrollSmoother.create({
      wrapper,
      content,
      smooth: 0.7,
      smoothTouch: 0,
      normalizeScroll: false,
    });
    smoother.scrollTop(0);
    smoother.paused(true);
  }

  const mainScene = E.q("#main-scene");
  const finishPreloader = () => {
    hidePreloader(E);
    smoother?.paused(false);
    E.store.act("preloaderSet", true);
  };

  // These sections are many viewports below the hero. Prepare one per idle turn
  // after the first paint. A direct scroll jump prepares them before rendering.
  const prepareLowerScenes = () => {
    if (E.destroyed || !desktop || !E.S.scene) return;
    const pending = [initVideoPlane, initTestimonials, initAwardsScene];
    let frame = 0;
    let idle = 0;
    const schedule = () => {
      if (!pending.length || E.destroyed) return;
      frame = requestAnimationFrame(() => {
        if ("requestIdleCallback" in window) {
          idle = window.requestIdleCallback(prepareOne, { timeout: 500 });
        } else {
          prepareOne();
        }
      });
    };
    const prepareOne = () => {
      if (E.destroyed) return;
      pending.shift()?.(E);
      schedule();
    };
    E.onRange(900, 2320, (active) => {
      if (active) while (pending.length) pending.shift()?.(E);
    });
    schedule();
    E.cleanups.push(() => {
      cancelAnimationFrame(frame);
      if (idle) window.cancelIdleCallback(idle);
    });
  };

  E.store.on(({ name, args }) => {
    if (name === "bunnyLoad") {
      if (E.store.preloaderDone) {
        if (mainScene) {
          E.gs(() =>
            gsap.fromTo(mainScene, { opacity: 0 }, { opacity: 1, duration: 0.5, delay: 0.1, onComplete: () => { smoother?.paused(false); } }),
          );
        }
      } else {
        finishPreloader();
        if (mainScene) E.gs(() => gsap.set(mainScene, { opacity: 1 }));
      }
    }
    if (name === "preloaderSet" && args[0] === true && !E.store.preloaderDone) {
      queueMicrotask(prepareLowerScenes);
    }
  });

  initHeader(E);

  let failed = false;
  if (desktop) {
    // listener registration order follows the original component mount order
    initSeoLetter(E);
    initLight(E);
    initCases(E);
    initBackground(E);
    initHero(E);
    initCameraRig(E);
    initCasesTexts(E);
    try {
      createScene(E);
    } catch (err) {
      failed = true;
      console.warn("[saebyeok] WebGL scene unavailable, using the flat flow.", err);
    }
    // dawn -> sunrise: scene.background, backdrop tint and the DOM tone follow the scroll
    if (!failed) {
      initTheme(E);
      startLoop(E);
    }
  } else {
    initTheme(E);
    // the mobile flow fires bunnyLoad on mount when there is no 3D scene
    E.store.act("bunnyLoad");
    void initReviewsSlider(E);
  }

  initServices(E);
  initNews(E);

  // never leave the preloader up: hard cap even if something upstream stalls
  E.timeout(() => {
    if (!E.store.preloaderDone) {
      hidePreloader(E);
      smoother?.paused(false);
      E.store.act("preloaderSet", true);
    }
  }, 2500);

  if (desktop && !failed) {
    void ensureFonts().then(() => {
      if (E.destroyed) return;
      for (const t of E.canvasTextures) t.redraw();
    });
  }

  const handle: EngineHandle = {
    destroy: () => destroy(E, smoother),
    leaveTo: (href, label) => {
      if (E.destroyed) return;
      leaveTo(E, href, label || LABELS[href] || href.replace(/^\//, ""), CURTAIN_S);
    },
    triggerCaseExit: (caseId, href) => {
      if (E.destroyed) return;
      const label = LABELS[href] || href.replace(/^\//, "");
      if (desktop && E.S.scene) {
        E.store.act("triggerGoToWork", caseId);
        smoother?.paused(true);
        fadeOutCasesTexts(E);
        E.timeout(() => leaveTo(E, href, label, CURTAIN_S), EXIT_MS);
      } else {
        leaveTo(E, href, label, CURTAIN_S);
      }
    },
    scrollToTop: () => {
      if (E.destroyed) return;
      if (smoother) smoother.scrollTo(0, true);
      else window.scrollTo({ top: 0, behavior: "smooth" });
    },
    refresh: E.refresh,
  };

  if (failed) {
    E.timeout(() => options.onFallback?.(), 0);
  }
  return handle;
}

function destroy(E: Engine, smoother: ScrollSmoother | null) {
  if (E.destroyed) return;
  E.destroyed = true;
  for (const fn of E.cleanups.splice(0).reverse()) {
    try {
      fn();
    } catch {
      /* keep tearing down */
    }
  }
  E.frameFns.length = 0;
  try {
    E.ctx.revert();
  } catch {
    E.ctx.kill();
  }
  smoother?.kill();
  ScrollSmoother.get()?.kill();
  ScrollTrigger.getAll().forEach((t) => t.kill());
  gsap.killTweensOf(window);
  E.store.clear();
  disposeScene(E);
  E.canvasTextures.length = 0;
  document.body.style.pointerEvents = "";
  document.body.classList.remove("cursor-active");
  if ("scrollRestoration" in history) history.scrollRestoration = "auto";
  window.scrollTo(0, 0);
}
