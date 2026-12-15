-- prepare_signin: everything signin-with-username needs before the password
-- check, in one round trip.
--
-- The edge function used to make these calls one after another: two
-- register_signin_attempt RPCs, a profiles lookup, an admin getUserById (for
-- the email) and a user_roles lookup. After a quiet spell each of those
-- separately paid Supabase's connection warm-up — measured at up to 3s for
-- a single call — so a first sign-in took several seconds. One call pays it
-- once.
--
-- Semantics match the old sequence exactly:
--   * both throttle counters are incremented first, before anything about
--     the username is read, so failed attempts still accumulate;
--   * if either counter is over its limit, nothing else is returned;
--   * an unknown username returns allowed=true with a null profile (the
--     caller answers "Invalid username or password" as before).
--
-- Service role only: it reads auth.users and must never be callable by
-- clients.

CREATE OR REPLACE FUNCTION prepare_signin(
  p_username text,
  p_user_key text,
  p_ip_key   text
)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_ok   boolean;
  v_ip_ok     boolean;
  v_profile   profiles;
  v_email     text;
  v_confirmed timestamptz;
  v_role      text;
  v_is_coach  boolean;
BEGIN
  v_user_ok := register_signin_attempt(p_user_key, 10, 900);
  v_ip_ok := register_signin_attempt(p_ip_key, 30, 900);
  IF NOT (v_user_ok AND v_ip_ok) THEN
    RETURN jsonb_build_object('allowed', false);
  END IF;

  SELECT * INTO v_profile FROM profiles WHERE username = p_username;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('allowed', true, 'profile', NULL);
  END IF;

  SELECT u.email, u.email_confirmed_at
    INTO v_email, v_confirmed
  FROM auth.users u
  WHERE u.id = v_profile.auth_user_id;

  SELECT r.role INTO v_role
  FROM user_roles r
  WHERE r.profile_id = v_profile.id
  ORDER BY r.created_at
  LIMIT 1;

  SELECT EXISTS (
    SELECT 1 FROM user_roles r
    WHERE r.profile_id = v_profile.id AND r.role = 'coach'
  ) INTO v_is_coach;

  RETURN jsonb_build_object(
    'allowed', true,
    'profile', to_jsonb(v_profile),
    'email', v_email,
    'email_confirmed_at', v_confirmed,
    'primary_role', v_role,
    'is_coach', v_is_coach
  );
END;
$$;

REVOKE ALL ON FUNCTION prepare_signin(text, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION prepare_signin(text, text, text) TO service_role;
