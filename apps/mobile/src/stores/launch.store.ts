import { create } from "zustand";

/** Where a cold launch lands: the splash (signed out), the app (signed in)
 * or the auth stack (verify email). */
export type LaunchTarget = "splash" | "app" | "auth";

/** `cover`: the launch screen is up, matching the native splash.
 * `reveal`: it's animating away. `done`: gone for the rest of this run. */
type LaunchPhase = "cover" | "reveal" | "done";

/** Where the splash's logo sits, in window coordinates, for the badge to fly
 * to. */
type LogoRect = { x: number; y: number; width: number; height: number };

type LaunchState = {
  phase: LaunchPhase;
  /** How the reveal plays: `splash` flies the badge into the splash's logo
   * (design D), `fade` shrinks it away as the screen comes into focus (E). */
  style: "splash" | "fade" | null;
  /** The destinations that have mounted under the cover. */
  ready: Partial<Record<LaunchTarget, true>>;
  logoRect: LogoRect | null;
  videoReady: boolean;

  markReady: (target: LaunchTarget) => void;
  setLogoRect: (rect: LogoRect) => void;
  markVideoReady: () => void;
  startReveal: (style: "splash" | "fade") => void;
  finish: () => void;
};

/**
 * The cold-launch hand-off from the native splash to the first screen. Lives
 * outside React so the overlay (in the root layout) and the screens under it
 * can coordinate. Only the first launch of a run goes through it: once
 * `done`, screens show as normal.
 */
export const useLaunchStore = create<LaunchState>((set, get) => ({
  phase: "cover",
  style: null,
  ready: {},
  logoRect: null,
  videoReady: false,

  markReady: (target) => {
    if (get().phase !== "cover" || get().ready[target]) return;
    set((s) => ({ ready: { ...s.ready, [target]: true } }));
  },
  setLogoRect: (rect) => {
    if (get().phase === "cover") set({ logoRect: rect });
  },
  markVideoReady: () => {
    if (!get().videoReady) set({ videoReady: true });
  },
  startReveal: (style) => {
    if (get().phase === "cover") set({ phase: "reveal", style });
  },
  finish: () => set({ phase: "done" }),
}));
