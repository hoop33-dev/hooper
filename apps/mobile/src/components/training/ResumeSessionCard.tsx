import { BodySm, Button, Hero, Overline } from "@/src/components/ui";
import { colors } from "@/src/constants/theme";
import { formatElapsedShort } from "@/src/lib/formatElapsed";
import type { ResumableSession } from "@hooper/api";
import { Pressable, View } from "react-native";

import { ProgressTrack } from "./ProgressTrack";

// Warm orange-tinted surface so the card reads as "in progress" without a
// border.
const CARD_BG = "rgba(241,88,37,0.14)";

type ResumeSessionCardProps = {
  session: ResumableSession;
  onResume: () => void;
};

/** "Finish your session" — the athlete's most recently started, unfinished
 * session, with one tap straight back into the player. */
export function ResumeSessionCard({
  session,
  onResume,
}: ResumeSessionCardProps) {
  const {
    sessionName,
    weekNumber,
    position,
    programName,
    startedAt,
    doneSets,
    totalSets,
  } = session;
  const pct = totalSets > 0 ? Math.round((doneSets / totalSets) * 100) : 0;

  return (
    <View className="mb-6 px-5">
      <Overline className="mb-2.5" style={{ color: colors.brandOrange }}>
        Finish your session
      </Overline>
      <Pressable
        onPress={onResume}
        className="rounded-[20px] px-5 pt-5 pb-5"
        style={{ backgroundColor: CARD_BG }}>
        <View className="mb-4">
          <View>
            <Hero numberOfLines={2}>{sessionName}</Hero>
            <BodySm className="mt-0.5" numberOfLines={1}>
              Week {weekNumber}, Session {position + 1}
              {programName ? ` · ${programName}` : ""}
            </BodySm>
          </View>
        </View>

        <View className="mb-2 flex-row items-center justify-between">
          <BodySm style={{ color: colors.brandOrange }}>
            Started {formatElapsedShort(startedAt)} ago
          </BodySm>
          <BodySm>
            {doneSets} of {totalSets} sets
          </BodySm>
        </View>
        <ProgressTrack
          pct={pct}
          fillColor={colors.brandOrange}
          trackColor="rgba(255,255,255,0.1)"
        />

        <Button variant="primary" size="lg" className="mt-5" onPress={onResume}>
          Resume session
        </Button>
      </Pressable>
    </View>
  );
}
