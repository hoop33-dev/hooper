/** True when `url` is a public object in the `avatars` bucket under
 * `{profileId}/`, i.e. something uploadAvatar() produced for that profile.
 * Server actions check this so a profile can't be pointed at an arbitrary
 * URL. */
export function isOwnAvatarUrl(
  url: string,
  profileId: string,
  supabaseUrl: string | undefined = process.env.NEXT_PUBLIC_SUPABASE_URL,
): boolean {
  if (!supabaseUrl) return false;
  const prefix = `${supabaseUrl.replace(/\/+$/, "")}/storage/v1/object/public/avatars/${profileId}/`;
  if (!url.startsWith(prefix)) return false;
  const name = url.slice(prefix.length);
  return /^[\w.-]+$/.test(name);
}
