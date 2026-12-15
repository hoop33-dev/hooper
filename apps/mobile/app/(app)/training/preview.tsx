import { ContinueRestartSheet } from "@/src/components/training/ContinueRestartSheet";
import { ExerciseMediaThumbnail } from "@/src/components/training/ExerciseMediaThumbnail";
import { ChainIcon, PlayIcon } from "@/src/components/training/icons";
import {
  SessionSummaryHeader,
  SessionSummaryHeaderSkeleton,
  SessionSummaryHeaderView,
} from "@/src/components/training/SessionSummaryHeader";
import { ExerciseMediaViewer } from "@/src/components/training/videoPlayer/ExerciseMediaViewer";
import {
  BodySm,
  Button,
  Caption,
  Lead,
  RowTitle,
  ScreenHeader,
  Skeleton,
  SkeletonButton,
  SkeletonGroup,
  SkeletonText,
} from "@/src/components/ui";
import { colors } from "@/src/constants/theme";
import { useDeferredRender } from "@/src/hooks/useDeferredRender";
import { useSessionLauncher } from "@/src/hooks/useSessionLauncher";
import {
  groupSetsByVariant,
  resolveGroupStyle,
} from "@/src/lib/blockExerciseDisplay";
import { exerciseMediaItems } from "@/src/lib/exerciseMedia";
import { formatPrescription } from "@/src/lib/measurementSummary";
import { queryClient } from "@/src/lib/queryClient";
import { sequenceChainLabel } from "@/src/lib/sequenceDisplay";
import {
  lastFormResponseQuery,
  programFormQuery,
  programQuery,
  programSessionsQuery,
  sessionDetailQuery,
  sessionPrefillQuery,
} from "@/src/queries/training";
import {
  type AthleteBlock,
  type AthleteBlockExercise,
  type AthleteExercise,
  type AthleteSequence,
  type AthleteSessionDetail,
  type AthleteSessionListItem,
} from "@/src/services/program.service";
import { getInProgressCompletion } from "@/src/services/sessionCompletion.service";
import { useAuthStore } from "@/src/stores/auth.store";
import type { ProgramRow } from "@hooper/db";
import { sequenceVaries } from "@hooper/shared";
import { useQuery } from "@tanstack/react-query";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, ScrollView, View } from "react-native";
import Svg, { Path } from "react-native-svg";

type PreviewData = {
  session: AthleteSessionDetail;
  program: ProgramRow;
  /** Question count of the program's check-in form, null without one (an
   * empty form counts as none — pre-form skips it). */
  formQuestionCount: number | null;
};

/** Loads everything the preview shows — usually from cache, since the
 * program screen prefetches the session the athlete is up to and the
 * program's form, and the program row rides along on the home cards.
 * Nothing here creates a session completion — that only happens once the
 * athlete presses start. */
function usePreviewData(sessionId: string, programId: string) {
  const session = useQuery({
    ...sessionDetailQuery(sessionId),
    enabled: !!sessionId,
  });
  const program = useQuery({
    ...programQuery(programId),
    enabled: !!programId,
  });
  const form = useQuery({
    ...programFormQuery(programId),
    enabled: !!programId,
  });
  const queries = [session, program, form];

  const data: PreviewData | null =
    session.data && program.data && form.data !== undefined
      ? {
          session: session.data,
          program: program.data,
          formQuestionCount: form.data?.questions.length || null,
        }
      : null;
  // Only an error with nothing to show — a failed background refresh keeps
  // the cached preview up.
  const loadError = !data && queries.some((q) => q.isError);

  return {
    data,
    loadError,
    retry: () => {
      for (const q of queries) if (q.isError) void q.refetch();
    },
  };
}

/** The session's entry in the program screen's (cached) list — enough for
 * the header while the full tree loads. Never fetches by itself. */
function useSessionListItem(
  sessionId: string,
  programId: string,
  athleteProfileId: string | undefined,
) {
  const { data } = useQuery({
    ...programSessionsQuery(programId, athleteProfileId ?? ""),
    enabled: false,
    select: (sessions) => sessions.find((s) => s.id === sessionId),
  });
  return data;
}

/** Once the session tree is in, start loading the last logged values the
 * player pre-fills sets with — the one thing it would otherwise fetch on
 * open (besides the attempt itself, which only starts on tap). */
function useWarmPlayer(
  sessionId: string,
  athleteProfileId: string | undefined,
  sessionLoaded: boolean,
) {
  useEffect(() => {
    if (sessionLoaded && athleteProfileId)
      void queryClient.prefetchQuery(
        sessionPrefillQuery(athleteProfileId, sessionId),
      );
  }, [sessionId, athleteProfileId, sessionLoaded]);
}

/** With a check-in to come, start loading the athlete's previous answers so
 * the check-in screen can pre-fill straight away. */
function useWarmCheckIn(
  programId: string,
  athleteProfileId: string | undefined,
) {
  const { data: form } = useQuery({
    ...programFormQuery(programId),
    enabled: !!programId,
  });
  const formId = form && form.questions.length > 0 ? form.id : null;
  useEffect(() => {
    if (formId && athleteProfileId)
      void queryClient.prefetchQuery(
        lastFormResponseQuery(athleteProfileId, formId),
      );
  }, [formId, athleteProfileId]);
}

/** Whether the athlete has an unfinished attempt at this session, so the
 * footer can say "Resume" before the tap. Re-checked on focus, since coming
 * back from the player can start or finish one. Only a hint for the label —
 * the launcher re-checks on tap — so a failed lookup just reads as false. */
function useHasInProgress(sessionId: string, athleteProfileId?: string) {
  const [hasInProgress, setHasInProgress] = useState(false);
  useFocusEffect(
    useCallback(() => {
      if (!sessionId || !athleteProfileId) return;
      let cancelled = false;
      async function check() {
        try {
          const row = await getInProgressCompletion(
            sessionId,
            athleteProfileId!,
          );
          if (!cancelled) setHasInProgress(row != null);
        } catch {
          if (!cancelled) setHasInProgress(false);
        }
      }
      check();
      return () => {
        cancelled = true;
      };
    }, [sessionId, athleteProfileId]),
  );
  return hasInProgress;
}

function blockMeta(block: AthleteBlock): string {
  if (block.is_superset) {
    const rounds = block.sets ?? block.exercises[0]?.sets ?? 0;
    return `Superset, ${rounds} round${rounds === 1 ? "" : "s"}`;
  }
  const n = block.exercises.length;
  return `${n} exercise${n === 1 ? "" : "s"}`;
}

function ExerciseRow({
  blockExercise,
  exercise,
  setIndices,
  superset,
  isLast,
}: {
  blockExercise: AthleteBlockExercise;
  exercise: AthleteExercise;
  setIndices: number[];
  /** In a superset the round count lives on the block header. */
  superset: boolean;
  isLast: boolean;
}) {
  const media = useMemo(() => exerciseMediaItems(exercise), [exercise]);
  const [viewerStart, setViewerStart] = useState<number | null>(null);
  const prescription = formatPrescription(blockExercise, setIndices, superset);
  const style = resolveGroupStyle(blockExercise, setIndices);

  return (
    <View
      className="flex-row items-center gap-3 py-2.5"
      style={{
        borderBottomWidth: isLast ? 0 : 1,
        borderBottomColor: colors.borderSubtle,
      }}>
      <ExerciseMediaThumbnail items={media} onOpen={setViewerStart} />
      <View className="flex-1">
        <RowTitle>{exercise.name}</RowTitle>
        {prescription ? (
          <BodySm className="mt-0.5">{prescription}</BodySm>
        ) : null}
        {blockExercise.sequence ? (
          <SequenceChainCaption sequence={blockExercise.sequence} />
        ) : null}
        {style ? (
          <Caption className="text-brand-orange mt-0.5">
            {style.uniform ? style.name : "Style varies by set"}
          </Caption>
        ) : null}
      </View>
      <ExerciseMediaViewer
        startIndex={viewerStart}
        onClose={() => setViewerStart(null)}
        items={media}
        title={exercise.name}
        cue={exercise.description}
      />
    </View>
  );
}

/** A sequence's set-1 chain under its name, flagged when later sets swap
 * steps. */
function SequenceChainCaption({ sequence }: { sequence: AthleteSequence }) {
  return (
    <View className="mt-0.5 flex-row items-start gap-1.5">
      <View className="mt-0.5">
        <ChainIcon size={12} color={colors.brandOrange} />
      </View>
      <Caption className="flex-1" numberOfLines={2}>
        {sequenceChainLabel(sequence, 0)}
        {sequenceVaries(sequence.steps) ? (
          <Caption className="text-brand-orange"> · Varies by set</Caption>
        ) : null}
      </Caption>
    </View>
  );
}

function BlockSection({ block }: { block: AthleteBlock }) {
  const rows = block.exercises.flatMap((be) =>
    groupSetsByVariant(be).map((group, groupIndex) => ({
      key: `${be.id}-${groupIndex}`,
      be,
      group,
    })),
  );
  return (
    <View className="mt-6">
      <View className="mb-2.5 flex-row items-center justify-between">
        <View className="flex-1 flex-row items-center gap-2">
          <View
            className="h-3.5 w-[3px] rounded-full"
            style={{ backgroundColor: colors.brandOrange }}
          />
          <Lead className="text-brand-orange flex-1" numberOfLines={1}>
            {block.name}
          </Lead>
        </View>
        <Caption>{blockMeta(block)}</Caption>
      </View>
      <View className="bg-surface-2 border-border-subtle rounded-2xl border px-3.5 py-1">
        {rows.map(({ key, be, group }, i) => (
          <ExerciseRow
            key={key}
            blockExercise={be}
            exercise={group.exercise}
            setIndices={group.setIndices}
            superset={block.is_superset}
            isLast={i === rows.length - 1}
          />
        ))}
      </View>
    </View>
  );
}

function CheckInIcon() {
  return (
    <Svg
      width={12}
      height={12}
      viewBox="0 0 24 24"
      fill="none"
      stroke={colors.textTertiary}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round">
      <Path d="M9 11l3 3 8-8" />
      <Path d="M20 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
    </Svg>
  );
}

/** Sticky CTA. Says before the tap what it will do: resume an unfinished
 * attempt (the tap offers Continue/Restart), go through the check-in form
 * first, or start straight away. */
function PreviewFooter({
  formQuestionCount,
  hasInProgress,
  starting,
  onStart,
}: {
  formQuestionCount: number | null;
  hasInProgress: boolean;
  starting: boolean;
  onStart: () => void;
}) {
  const caption = hasInProgress
    ? "You have an unfinished attempt at this session"
    : formQuestionCount
      ? `Quick check-in first, ${formQuestionCount} question${formQuestionCount === 1 ? "" : "s"}`
      : null;
  const label = hasInProgress
    ? "Resume session"
    : formQuestionCount
      ? "Continue"
      : "Start session";
  return (
    <View className="border-border-subtle bg-surface border-t px-5 pt-3 pb-8">
      {caption ? (
        <View className="mb-2.5 flex-row items-center justify-center gap-1.5">
          {hasInProgress ? null : <CheckInIcon />}
          <Caption>{caption}</Caption>
        </View>
      ) : null}
      <Button
        variant="primary"
        size="lg"
        disabled={starting}
        icon={<PlayIcon size={12} color="#fff" />}
        onPress={onStart}>
        {starting ? <ActivityIndicator color="#fff" /> : label}
      </Button>
    </View>
  );
}

function PreviewBody({ data }: { data: PreviewData }) {
  const { session } = data;
  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24 }}
      className="flex-1">
      <SessionSummaryHeader session={session} />
      {session.blocks.map((block) => (
        <BlockSection key={block.id} block={block} />
      ))}
    </ScrollView>
  );
}

/** BlockSection's shape: the block's name/meta row over a card of exercise
 * rows (thumbnail tile, name, prescription). */
function BlockSectionSkeleton({ rows }: { rows: number }) {
  return (
    <View className="mt-6">
      <View className="mb-2.5 flex-row items-center justify-between">
        <View className="flex-1 flex-row items-center gap-2">
          <Skeleton className="h-3.5 w-[3px] rounded-full" />
          <SkeletonText variant="lead" width="40%" />
        </View>
        <SkeletonText variant="caption" width={70} />
      </View>
      <View className="bg-surface-2 border-border-subtle rounded-2xl border px-3.5 py-1">
        {Array.from({ length: rows }, (_, i) => (
          <View
            key={i}
            className="flex-row items-center gap-3 py-2.5"
            style={{
              borderBottomWidth: i === rows - 1 ? 0 : 1,
              borderBottomColor: colors.borderSubtle,
            }}>
            <Skeleton width={56} height={56} radius={12} onCard />
            <View className="flex-1">
              <SkeletonText variant="rowTitle" width="60%" onCard />
              <SkeletonText
                variant="bodySm"
                width="40%"
                onCard
                className="mt-0.5"
              />
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

/** The preview while the session tree loads: its real header from the
 * program screen's list entry when there is one, block sections, and the
 * start button's footer. */
function PreviewLoading({
  listItem,
}: {
  listItem: AthleteSessionListItem | undefined;
}) {
  return (
    <SkeletonGroup className="flex-1">
      <View className="flex-1 overflow-hidden px-5">
        {listItem ? (
          <SessionSummaryHeaderView
            position={listItem.position}
            name={listItem.name}
          />
        ) : (
          <SessionSummaryHeaderSkeleton />
        )}
        <BlockSectionSkeleton rows={3} />
        <BlockSectionSkeleton rows={2} />
      </View>
      <View className="border-border-subtle bg-surface border-t px-5 pt-3 pb-8">
        <SkeletonButton />
      </View>
    </SkeletonGroup>
  );
}

export default function SessionPreviewScreen() {
  const { sessionId, programId } = useLocalSearchParams<{
    sessionId: string;
    programId: string;
  }>();
  const router = useRouter();
  const profileId = useAuthStore((s) => s.profile?.id);
  const { data, loadError, retry } = usePreviewData(sessionId, programId);
  const listItem = useSessionListItem(sessionId, programId, profileId);
  const hasInProgress = useHasInProgress(sessionId, profileId);
  useWarmCheckIn(programId, profileId);
  useWarmPlayer(sessionId, profileId, !!data);
  const weekNumber = data?.session.week_number ?? listItem?.weekNumber;
  // A cached session tree would otherwise render every block before the
  // screen can appear — show header + spinner for a frame first.
  const ready = useDeferredRender();
  const launcher = useSessionLauncher(
    sessionId,
    data?.program ?? null,
    data?.formQuestionCount != null,
    profileId,
  );

  return (
    <View className="bg-surface flex-1">
      <ScreenHeader
        backLabel={weekNumber != null ? `Week ${weekNumber}` : "Back"}
        onBack={() => router.back()}
      />
      {loadError ? (
        <View className="flex-1 items-center justify-center px-8">
          <Lead className="mb-4 text-center">
            Couldn&apos;t load this session.
          </Lead>
          <Button variant="primary" size="md" onPress={retry}>
            Try again
          </Button>
        </View>
      ) : !ready || !data ? (
        <PreviewLoading listItem={listItem} />
      ) : (
        <>
          <PreviewBody data={data} />
          <PreviewFooter
            formQuestionCount={data.formQuestionCount}
            hasInProgress={hasInProgress}
            starting={launcher.starting}
            onStart={launcher.start}
          />
        </>
      )}
      <ContinueRestartSheet
        visible={launcher.pendingResume}
        onContinue={launcher.continueResume}
        onRestart={launcher.restart}
        onCancel={launcher.cancelResume}
      />
    </View>
  );
}
