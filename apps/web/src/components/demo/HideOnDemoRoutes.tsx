"use client";

import type React from "react";
import { usePathname } from "next/navigation";

/** Routes rendered by the unified full-stage demo (they own their own chrome). */
export const DEMO_ROUTES = ["/demo", "/guide", "/console", "/mobile", "/app"] as const;

export function isDemoRoute(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return DEMO_ROUTES.some((r) => pathname === r || pathname.startsWith(`${r}/`));
}

/** Renders children everywhere except the unified demo routes. */
export function HideOnDemoRoutes({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (isDemoRoute(pathname)) return null;
  return children;
}
