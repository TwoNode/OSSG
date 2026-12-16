"use client";

import { useSyncExternalStore } from "react";

/** The width at which the sidebar stops being a drawer (Tailwind's `lg`). */
const QUERY = "(min-width: 1024px)";

const subscribe = (onChange: () => void) => {
  const media = window.matchMedia(QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
};

export const useIsDesktop = () =>
  useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => true
  );
