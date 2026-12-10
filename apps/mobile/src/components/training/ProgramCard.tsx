import { ChevronIcon } from "@/src/components/dashboard/icons";
import {
  BodySm,
  Hero,
  Lead,
  Skeleton,
  SkeletonText,
  WarmCard,
} from "@/src/components/ui";
import { colors } from "@/src/constants/theme";
import type { AthleteProgramCard as AthleteProgramCardData } from "@hooper/api";
import { Pressable, View } from "react-native";

import { ProgressTrack } from "./ProgressTrack";

function sessionsPerWeek(card: AthleteProgramCardData): number | null {
  const { totalSessions, program } = card;
  if (totalSessions === 0 || program.weeks <= 0) return null;
  return Math.max(1, Math.round(totalSessions / program.weeks));
}

function joinMeta(parts: (string | null)[]): string {
  return parts.filter(Boolean).join(" · ");
}

type ProgramCardProps = {
  card: AthleteProgramCardData;
  onPress: () => void;
};

/** A program the athlete has started and not finished — current week,
 * session progress, and what's next. */
export function ActiveProgramCard({ card, onPress }: ProgramCardProps) {
  const {
    program,
    totalSessions,
    completedSessions,
    currentWeek,
    nextSessionName,
  } = card;
  const pct =
    totalSessions > 0
      ? Math.round((completedSessions / totalSessions) * 100)
      : 0;
  const perWeek = sessionsPerWeek(card);

  return (
    <WarmCard onPress={onPress} className="mb-3 rounded-[20px] px-5 pt-5 pb-4">
      <View className="mb-4">
        <Hero numberOfLines={2}>{program.name}</Hero>
        <BodySm className="mt-0.5" numberOfLines={1}>
          {joinMeta([
            perWeek ? `${perWeek} a week` : null,
            `Week ${currentWeek} of ${program.weeks}`,
          ])}
        </BodySm>
      </View>

      <View className="mb-2 flex-row items-center justify-between">
        <BodySm>
          {completedSessions} of {totalSessions} sessions
        </BodySm>
        <Lead style={{ color: colors.brandLightOrange }}>{pct}%</Lead>
      </View>
      <ProgressTrack pct={pct} fillColor={colors.brandLightOrange} />

      <View className="mt-4 flex-row items-center justify-between gap-3">
        <BodySm className="flex-1" numberOfLines={1}>
          {nextSessionName ? (
            <>
              Next:{" "}
              <BodySm className="text-text-primary">{nextSessionName}</BodySm>
            </>
          ) : (
            "All sessions done"
          )}
        </BodySm>
        <View className="flex-row items-center gap-1">
          <Lead style={{ color: colors.brandLightOrange }}>Continue</Lead>
          <ChevronIcon size={16} color={colors.brandLightOrange} />
        </View>
      </View>
    </WarmCard>
  );
}

/** Compact row for a program that isn't in progress — not started yet
 * ("Up next") or already finished. */
export function CompactProgramCard({
  card,
  completed = false,
  onPress,
}: ProgramCardProps & { completed?: boolean }) {
  const { program, totalSessions } = card;
  const perWeek = sessionsPerWeek(card);
  const weeks = `${program.weeks} week${program.weeks === 1 ? "" : "s"}`;
  const meta = completed
    ? joinMeta(["Completed", weeks, `${totalSessions} sessions`])
    : totalSessions === 0
      ? joinMeta([weeks, "No sessions yet"])
      : joinMeta([
          weeks,
          perWeek ? `${perWeek} a week` : null,
          `${totalSessions} sessions`,
        ]);

  return (
    <Pressable
      onPress={onPress}
      className="bg-surface-2 mb-3 flex-row items-center gap-4 rounded-[20px] px-5 py-4">
      <View className="flex-1">
        <Lead style={{ fontSize: 17 }} numberOfLines={1}>
          {program.name}
        </Lead>
        <BodySm className="mt-0.5" numberOfLines={1}>
          {meta}
        </BodySm>
      </View>
      <ChevronIcon size={16} color={colors.textTertiary} />
    </Pressable>
  );
}

/** ActiveProgramCard's shape while the home screen loads — same card, same
 * spacing, bars where the text goes. */
export function ActiveProgramCardSkeleton() {
  return (
    <WarmCard className="mb-3 rounded-[20px] px-5 pt-5 pb-4">
      <View className="mb-4">
        <SkeletonText variant="hero" width="70%" onCard />
        <SkeletonText variant="bodySm" width="45%" onCard className="mt-0.5" />
      </View>
      <View className="mb-2 flex-row items-center justify-between">
        <SkeletonText variant="bodySm" width="35%" onCard />
        <SkeletonText variant="lead" width={36} onCard />
      </View>
      <Skeleton height={5} radius={3} onCard />
      <View className="mt-4 flex-row items-center justify-between gap-3">
        <SkeletonText variant="bodySm" width="50%" onCard />
        <SkeletonText variant="lead" width={80} onCard />
      </View>
    </WarmCard>
  );
}

/** CompactProgramCard's shape while the home screen loads. */
export function CompactProgramCardSkeleton() {
  return (
    <View className="bg-surface-2 mb-3 flex-row items-center gap-4 rounded-[20px] px-5 py-4">
      <View className="flex-1">
        <SkeletonText
          variant="lead"
          width="55%"
          onCard
          style={{ height: 17 * 1.3 }}
        />
        <SkeletonText variant="bodySm" width="70%" onCard className="mt-0.5" />
      </View>
      <ChevronIcon size={16} color={colors.textDisabled} />
    </View>
  );
}
