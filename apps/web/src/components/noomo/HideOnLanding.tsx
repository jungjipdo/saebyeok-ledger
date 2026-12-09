"use client";

import type React from "react";
import { usePathname } from "next/navigation";

/** Renders its children everywhere except "/", where the Noomo landing owns the chrome. */
export function HideOnLanding({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname === "/") return null;
  return children;
}
