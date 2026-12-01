import {
  getResumableSession,
  listAssignedPrograms,
} from "@/src/services/program.service";
import type { AthleteProgramCard, ResumableSession } from "@hooper/api";
import { create, type StateCreator } from "zustand";

type ProgramCardsState = {
  cardsByProfile: Record<string, AthleteProgramCard[] | undefined>;
  /** The "Finish your session" candidate per profile — null once loaded and
   * there's nothing to resume, undefined before the first load. */
  resumeByProfile: Record<string, ResumableSession | null | undefined>;
  fetchingProfileIds: Record<string, boolean>;

  /** Refreshes the cache for a profile. Cached data from a prior call stays
   * visible the whole time — this only ever adds/replaces an entry, never
   * clears one, so screens can render stale-then-fresh instead of flashing
   * a loading state on every remount (e.g. switching tabs and back). */
  load: (profileId: string) => Promise<void>;
};

const storeCreator: StateCreator<ProgramCardsState> = (set, get) => ({
  cardsByProfile: {},
  resumeByProfile: {},
  fetchingProfileIds: {},

  load: async (profileId: string) => {
    if (get().fetchingProfileIds[profileId]) return;
    set((s) => ({
      fetchingProfileIds: { ...s.fetchingProfileIds, [profileId]: true },
    }));
    try {
      const cards = await listAssignedPrograms(profileId);
      set((s) => ({
        cardsByProfile: { ...s.cardsByProfile, [profileId]: cards },
      }));
      // Scoped to the programs just loaded (assigned + active), so an attempt
      // left behind in an unassigned program never surfaces. Optional UI — a
      // failed lookup keeps whatever was showing rather than failing load().
      try {
        const resume = await getResumableSession(
          profileId,
          cards.map((c) => c.program.id),
        );
        set((s) => ({
          resumeByProfile: { ...s.resumeByProfile, [profileId]: resume },
        }));
      } catch {
        // keep the previous value
      }
    } finally {
      set((s) => {
        const next = { ...s.fetchingProfileIds };
        delete next[profileId];
        return { fetchingProfileIds: next };
      });
    }
  },
});

export const useProgramCardsStore = create<ProgramCardsState>(storeCreator);
