"use client";

import { cn } from "@/src/lib/cn";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";

const HERO_VIDEO = "/media/hero.mp4";
/** Keep in step with the `duration-700` transitions below. */
const FADE_MS = 700;

const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Autoplay can be refused (Low Power Mode, data saver): the first frame
 * still shows, which is fine for a backdrop. */
async function playQuietly(v: HTMLVideoElement) {
  try {
    await v.play();
  } catch {
    // Ignored: see above.
  }
}

/**
 * Full-screen video behind every auth/checkout screen. It lives in the
 * (auth) layout, so one <video> survives client navigations between screens
 * and keeps its frame instead of reloading from black.
 *
 * Splash (/start without a package): the video plays under a gradient that's
 * heavy where the text sits (bottom on mobile, left on web). Every other
 * screen: the video blurs and an even dark wash fades in over 0.7s, then the
 * video pauses so nothing moves behind the forms. Going back to the splash
 * runs it in reverse, playing again straight away while it unblurs.
 */
export function AuthBackdrop() {
  const pathname = usePathname();
  const params = useSearchParams();
  const splash = pathname === "/start" && !params.get("package");
  return <Backdrop splash={splash} />;
}

/** Suspense fallback for statically rendered screens, which are never the
 * splash. */
export function AuthBackdropFallback() {
  return <Backdrop splash={false} />;
}

function Backdrop({ splash }: { splash: boolean }) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (splash) {
      if (!prefersReducedMotion()) void playQuietly(v);
      return;
    }
    // Pause once the blur has finished, not before: the fade should still move.
    const t = setTimeout(() => v.pause(), v.paused ? 0 : FADE_MS);
    return () => clearTimeout(t);
  }, [splash]);

  return (
    <div
      aria-hidden="true"
      className="bg-dk-bg pointer-events-none fixed inset-0 overflow-hidden">
      <video
        ref={videoRef}
        src={HERO_VIDEO}
        muted
        loop
        playsInline
        preload="auto"
        className={cn(
          "bg-dk-bg absolute inset-0 size-full scale-[1.08] object-cover transition-[filter] duration-700 ease-out motion-reduce:transition-none",
          !splash && "blur-[10px]",
        )}
      />
      {/* The splash gradient stays put on every screen; only the dark wash
          fades over it, so the whole thing just gets darker. */}
      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(26,23,24,0.35)_0%,rgba(26,23,24,0.15)_22%,rgba(26,23,24,0.6)_42%,rgba(26,23,24,0.94)_62%,#1A1718_100%)] md:hidden" />
      <div className="absolute inset-0 hidden bg-[linear-gradient(90deg,rgba(26,23,24,0.96)_0%,rgba(26,23,24,0.9)_34%,rgba(26,23,24,0.45)_62%,rgba(26,23,24,0.2)_100%),linear-gradient(180deg,rgba(26,23,24,0.5)_0%,transparent_18%,transparent_80%,rgba(26,23,24,0.6)_100%)] md:block" />
      <div
        className={cn(
          "absolute inset-0 bg-[rgba(26,23,24,0.86)] transition-opacity duration-700 ease-out motion-reduce:transition-none",
          splash ? "opacity-0" : "opacity-100",
        )}
      />
    </div>
  );
}
