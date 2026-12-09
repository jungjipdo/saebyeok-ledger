// GSAP 3.14 with the plugins the landing uses. Registration is idempotent and client-only.
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ScrollSmoother } from "gsap/ScrollSmoother";
import { ScrollToPlugin } from "gsap/ScrollToPlugin";
import { MotionPathPlugin } from "gsap/MotionPathPlugin";
import { CustomEase } from "gsap/CustomEase";
import { CURTAIN_EASE_PATH } from "./lib";

let registered = false;

export function registerGsap() {
  if (registered || typeof window === "undefined") return;
  gsap.registerPlugin(ScrollTrigger, ScrollSmoother, ScrollToPlugin, MotionPathPlugin, CustomEase);
  registered = true;
}

let curtain: ReturnType<typeof CustomEase.create> | null = null;

/** The CustomEase used by the preloader wipe and the #transition curtain. */
export function curtainEase() {
  registerGsap();
  if (!curtain) curtain = CustomEase.create("saebyeokCurtain", CURTAIN_EASE_PATH);
  return curtain;
}

export { gsap, ScrollTrigger, ScrollSmoother, CustomEase };
