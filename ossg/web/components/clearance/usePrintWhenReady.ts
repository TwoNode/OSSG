"use client";

/**
 * Opened with ?print=1 (the list's "Download result sheet", or the link in the
 * surveyor's email), the Result sheet waits for the map pictures to arrive and
 * then opens the browser's print window, where "Save as PDF" makes the file.
 */
import { useEffect } from "react";

/** Resolves once the imagery tiles have stopped arriving, or after a few seconds. */
function imageryArrived() {
  const tiles = () =>
    performance
      .getEntriesByType("resource")
      .filter((e) => e.name.includes("mt1.google.com")).length;
  return new Promise<void>((done) => {
    const started = Date.now();
    let last = -1;
    let steady = 0;
    const timer = setInterval(() => {
      const now = tiles();
      steady = now === last && now > 0 ? steady + 1 : 0;
      last = now;
      if (steady >= 3 || Date.now() - started > 8000) {
        clearInterval(timer);
        done();
      }
    }, 300);
  });
}

/** Opens the print window once `ready` and the address asks for it. */
export function usePrintWhenReady(ready: boolean) {
  useEffect(() => {
    if (!ready || new URLSearchParams(location.search).get("print") !== "1") {
      return;
    }
    let current = true;
    void imageryArrived().then(() => current && window.print());
    return () => {
      current = false;
    };
  }, [ready]);
}
