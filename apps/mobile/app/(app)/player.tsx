import {
  DashboardHeader,
  DashboardHeaderSkeleton,
  DashboardLayout,
} from "@/src/components/dashboard";
import {
  ActiveProgramCard,
  ActiveProgramCardSkeleton,
  CompactProgramCard,
  CompactProgramCardSkeleton,
} from "@/src/components/training/ProgramCard";
import { ResumeSessionCard } from "@/src/components/training/ResumeSessionCard";
import {
  Body,
  Overline,
  SkeletonGroup,
  SkeletonText,
} from "@/src/components/ui";
import { colors } from "@/src/constants/theme";
import { useDashboardUser } from "@/src/hooks/useDashboardUser";
import { useRefetchOnFocus } from "@/src/hooks/useRefetchOnFocus";
import { perfStart } from "@/src/lib/perfTrace";
import { athleteHomeQuery, prefetchFromHome } from "@/src/queries/training";
import { useAuthStore } from "@/src/stores/auth.store";
import type { AthleteProgramCard as AthleteProgramCardData } from "@hooper/api";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";

type ProgramGroups = {
  active: AthleteProgramCardData[];
  upNext: AthleteProgramCardData[];
  completed: AthleteProgramCardData[];
};

/** Started-and-unfinished → Active; nothing started → Up next; every session
 * completed → Completed. */
function groupPrograms(cards: AthleteProgramCardData[]): ProgramGroups {
  const groups: ProgramGroups = { active: [], upNext: [], completed: [] };
  for (const card of cards) {
    const finished =
      card.totalSessions > 0 && card.completedSessions >= card.totalSessions;
    const started = card.completedSessions > 0 || card.activeSessionCount > 0;
    if (finished) groups.completed.push(card);
    else if (started) groups.active.push(card);
    else groups.upNext.push(card);
  }
  return groups;
}

function ProgramsSection({
  cards,
  onCardPress,
}: {
  cards: AthleteProgramCardData[];
  onCardPress: (programId: string) => void;
}) {
  if (cards.length === 0)
    return (
      <View className="px-5 pt-10">
        <Body className="text-center">No programs assigned yet.</Body>
      </View>
    );

  const { active, upNext, completed } = groupPrograms(cards);
  return (
    <View className="px-5">
      {active.length > 0 ? (
        <View className="mb-4">
          <Overline className="mb-2.5">
            {active.length === 1 ? "Active program" : "Active programs"}
          </Overline>
          {active.map((card) => (
            <ActiveProgramCard
              key={card.program.id}
              card={card}
              onPress={() => onCardPress(card.program.id)}
            />
          ))}
        </View>
      ) : null}
      {upNext.length > 0 ? (
        <View className="mb-4">
          <Overline className="mb-2.5">Up next</Overline>
          {upNext.map((card) => (
            <CompactProgramCard
              key={card.program.id}
              card={card}
              onPress={() => onCardPress(card.program.id)}
            />
          ))}
        </View>
      ) : null}
      {completed.length > 0 ? (
        <View className="mb-4">
          <Overline className="mb-2.5">Completed</Overline>
          {completed.map((card) => (
            <CompactProgramCard
              key={card.program.id}
              card={card}
              completed
              onPress={() => onCardPress(card.program.id)}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** The home screen's programs while they load: one active card and two
 * compact ones, under their section labels. */
function ProgramsSectionSkeleton() {
  return (
    <SkeletonGroup className="px-5">
      <View className="mb-4">
        <SkeletonText variant="overline" width={110} className="mb-2.5" />
        <ActiveProgramCardSkeleton />
      </View>
      <View className="mb-4">
        <SkeletonText variant="overline" width={70} className="mb-2.5" />
        <CompactProgramCardSkeleton />
        <CompactProgramCardSkeleton />
      </View>
    </SkeletonGroup>
  );
}

export default function PlayerDashboard() {
  const user = useDashboardUser();
  const profile = useAuthStore((s) => s.profile);
  const router = useRouter();
  // Cached cards (from this session, or persisted from the last one) render
  // immediately and refresh quietly behind; a spinner shows only when there's
  // nothing cached at all. Usually already in flight from sign-in.
  const { data: home, refetch } = useQuery({
    ...athleteHomeQuery(profile?.id ?? ""),
    enabled: !!profile,
  });
  const cards = home?.cards;
  const resume = home?.resume;
  const [refreshing, setRefreshing] = useState(false);

  // Returning from the player — partway through or finished — updates the
  // resume card and progress straight away.
  useRefetchOnFocus(refetch, !!profile);

  // Warm the program/session the athlete is most likely to open next.
  useEffect(() => {
    if (profile && home) prefetchFromHome(profile.id, home);
  }, [profile, home]);

  async function onRefresh() {
    if (!profile) return;
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  }

  function resumeSession(sessionId: string) {
    perfStart("resume tapped");
    router.push({
      pathname: "/(app)/training/play",
      params: { sessionId },
    });
  }

  function goToProgram(programId: string) {
    router.push({
      pathname: "/(app)/training/program",
      params: { programId },
    });
  }

  return (
    <DashboardLayout role="player" activeTab="dashboard">
      {user ? (
        <ScrollView
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.textTertiary}
            />
          }
          contentContainerStyle={{ paddingBottom: 24 }}>
          <DashboardHeader
            role="player"
            firstName={user.firstName}
            initials={user.initials}
            imageUrl={user.avatarUrl}
          />
          {cards === undefined ? (
            <ProgramsSectionSkeleton />
          ) : (
            <>
              {resume ? (
                <ResumeSessionCard
                  session={resume}
                  onResume={() => resumeSession(resume.sessionId)}
                />
              ) : null}
              <ProgramsSection cards={cards} onCardPress={goToProgram} />
            </>
          )}
        </ScrollView>
      ) : (
        <SkeletonGroup>
          <DashboardHeaderSkeleton />
          <ProgramsSectionSkeleton />
        </SkeletonGroup>
      )}
    </DashboardLayout>
  );
}
