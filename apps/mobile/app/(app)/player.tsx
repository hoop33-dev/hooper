import { DashboardHeader, DashboardLayout } from "@/src/components/dashboard";
import {
  ActiveProgramCard,
  CompactProgramCard,
} from "@/src/components/training/ProgramCard";
import { ResumeSessionCard } from "@/src/components/training/ResumeSessionCard";
import { Body, Overline } from "@/src/components/ui";
import { colors } from "@/src/constants/theme";
import { useDashboardUser } from "@/src/hooks/useDashboardUser";
import { useAuthStore } from "@/src/stores/auth.store";
import { useProgramCardsStore } from "@/src/stores/programCards.store";
import type { AthleteProgramCard as AthleteProgramCardData } from "@hooper/api";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  View,
} from "react-native";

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

export default function PlayerDashboard() {
  const user = useDashboardUser();
  const profile = useAuthStore((s) => s.profile);
  const router = useRouter();
  const cards = useProgramCardsStore((s) =>
    profile ? s.cardsByProfile[profile.id] : undefined,
  );
  const resume = useProgramCardsStore((s) =>
    profile ? s.resumeByProfile[profile.id] : undefined,
  );
  const loadCards = useProgramCardsStore((s) => s.load);
  const [refreshing, setRefreshing] = useState(false);

  // Cached cards from a previous visit render immediately; this just
  // refreshes the cache quietly in the background, so switching tabs and
  // back doesn't flash a loading spinner over data we already have. On focus
  // (not just mount) so returning from the player — partway through or
  // finished — updates the resume card and progress straight away.
  useFocusEffect(
    useCallback(() => {
      if (profile) loadCards(profile.id);
    }, [profile, loadCards]),
  );

  async function onRefresh() {
    if (!profile) return;
    setRefreshing(true);
    await loadCards(profile.id);
    setRefreshing(false);
  }

  function resumeSession(sessionId: string) {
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
            <ActivityIndicator
              color={colors.textTertiary}
              style={{ marginTop: 48 }}
            />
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
        <View className="flex-1" />
      )}
    </DashboardLayout>
  );
}
