import { ProgressTrack } from "@/src/components/training/ProgressTrack";
import {
  SessionRow,
  SessionRowSkeleton,
} from "@/src/components/training/SessionRow";
import {
  BodySm,
  Caption,
  Hero,
  Lead,
  Overline,
  ScreenHeader,
  Skeleton,
  SkeletonGroup,
  SkeletonText,
  WarmCard,
} from "@/src/components/ui";
import { colors } from "@/src/constants/theme";
import { useDeferredRender } from "@/src/hooks/useDeferredRender";
import { useRefetchOnFocus } from "@/src/hooks/useRefetchOnFocus";
import { queryClient } from "@/src/lib/queryClient";
import {
  programFormQuery,
  programQuery,
  programSessionsQuery,
  sessionDetailQuery,
} from "@/src/queries/training";
import { type AthleteSessionListItem } from "@/src/services/program.service";
import { useAuthStore } from "@/src/stores/auth.store";
import type { ProgramRow } from "@hooper/db";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef } from "react";
import { ScrollView, View, type LayoutChangeEvent } from "react-native";

function groupByWeek(
  sessions: AthleteSessionListItem[],
): [number, AthleteSessionListItem[]][] {
  const weeks = new Map<number, AthleteSessionListItem[]>();
  for (const s of sessions) {
    const list = weeks.get(s.weekNumber) ?? [];
    list.push(s);
    weeks.set(s.weekNumber, list);
  }
  return [...weeks.entries()];
}

/** Program header — same look as the home screen's active-program card,
 * minus the "Next" row (the list below is the next step). */
function ProgressSummaryCard({
  program,
  sessions,
  completedCount,
}: {
  program: ProgramRow;
  sessions: AthleteSessionListItem[];
  completedCount: number;
}) {
  const totalCount = sessions.length;
  const pct =
    totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
  const currentWeek =
    sessions.find((s) => s.current)?.weekNumber ??
    sessions[sessions.length - 1]?.weekNumber ??
    1;
  const perWeek =
    totalCount > 0 && program.weeks > 0
      ? Math.max(1, Math.round(totalCount / program.weeks))
      : null;
  const meta = [
    perWeek ? `${perWeek} a week` : null,
    `Week ${currentWeek} of ${program.weeks}`,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <WarmCard className="mx-5 mb-5 rounded-[20px] px-5 pt-5 pb-5">
      <Hero numberOfLines={2}>{program.name}</Hero>
      <BodySm className="mt-0.5 mb-4" numberOfLines={1}>
        {meta}
      </BodySm>
      <View className="mb-2 flex-row items-center justify-between">
        <BodySm>
          {completedCount} of {totalCount} sessions
        </BodySm>
        <Lead style={{ color: colors.brandLightOrange }}>{pct}%</Lead>
      </View>
      <ProgressTrack pct={pct} fillColor={colors.brandLightOrange} />
    </WarmCard>
  );
}

/** The program screen while it loads: the summary card (with the real name
 * when the program row is already cached) and a week of session rows. */
function ProgramDetailSkeleton({ program }: { program?: ProgramRow }) {
  const programName = program?.name;
  return (
    <SkeletonGroup className="flex-1">
      <WarmCard className="mx-5 mb-5 rounded-[20px] px-5 pt-5 pb-5">
        {programName ? (
          <Hero numberOfLines={2}>{programName}</Hero>
        ) : (
          <SkeletonText variant="hero" width="65%" onCard />
        )}
        <SkeletonText
          variant="bodySm"
          width="45%"
          onCard
          className="mt-0.5 mb-4"
        />
        <View className="mb-2 flex-row items-center justify-between">
          <SkeletonText variant="bodySm" width="35%" onCard />
          <SkeletonText variant="lead" width={36} onCard />
        </View>
        <Skeleton height={5} radius={3} onCard />
      </WarmCard>
      <View className="px-5">
        <SkeletonText variant="overline" width={60} className="mb-2.5" />
        {[0, 1, 2, 3].map((i) => (
          <SessionRowSkeleton key={i} />
        ))}
      </View>
    </SkeletonGroup>
  );
}

type CurrentRowLayout = { weekNumber: number; y: number; height: number };

/** Centres the target session (the furthest-down started/completed one —
 * see `scrollTargetSession`) in the ScrollView viewport the first time its
 * layout becomes known, so the athlete doesn't have to scroll to find where
 * they're up to.
 *
 * Deliberately avoids `measureLayout`/`measure` — with NativeWind's
 * `className` interop, `View` refs aren't guaranteed to resolve to a native
 * host component, and those APIs throw ("ref.measureLayout must be called
 * with a ref to a native component") when they don't. `onLayout` works
 * regardless, and since each week group renders as a direct child of the
 * ScrollView's content, its reported `y` is already the group's absolute
 * offset within scroll content — no ref measurement needed. */
function useScrollToSession(targetSession: AthleteSessionListItem | null) {
  const scrollViewRef = useRef<ScrollView>(null);
  const viewportHeightRef = useRef(0);
  const contentHeightRef = useRef(0);
  const weekOffsetsRef = useRef(new Map<number, number>());
  const currentRowRef = useRef<CurrentRowLayout | null>(null);
  const hasScrolledRef = useRef(false);

  const tryScroll = useCallback(() => {
    if (
      hasScrolledRef.current ||
      !targetSession ||
      !currentRowRef.current ||
      viewportHeightRef.current === 0 ||
      contentHeightRef.current === 0
    )
      return;
    const weekY = weekOffsetsRef.current.get(currentRowRef.current.weekNumber);
    if (weekY === undefined) return;
    const rowY = weekY + currentRowRef.current.y;
    hasScrolledRef.current = true;
    // Never past the real end of the content — a target near the bottom
    // would otherwise overshoot and spring back.
    const maxY = Math.max(
      0,
      contentHeightRef.current - viewportHeightRef.current,
    );
    scrollViewRef.current?.scrollTo({
      y: Math.min(
        maxY,
        Math.max(
          0,
          rowY +
            currentRowRef.current.height / 2 -
            viewportHeightRef.current / 2,
        ),
      ),
      animated: true,
    });
  }, [targetSession]);

  const onScrollViewLayout = useCallback(
    (e: LayoutChangeEvent) => {
      viewportHeightRef.current = e.nativeEvent.layout.height;
      tryScroll();
    },
    [tryScroll],
  );

  const onContentSizeChange = useCallback(
    (_w: number, h: number) => {
      contentHeightRef.current = h;
      tryScroll();
    },
    [tryScroll],
  );

  const onWeekLayout = useCallback(
    (weekNumber: number, e: LayoutChangeEvent) => {
      weekOffsetsRef.current.set(weekNumber, e.nativeEvent.layout.y);
      tryScroll();
    },
    [tryScroll],
  );

  const onCurrentRowLayout = useCallback(
    (weekNumber: number, e: LayoutChangeEvent) => {
      currentRowRef.current = {
        weekNumber,
        y: e.nativeEvent.layout.y,
        height: e.nativeEvent.layout.height,
      };
      tryScroll();
    },
    [tryScroll],
  );

  return {
    scrollViewRef,
    onScrollViewLayout,
    onContentSizeChange,
    onWeekLayout,
    onCurrentRowLayout,
  };
}

/** The furthest-down session (in list order) the athlete has started or
 * completed — where they're up to in the program. Falls back to the
 * "current" pick (the first session) when nothing has been started yet. */
function scrollTargetSession(
  sessions: AthleteSessionListItem[] | null,
): AthleteSessionListItem | null {
  if (!sessions) return null;
  for (let i = sessions.length - 1; i >= 0; i--) {
    if (sessions[i].done || sessions[i].active) return sessions[i];
  }
  return sessions.find((s) => s.current) ?? null;
}

function SessionWeekList({
  sessions,
  targetSessionId,
  celebrateSessionId,
  onWeekLayout,
  onCurrentRowLayout,
  onSessionPress,
}: {
  sessions: AthleteSessionListItem[];
  targetSessionId: string | null;
  /** The session just finished, if we've landed here from completing it. */
  celebrateSessionId?: string;
  onWeekLayout: (weekNumber: number, e: LayoutChangeEvent) => void;
  onCurrentRowLayout: (weekNumber: number, e: LayoutChangeEvent) => void;
  onSessionPress: (session: AthleteSessionListItem) => void;
}) {
  if (sessions.length === 0)
    return <Caption className="text-center">No sessions yet.</Caption>;
  return (
    <>
      {groupByWeek(sessions).map(([weekNumber, weekSessions]) => (
        <View
          key={weekNumber}
          className="mb-5"
          onLayout={(e) => onWeekLayout(weekNumber, e)}>
          <Overline className="mb-2.5">Week {weekNumber}</Overline>
          {weekSessions.map((session) => (
            <View
              key={session.id}
              onLayout={
                session.id === targetSessionId
                  ? (e) => onCurrentRowLayout(weekNumber, e)
                  : undefined
              }>
              <SessionRow
                // Re-keyed so completing another session replays it.
                key={session.id === celebrateSessionId ? "celebrate" : "row"}
                session={session}
                celebrate={session.id === celebrateSessionId}
                onPress={() => onSessionPress(session)}
              />
            </View>
          ))}
        </View>
      ))}
    </>
  );
}

/** Starts loading what the session preview will need for the session the
 * athlete is up to (its tree and the program's check-in form), so tapping
 * it opens without a wait. */
function useWarmNextSession(
  programId: string | undefined,
  sessions: AthleteSessionListItem[] | null,
) {
  const loaded = sessions !== null;
  const currentId = sessions?.find((s) => s.current)?.id;
  useEffect(() => {
    if (!programId || !loaded) return;
    void queryClient.prefetchQuery(programFormQuery(programId));
    if (currentId)
      void queryClient.prefetchQuery(sessionDetailQuery(currentId));
  }, [programId, currentId, loaded]);
}

export default function ProgramDetailScreen() {
  const { programId, completed } = useLocalSearchParams<{
    programId: string;
    /** Set when arriving from finishing this session. */
    completed?: string;
  }>();
  const router = useRouter();
  const profile = useAuthStore((s) => s.profile);
  // Both usually come from cache: the program row rides along on the home
  // cards, and the session list is prefetched from the home screen.
  const { data: program } = useQuery({
    ...programQuery(programId ?? ""),
    enabled: !!programId,
  });
  const { data: sessions = null, refetch } = useQuery({
    ...programSessionsQuery(programId ?? "", profile?.id ?? ""),
    enabled: !!programId && !!profile,
  });
  // Back from a session, the done/current flags need to catch up.
  useRefetchOnFocus(refetch, !!programId && !!profile);
  useWarmNextSession(programId, sessions);
  // Cached data would otherwise render the whole list before the screen can
  // appear — show the spinner for a frame so the tap responds instantly.
  const ready = useDeferredRender();

  const targetSession = scrollTargetSession(sessions);
  const completedCount = sessions?.filter((s) => s.done).length ?? 0;
  const {
    scrollViewRef,
    onScrollViewLayout,
    onContentSizeChange,
    onWeekLayout,
    onCurrentRowLayout,
  } = useScrollToSession(targetSession);

  return (
    <View className="bg-surface flex-1">
      <ScreenHeader backLabel="Programs" onBack={() => router.back()} />
      {!ready || !program || !sessions ? (
        <ProgramDetailSkeleton program={program} />
      ) : (
        <>
          <ProgressSummaryCard
            program={program}
            sessions={sessions}
            completedCount={completedCount}
          />
          <ScrollView
            ref={scrollViewRef}
            onLayout={onScrollViewLayout}
            onContentSizeChange={onContentSizeChange}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: 32 }}
            className="px-5">
            <SessionWeekList
              sessions={sessions}
              targetSessionId={targetSession?.id ?? null}
              celebrateSessionId={completed}
              onWeekLayout={onWeekLayout}
              onCurrentRowLayout={onCurrentRowLayout}
              onSessionPress={(session) =>
                router.push({
                  pathname: "/(app)/training/preview",
                  params: { sessionId: session.id, programId },
                })
              }
            />
          </ScrollView>
        </>
      )}
    </View>
  );
}
