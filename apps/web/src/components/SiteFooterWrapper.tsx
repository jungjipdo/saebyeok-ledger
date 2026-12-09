"use client";

import React from "react";
import { usePathname } from "next/navigation";

export function SiteFooterWrapper({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  if (pathname === "/mobile") return null;
  return <>{children}</>;
}
