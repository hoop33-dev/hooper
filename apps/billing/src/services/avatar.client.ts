import type { Result } from "@/src/lib/result";
import { err, ok, toErrorMessage } from "@/src/lib/result";
import { createClient } from "@/src/lib/supabase/client";

/** Limits of the `avatars` bucket (20260524000000_profile_settings.sql). */
export const AVATAR_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const AVATAR_MAX_BYTES = 5 * 1024 * 1024;

const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/** Why `file` can't be used as a profile photo, or null if it can. */
export function avatarFileError(file: File): string | null {
  if (!(AVATAR_TYPES as readonly string[]).includes(file.type)) {
    return "Choose a JPG, PNG or WebP image.";
  }
  if (file.size > AVATAR_MAX_BYTES) {
    return "That image is over 5 MB. Choose a smaller one.";
  }
  return null;
}

/** Uploads a profile photo from the browser into `avatars/{profileId}/` and
 * returns its public URL. Runs client-side so the request carries the user's
 * session: the bucket's policies allow a profile's own folder and, for a
 * parent, their actively linked children's folders. The filename is
 * timestamped (as in the mobile app) so a new photo never hits a cached one. */
export async function uploadAvatar(
  profileId: string,
  file: File,
): Promise<Result<string>> {
  const invalid = avatarFileError(file);
  if (invalid) return err(invalid);
  try {
    const supabase = createClient();
    const path = `${profileId}/${Date.now()}.${EXT[file.type]}`;
    const { error } = await supabase.storage
      .from("avatars")
      .upload(path, file, { contentType: file.type, upsert: true });
    if (error) return err("Couldn't upload that photo. Please try again.");
    return ok(
      supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl,
    );
  } catch (e) {
    return err(toErrorMessage(e));
  }
}

/** Best-effort removal of a profile's older photos once a new one is saved. */
export async function removeOldAvatars(
  profileId: string,
  keepUrl: string,
): Promise<void> {
  try {
    const supabase = createClient();
    const { data } = await supabase.storage.from("avatars").list(profileId);
    const stale = (data ?? [])
      .map((f) => `${profileId}/${f.name}`)
      .filter((path) => !keepUrl.endsWith(`/${path}`));
    if (stale.length > 0) await supabase.storage.from("avatars").remove(stale);
  } catch {
    // Leftover files are harmless; the profile already points at the new one.
  }
}
