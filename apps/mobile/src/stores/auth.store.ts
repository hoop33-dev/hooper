import {
  clearAuthProfile,
  readAuthProfile,
  writeAuthProfile,
} from "@/src/lib/authCache";
import { clearQueryCache, queryClient } from "@/src/lib/queryClient";
import { supabase } from "@/src/lib/supabase";
import { athleteHomeQuery } from "@/src/queries/training";
import { signOut as authSignOut } from "@/src/services/auth.service";
import type { Profile, RoleType } from "@/src/types/database.types";
import type { Session } from "@supabase/supabase-js";
import { create, type StateCreator } from "zustand";

type AuthStatus =
  | "loading"
  | "unauthenticated"
  | "needs_verification"
  | "authenticated";

type AuthState = {
  status: AuthStatus;
  session: Session | null;
  profile: Profile | null;
  primaryRole: RoleType | null;
  pendingVerificationEmail: string | null;

  hydrate: () => Promise<void>;
  signInComplete: (
    session: Session,
    /** Profile + role the sign-in call already returned, if it did. */
    known?: { profile: Profile | null; primaryRole: RoleType | null },
  ) => Promise<void>;
  setVerificationPending: (email: string) => void;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
};

// checkVerification=true  → check email confirmation (hydrate/refreshProfile)
// checkVerification=false → skip verification check; caller already knows it's confirmed (signInComplete)
// session is used to read email_confirmed_at/confirmed_at before falling back to getUser()
async function fetchProfileAndRole(
  userId: string,
  checkVerification: boolean,
  session?: Session | null,
): Promise<{
  profile: Profile | null;
  primaryRole: RoleType | null;
  isVerified: boolean;
  hasRealEmail: boolean;
  /** A read errored (network, server) — a null profile/role here means
   * "unknown", not "gone". */
  readFailed: boolean;
}> {
  const { data: profileData, error: profileError } = await supabase
    .from("profiles")
    .select("*")
    .eq("auth_user_id", userId)
    .maybeSingle();

  // verifyOtp and admin-created sessions include email_confirmed_at on the user
  // object. Persisted sessions also store this if it was present when setSession
  // was called. Trust it when available to avoid an extra getUser() network call.
  const sessionConfirmed = !!(
    session?.user?.email_confirmed_at ||
    (session?.user as unknown as { confirmed_at?: string })?.confirmed_at
  );

  if (!profileData) {
    // Profile unreadable (RLS timing race, trigger lag, or transient error).
    // We can't confirm has_real_email, so verify against the auth user before
    // letting an unconfirmed signup through to the app.
    let isVerified = !checkVerification || sessionConfirmed;
    if (checkVerification && !sessionConfirmed) {
      const { data: userData } = await supabase.auth.getUser();
      isVerified = userData?.user?.email_confirmed_at != null;
    }
    return {
      profile: null,
      primaryRole: null,
      isVerified,
      hasRealEmail: true,
      readFailed: !!profileError,
    };
  }

  const [{ data: roleData, error: roleError }, userResult] = await Promise.all([
    supabase
      .from("user_roles")
      .select("role")
      .eq("profile_id", profileData.id)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle(),
    // Skip getUser() when the session already tells us the email is confirmed,
    // or when the caller has already determined verification status.
    checkVerification && profileData.has_real_email && !sessionConfirmed
      ? supabase.auth.getUser()
      : null,
  ]);

  const isVerified =
    !checkVerification ||
    !profileData.has_real_email ||
    sessionConfirmed ||
    userResult?.data?.user?.email_confirmed_at != null;

  return {
    profile: profileData as unknown as Profile,
    primaryRole: (roleData?.role ?? null) as RoleType | null,
    isVerified,
    hasRealEmail: profileData.has_real_email,
    readFailed: !!roleError,
  };
}

// Module-level ref so hydrate() can unsubscribe a stale listener if called again.
let authSubscription: { unsubscribe: () => void } | null = null;

/** Side effects of landing on a verified, signed-in profile: remember it for
 * an instant next cold start, and — for athletes — start loading the home
 * screen's cards now, so they're in flight while the route changes rather
 * than only once the dashboard mounts. */
function onAuthenticated(
  session: Session,
  profile: Profile | null,
  primaryRole: RoleType | null,
): void {
  if (!profile) return;
  void writeAuthProfile({ userId: session.user.id, profile, primaryRole });
  if (primaryRole === "player")
    void queryClient.prefetchQuery(athleteHomeQuery(profile.id));
}

/** Forgets everything cached for the signed-out account. */
function onSignedOut(): void {
  void clearAuthProfile();
  void clearQueryCache();
}

const storeCreator: StateCreator<AuthState> = (set, get) => ({
  status: "loading",
  session: null,
  profile: null,
  primaryRole: null,
  pendingVerificationEmail: null,

  hydrate: async () => {
    // Subscribe BEFORE getSession() to close the race window where a session
    // change fires between the two calls and would be silently missed.
    authSubscription?.unsubscribe();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, newSession) => {
      if (event === "INITIAL_SESSION") return;

      if (!newSession) {
        onSignedOut();
        set({
          status: "unauthenticated",
          session: null,
          profile: null,
          primaryRole: null,
          pendingVerificationEmail: null,
        });
        return;
      }

      set({ session: newSession });
    });

    authSubscription = subscription;

    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session) {
      set({
        status: "unauthenticated",
        session: null,
        profile: null,
        primaryRole: null,
      });
      return;
    }

    // A verified user whose profile we've loaded before opens straight into
    // the app on the cached copy; the real fetch then runs in the background.
    const cached = await readAuthProfile(session.user.id);
    if (cached) {
      set({
        session,
        profile: cached.profile,
        primaryRole: cached.primaryRole,
        status: "authenticated",
        pendingVerificationEmail: null,
      });
      onAuthenticated(session, cached.profile, cached.primaryRole);
      void get().refreshProfile();
      return;
    }

    try {
      const { profile, primaryRole, isVerified, hasRealEmail } =
        await fetchProfileAndRole(session.user.id, true, session);

      const needsVerification = hasRealEmail && !isVerified;

      set({
        session,
        profile,
        primaryRole,
        status: needsVerification ? "needs_verification" : "authenticated",
        // Keep the verify-email screen usable (it bails when this is null).
        pendingVerificationEmail: needsVerification
          ? (session.user.email ?? get().pendingVerificationEmail ?? null)
          : null,
      });
      if (!needsVerification) onAuthenticated(session, profile, primaryRole);
    } catch {
      set({
        status: "unauthenticated",
        session: null,
        profile: null,
        primaryRole: null,
      });
    }
  },

  // Called once the caller holds a session for a confirmed email (password
  // sign-in or completed OTP). Loads profile/role and skips the getUser()
  // verification check. Unverified accounts never reach here — they route to
  // the verify-email screen via setVerificationPending() instead.
  signInComplete: async (session, known) => {
    try {
      // The sign-in edge function returns the profile and role it already
      // looked up; only fetch them when it didn't (older deployment).
      const { profile, primaryRole } =
        known?.profile && known.primaryRole
          ? known
          : await fetchProfileAndRole(session.user.id, false);

      set({
        session,
        profile,
        primaryRole,
        status: "authenticated",
        pendingVerificationEmail: null,
      });
      onAuthenticated(session, profile, primaryRole);
    } catch {
      set({
        status: "unauthenticated",
        session: null,
        profile: null,
        primaryRole: null,
      });
      throw new Error("Unable to load your profile. Please try again.");
    }
  },

  setVerificationPending: (email: string) => {
    set({
      status: "needs_verification",
      pendingVerificationEmail: email,
    });
  },

  refreshProfile: async () => {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) return;

      const { profile, primaryRole, isVerified, hasRealEmail, readFailed } =
        await fetchProfileAndRole(session.user.id, true, session);

      const needsVerification = hasRealEmail && !isVerified;

      // A failed read keeps what's already on screen rather than blanking it.
      // A clean read that finds no profile or role means it really is gone
      // (deleted, role removed) — apply that so the cached cold-start copy
      // doesn't keep the athlete in a dashboard they've lost.
      const nextProfile = readFailed ? (profile ?? get().profile) : profile;
      const nextRole = readFailed
        ? (primaryRole ?? get().primaryRole)
        : primaryRole;
      set({
        session,
        profile: nextProfile,
        primaryRole: nextRole,
        status: needsVerification ? "needs_verification" : "authenticated",
        pendingVerificationEmail: needsVerification
          ? (get().pendingVerificationEmail ?? session.user.email ?? null)
          : null,
      });
      if (needsVerification || !nextProfile) void clearAuthProfile();
      else
        void writeAuthProfile({
          userId: session.user.id,
          profile: nextProfile,
          primaryRole: nextRole,
        });
    } catch {
      // Network error — leave current status unchanged so the user can retry.
    }
  },

  signOut: async () => {
    await authSignOut();
    onSignedOut();
    set({
      status: "unauthenticated",
      session: null,
      profile: null,
      primaryRole: null,
      pendingVerificationEmail: null,
    });
  },
});

export const useAuthStore = create<AuthState>(storeCreator);
