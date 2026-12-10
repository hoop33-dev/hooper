import { useEffect, useState } from "react";

/** False on a screen's first render, true from the next frame on. Heavy
 * content gated on it lets a pushed screen appear the moment it's tapped
 * (header + spinner) instead of the tap seeming to hang while a long list
 * renders — which is what happens when that list's data is already cached
 * and would otherwise all render in the first commit. */
export function useDeferredRender(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  return ready;
}
