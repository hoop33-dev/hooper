import type { Profile, RoleType } from "@/src/types/database.types";
import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "hooper-auth-profile";

/** The last profile + role loaded for a signed-in, verified user. Lets a cold
 * start with a saved session open the app straight away instead of waiting
 * on a profile fetch — the store then revalidates in the background. */
export type CachedAuthProfile = {
  userId: string;
  profile: Profile;
  primaryRole: RoleType | null;
};

export async function readAuthProfile(
  userId: string,
): Promise<CachedAuthProfile | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return null;
    const cached = JSON.parse(raw) as CachedAuthProfile;
    // Only ever reuse the cache for the account it was written for.
    return cached.userId === userId && cached.profile ? cached : null;
  } catch {
    return null;
  }
}

/** Fire-and-forget: a failed write only costs the instant cold start. */
export async function writeAuthProfile(
  entry: CachedAuthProfile,
): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(entry));
  } catch {
    // storage unavailable
  }
}

export async function clearAuthProfile(): Promise<void> {
  try {
    await AsyncStorage.removeItem(KEY);
  } catch {
    // storage unavailable
  }
}
