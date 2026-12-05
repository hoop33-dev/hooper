// Deploy: supabase functions deploy signin-with-username --no-verify-jwt
//
// Resolves a username to its stored email via the admin API (never
// returned to the caller), verifies password via signInWithPassword, and
// for the "email not confirmed" case tells the client to go to the
// verify-email screen WITHOUT issuing a session — an unverified user must
// not hold one, and verifyOtp needs no session.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  // Warm-up ping: the app sends this when its splash/sign-in screen opens.
  // Booting this function is only part of a cold sign-in — after a quiet
  // spell the database and auth calls each pay a connection warm-up too —
  // so it also makes one cheap call down each path (read-only, nothing
  // returned) while the athlete is still typing.
  if (req.method === "GET") {
    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    await Promise.allSettled([
      admin.from("profiles").select("id").limit(1),
      admin.auth.admin.listUsers({ page: 1, perPage: 1 }),
    ]);
    return json(200, { ok: true });
  }

  let body: { username?: unknown; password?: unknown; coach_only?: unknown };
  try {
    body = await req.json();
  } catch {
    return json(400, { ok: false, error: "Invalid request body" });
  }

  // Per-step durations, returned in a Server-Timing header on the final
  // response so slow sign-ins can be diagnosed from the client. Durations
  // only — nothing about the account.
  const timing = stepTimer();

  const { username, password, coach_only } = body;
  const isCoachOnly = coach_only === true;

  if (typeof username !== "string" || !username.trim()) {
    return json(400, { ok: false, error: "username is required" });
  }
  if (typeof password !== "string" || !password) {
    return json(400, { ok: false, error: "password is required" });
  }

  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // Throttle: keyed per-username (targeted brute-force) and per-IP (spray).
  // Counted up-front so failures accumulate; cleared on a successful sign-in.
  const clientIp =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const userKey = `signin:user:${username.trim().toLowerCase()}`;
  const ipKey = `signin:ip:${clientIp}`;

  // Step 1: throttle + username → profile, email and roles, in one round
  // trip (see prepareSignin). Service role bypasses RLS. The full profile
  // comes back to a successful caller (it's their own — the same row they
  // can select under RLS), saving the app a profile fetch.
  const prep = await timing.step(
    "prepare",
    prepareSignin(admin, username.trim().toLowerCase(), userKey, ipKey),
  );

  if (!prep.allowed) {
    return json(200, {
      ok: false,
      error:
        "Too many sign-in attempts. Please wait a few minutes and try again.",
    });
  }

  // Clearing the throttle is housekeeping the caller doesn't need to wait
  // for — let it finish after the response when the runtime supports that.
  const clearThrottle = () =>
    runAfterResponse(
      Promise.all([
        admin.rpc("clear_signin_throttle", { p_key: userKey }),
        admin.rpc("clear_signin_throttle", { p_key: ipKey }),
      ]),
    );

  const { profile, email } = prep;
  if (!profile || !email) {
    return json(200, { ok: false, error: "Invalid username or password" });
  }

  // Step 2: verify credentials
  const { data: signInData, error: signInError } = await timing.step(
    "password",
    admin.auth.signInWithPassword({ email, password }),
  );

  if (signInError) {
    // GoTrue verifies the password BEFORE checking email confirmation.
    // "Email not confirmed" therefore means the password was correct.
    const isEmailNotConfirmed =
      signInError.message?.toLowerCase().includes("email not confirmed") ||
      (signInError as any).code === "email_not_confirmed";

    if (isEmailNotConfirmed && profile.has_real_email) {
      // Password was valid but the email is unconfirmed. Issue no session —
      // the client completes verifyOtp (which needs none) on the verify-email
      // screen, and an unverified user must never hold a session.
      await clearThrottle();
      return json(200, {
        ok: true,
        session: null,
        requires_verification: true,
        email_for_otp: email,
      });
    }

    return json(
      200,
      { ok: false, error: "Invalid username or password" },
      timing.header(),
    );
  }

  if (!signInData?.session) {
    return json(200, { ok: false, error: "Invalid username or password" });
  }

  // Step 3: enforce coach-only restriction after password is verified, so
  // attackers can't enumerate coach accounts without knowing the password.
  if (isCoachOnly && !prep.isCoach) {
    await admin.auth.admin.signOut(signInData.session.user.id);
    await clearThrottle();
    return json(200, {
      ok: false,
      error: "This sign-in is for coaches only.",
    });
  }

  await clearThrottle();

  const isVerified = !profile.has_real_email || prep.emailConfirmedAt != null;

  return json(
    200,
    {
      ok: true,
      session: signInData.session,
      requires_verification: profile.has_real_email && !isVerified,
      email_for_otp: profile.has_real_email && !isVerified ? email : null,
      profile,
      primary_role: prep.primaryRole,
    },
    timing.header(),
  );
});

// The service-role client this file creates (untyped schema, like `admin`).
// deno-lint-ignore no-explicit-any
type Admin = ReturnType<typeof createClient<any>>;

type Prepared = {
  /** False when either throttle counter is over its limit. */
  allowed: boolean;
  // deno-lint-ignore no-explicit-any
  profile: Record<string, any> | null;
  email: string | null;
  emailConfirmedAt: string | null;
  primaryRole: string | null;
  isCoach: boolean;
};

/** Throttle counters, profile, email and roles via the prepare_signin RPC —
 * one round trip, where each separate call used to pay its own connection
 * warm-up after a quiet spell. Falls back to the separate calls if the RPC
 * isn't deployed (or errors), so this function can ship before or after
 * the migration. */
async function prepareSignin(
  admin: Admin,
  username: string,
  userKey: string,
  ipKey: string,
): Promise<Prepared> {
  const { data, error } = await admin.rpc("prepare_signin", {
    p_username: username,
    p_user_key: userKey,
    p_ip_key: ipKey,
  });
  if (!error && data) {
    return {
      allowed: data.allowed === true,
      profile: data.profile ?? null,
      email: data.email ?? null,
      emailConfirmedAt: data.email_confirmed_at ?? null,
      primaryRole: data.primary_role ?? null,
      isCoach: data.is_coach === true,
    };
  }
  console.error("prepare_signin unavailable, using separate lookups", error);
  return prepareSigninSeparately(admin, username, userKey, ipKey);
}

/** The original sequence of calls, kept as prepareSignin's fallback. */
async function prepareSigninSeparately(
  admin: Admin,
  username: string,
  userKey: string,
  ipKey: string,
): Promise<Prepared> {
  const denied: Prepared = {
    allowed: true,
    profile: null,
    email: null,
    emailConfirmedAt: null,
    primaryRole: null,
    isCoach: false,
  };
  const [userAttempt, ipAttempt] = await Promise.all([
    admin.rpc("register_signin_attempt", {
      p_key: userKey,
      p_max: 10,
      p_window_seconds: 900,
    }),
    admin.rpc("register_signin_attempt", {
      p_key: ipKey,
      p_max: 30,
      p_window_seconds: 900,
    }),
  ]);
  // Fail open if the throttle infra errors — never lock everyone out.
  if (userAttempt.data === false || ipAttempt.data === false) {
    return { ...denied, allowed: false };
  }

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("*")
    .eq("username", username)
    .maybeSingle();
  if (profileError || !profile) return denied;

  const [{ data: authUserData }, { data: roles }] = await Promise.all([
    admin.auth.admin.getUserById(profile.auth_user_id),
    admin
      .from("user_roles")
      .select("role")
      .eq("profile_id", profile.id)
      .order("created_at", { ascending: true }),
  ]);
  const roleNames = (roles ?? []).map((r: { role: string }) => r.role);
  return {
    allowed: true,
    profile,
    email: authUserData?.user?.email ?? null,
    emailConfirmedAt: authUserData?.user?.email_confirmed_at ?? null,
    primaryRole: roleNames[0] ?? null,
    isCoach: roleNames.includes("coach"),
  };
}

/** Hands `work` to EdgeRuntime.waitUntil so it can finish after the response
 * is sent; awaits it where that isn't available. */
async function runAfterResponse(work: Promise<unknown>): Promise<void> {
  const runtime = (
    globalThis as {
      EdgeRuntime?: { waitUntil?: (p: Promise<unknown>) => void };
    }
  ).EdgeRuntime;
  if (runtime?.waitUntil) {
    runtime.waitUntil(work);
    return;
  }
  await work;
}

function json(status: number, body: unknown, serverTiming?: string): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
      ...(serverTiming
        ? {
            "Server-Timing": serverTiming,
            "Access-Control-Expose-Headers": "Server-Timing",
          }
        : {}),
    },
  });
}

/** Times awaited steps for a Server-Timing header ("throttle;dur=12, …"),
 * plus the total since the request was parsed. */
function stepTimer() {
  const start = performance.now();
  const entries: string[] = [];
  return {
    async step<T>(name: string, work: PromiseLike<T>): Promise<T> {
      const t = performance.now();
      try {
        return await work;
      } finally {
        entries.push(`${name};dur=${Math.round(performance.now() - t)}`);
      }
    },
    header(): string {
      return [
        ...entries,
        `total;dur=${Math.round(performance.now() - start)}`,
      ].join(", ");
    },
  };
}
