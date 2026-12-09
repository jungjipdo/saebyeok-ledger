// Shared helpers: device detection, scroll-position math, curtain ease path.
// Ported from the Noomo study module (js/lib.js) without any remote asset origin.

export interface DeviceInfo {
  isMobile: boolean;
  isTablet: boolean;
  isDesktop: boolean;
  isIos: boolean;
  isMacOS: boolean;
  isApple: boolean;
}

export function detectDevice(): DeviceInfo {
  if (typeof navigator === "undefined") {
    return { isMobile: false, isTablet: false, isDesktop: true, isIos: false, isMacOS: false, isApple: false };
  }
  const ua = navigator.userAgent;
  let isMobile = /Mobi|iPhone|iPod|Android.*Mobile|BlackBerry|IEMobile|Opera Mini|Windows Phone/i.test(ua);
  // iPadOS 13+ reports a desktop Mac UA; multi-touch gives it away.
  const ipadOs = /Macintosh/.test(ua) && typeof navigator.maxTouchPoints === "number" && navigator.maxTouchPoints > 1;
  let isTablet = !isMobile && (/iPad|Android(?!.*Mobile)|Tablet|Silk|Kindle|PlayBook/i.test(ua) || ipadOs);
  const forced = typeof location !== "undefined" ? new URLSearchParams(location.search).get("device") : null;
  if (forced === "mobile") { isMobile = true; isTablet = false; }
  if (forced === "tablet") { isMobile = false; isTablet = true; }
  if (forced === "desktop") { isMobile = false; isTablet = false; }
  const isIos = /iPad|iPhone|iPod/.test(ua) || ipadOs;
  const isMacOS = /Mac OS X/.test(ua) && !ipadOs;
  return {
    isMobile,
    isTablet,
    isDesktop: !isMobile && !isTablet,
    isIos,
    isMacOS,
    isApple: isMacOS || isIos,
  };
}

export function canUseWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
    const ok = Boolean(gl);
    // Release the probe context immediately.
    const lose = (gl as WebGLRenderingContext | null)?.getExtension("WEBGL_lose_context");
    lose?.loseContext();
    return ok;
  } catch {
    return false;
  }
}

export const DESKTOP_MIN_WIDTH = 1024;

/** Desktop 3D branch: non-touch UA, viewport wider than 1024px and WebGL available. */
export function shouldUse3D(): boolean {
  if (typeof window === "undefined") return false;
  const d = detectDevice();
  return d.isDesktop && window.innerWidth > DESKTOP_MIN_WIDTH && canUseWebGL();
}

export const vh = (n: number) => window.innerHeight * (n / 100);
export const vw = (n: number) => window.innerWidth * (n / 100);
/** Every scroll range in the original is min(vw(n), vh(n)) pixels from the top. */
export const sp = (n: number) => Math.min(vw(n), vh(n));
export const at = (n: number) => () => `${sp(n)} top`;
export const deg = (d: number) => 2 * Math.PI * (d / 360);
export const wide = () => window.innerWidth > DESKTOP_MIN_WIDTH;

/** CustomEase curve used by the preloader and the route curtain. */
export const CURTAIN_EASE_PATH = "M0,0 C0.282,0 0.364,0.53 0.446,0.676 0.522,0.812 0.606,1 1,1";

export const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
