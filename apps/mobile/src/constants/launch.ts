import { Easing } from "react-native-reanimated";

/**
 * Launch animation timings, from the Launch Animation design page (D and E).
 * Every time is in ms from the moment the reveal starts.
 */

/** The badge on the native splash: the logo at this height, centred on the
 * app's dark. Must match `imageWidth` in app.json's expo-splash-screen
 * config (150 × 10170/11929 ≈ 128). */
export const LAUNCH_BADGE_HEIGHT = 150;
export const LOGO_ASPECT = 10170 / 11929;
export const LAUNCH_BG = "#1A1718";

/** Quick ease-out used for the badge's move and shrink. */
export const BADGE_EASE = Easing.bezier(0.3, 0, 0, 1);
/** Long, soft ease-out for things settling in (the design's OUT). */
export const SETTLE_EASE = Easing.bezier(0.16, 1, 0.3, 1);
/** CSS's ease-out and ease-in, as the design uses them for fades. */
export const CSS_EASE_OUT = Easing.bezier(0, 0, 0.58, 1);
export const CSS_EASE_IN = Easing.bezier(0.42, 0, 1, 1);

// ── D · signed out: into the splash ─────────────────────────────
/** The badge shrinks and glides up into the splash's logo. */
export const D_BADGE_MS = 620;
/** The splash's own logo takes over from the badge. */
export const D_LOGO_LANDS_MS = 650;
/** The dark over the video lifts... */
export const D_DARK_MS = 800;
/** ...while the video comes into focus. */
export const D_VIDEO_FOCUS_MS = 950;
/** HOOPER, the message and Sign in come in while the logo's still moving,
 * each a little after the last. */
export const D_REST_AT_MS = 350;
export const D_REST_STAGGER_MS = [0, 48, 96] as const;
export const D_REST_FADE_MS = 300;
export const D_REST_DRIFT_MS = 380;
export const D_REST_DRIFT = 6;
export const D_DONE_MS = 1000;

// ── E · signed in: straight to home ─────────────────────────────
/** The launch dark lifts off the home screen. */
export const E_DARK_MS = 600;
/** The badge fades and shrinks away. */
export const E_BADGE_FADE_MS = 380;
export const E_BADGE_SHRINK_MS = 520;
export const E_BADGE_SCALE = 0.55;
/** The home comes into focus from a light blur (iOS). */
export const E_FOCUS_DELAY_MS = 120;
export const E_FOCUS_MS = 480;
export const E_DONE_MS = 700;

// ── Hand-off ────────────────────────────────────────────────────
/** After the app's screens mount, wait out the root stack's fade (the
 * redirect from / to the role's home) before revealing. */
export const APP_SETTLE_MS = 350;
/** How long the splash waits for the video's first frame before going
 * without it. */
export const VIDEO_WAIT_MS = 600;
/** Never hold the launch screen longer than this after the app is ready,
 * whatever hasn't reported in. */
export const LAUNCH_MAX_HOLD_MS = 2500;
