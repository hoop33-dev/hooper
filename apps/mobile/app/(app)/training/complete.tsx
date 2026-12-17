import { PencilIcon } from "@/src/components/training/icons";
import {
  useOpenValueEditor,
  ValueEditorHost,
} from "@/src/components/training/ValueEditorHost";
import { WeekProgressMoment } from "@/src/components/training/WeekProgressMoment";
import {
  Button,
  Caption,
  H2,
  Meta,
  RowTitle,
  Skeleton,
  SkeletonButton,
  SkeletonGroup,
  SkeletonText,
  Slider,
} from "@/src/components/ui";
import { colors } from "@/src/constants/theme";
import { queryClient } from "@/src/lib/queryClient";
import {
  athleteHomeQuery,
  loadWeekMoment,
  sessionDetailQuery,
  type WeekMomentData,
} from "@/src/queries/training";
import { getLogsForCompletion } from "@/src/services/measurementLog.service";
import {
  completeSession,
  getLastEffortRpe,
  setSessionEffortRpe,
} from "@/src/services/sessionCompletion.service";
import { useAuthStore } from "@/src/stores/auth.store";
import type { SessionCompletionRow } from "@hooper/db";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import Svg, { Path } from "react-native-svg";

const MINUTE_SECONDS = 60;
const HOUR_SECONDS = 60 * MINUTE_SECONDS;
const DAY_SECONDS = 24 * HOUR_SECONDS;
const WEEK_SECONDS = 7 * DAY_SECONDS;
const MONTH_SECONDS = 30 * DAY_SECONDS;
const YEAR_SECONDS = 365 * DAY_SECONDS;

/** Scales up to a coarser unit as the duration grows, rather than always
 * showing raw minutes — a session left running for hours/days (e.g. an
 * unclosed completion) would otherwise render as a huge minute count that
 * wraps the stat tile onto multiple lines. */
function formatDuration(seconds: number): string {
  if (seconds < MINUTE_SECONDS) return "<1 min";
  if (seconds < 3 * HOUR_SECONDS) {
    return `${Math.round(seconds / MINUTE_SECONDS)} min`;
  }
  if (seconds < DAY_SECONDS) return `${Math.round(seconds / HOUR_SECONDS)}h`;
  if (seconds < WEEK_SECONDS) return `${Math.round(seconds / DAY_SECONDS)}d`;
  if (seconds < MONTH_SECONDS) {
    return `${Math.round(seconds / WEEK_SECONDS)}w`;
  }
  if (seconds < YEAR_SECONDS) {
    return `${Math.round(seconds / MONTH_SECONDS)}mo`;
  }
  return `${Math.round(seconds / YEAR_SECONDS)}y`;
}

function SuccessBadge() {
  return (
    <View className="border-success bg-success/10 mb-5 h-[88px] w-[88px] items-center justify-center rounded-full border-2">
      <Svg width={38} height={38} viewBox="0 0 38 38" fill="none">
        <Path
          d="M7 19l8 8 16-14"
          stroke={colors.success}
          strokeWidth={3.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </View>
  );
}

/** Longest duration the athlete can enter: a day. */
const MAX_EDIT_MINUTES = 24 * 60;

/** The duration tile: the time, with "Edit" under it opening the shared
 * bottom value editor (in minutes) — for when the athlete forgot to pause,
 * or to finish until later. A blank, zero or malformed entry keeps the
 * current time. */
function DurationStat({
  seconds,
  onChange,
}: {
  seconds: number;
  onChange: (seconds: number) => void;
}) {
  const openEditor = useOpenValueEditor();
  function edit() {
    const initialMinutes = Math.max(1, Math.round(seconds / MINUTE_SECONDS));
    openEditor({
      unitType: "Duration (minutes)",
      initialValue: initialMinutes,
      showApplyForward: false,
      onCommit: (minutes) => {
        if (minutes == null || minutes < 1) return;
        const clamped = Math.min(MAX_EDIT_MINUTES, Math.round(minutes));
        // Confirming the shown value unchanged keeps the exact timed
        // duration rather than rounding it to whole minutes.
        if (clamped === initialMinutes) return;
        onChange(clamped * MINUTE_SECONDS);
      },
      onApplyForward: () => {},
    });
  }
  return (
    <Pressable
      onPress={edit}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={`Duration ${formatDuration(seconds)}. Edit`}
      className="border-border-subtle flex-1 items-center py-4"
      style={{ borderRightWidth: 1 }}>
      <H2 className="text-center">{formatDuration(seconds)}</H2>
      <View className="mt-0.5 flex-row items-center gap-1">
        <PencilIcon size={12} color={colors.brandLightOrange} />
        <Caption style={{ color: colors.brandLightOrange }}>Edit</Caption>
      </View>
    </Pressable>
  );
}

function StatsRow({
  durationSeconds,
  onDurationChange,
  sets,
  exercises,
}: {
  durationSeconds: number;
  onDurationChange: (seconds: number) => void;
  /** Null while the (non-blocking) summary load is pending or failed. */
  sets: number | null;
  exercises: number | null;
}) {
  const stats: [string, string][] = [
    ["Sets", sets == null ? "—" : String(sets)],
    ["Exercises", exercises == null ? "—" : String(exercises)],
  ];
  return (
    <View className="bg-surface-2 mb-5 w-full flex-row overflow-hidden rounded-2xl">
      <DurationStat seconds={durationSeconds} onChange={onDurationChange} />
      {stats.map(([label, value], i) => (
        <View
          key={label}
          className="border-border-subtle flex-1 items-center py-4"
          style={{ borderRightWidth: i < 1 ? 1 : 0 }}>
          <H2 className="text-center">{value}</H2>
          <Caption className="mt-0.5">{label}</Caption>
        </View>
      ))}
    </View>
  );
}

function RpeCard({
  rpe,
  onChange,
}: {
  rpe: number | null;
  onChange: (n: number) => void;
}) {
  return (
    <View className="bg-surface-2 border-border-subtle w-full rounded-2xl border px-4.5 py-4">
      <RowTitle className="mb-0.5">How hard was it?</RowTitle>
      <Meta className="mb-3">
        {rpe === null
          ? "Rate perceived exertion · drag to set"
          : "Rate perceived exertion · 1–10"}
      </Meta>
      <Slider value={rpe ?? 6} min={1} max={10} onChange={onChange} />
    </View>
  );
}

/** While the attempt is being finalised: the static celebration renders for
 * real straight away; the session name, stats, effort card and Done button
 * are skeletons in their exact places. */
function CompleteSkeleton() {
  return (
    <SkeletonGroup className="bg-surface flex-1 px-6">
      <View className="flex-1 items-center justify-center">
        <SuccessBadge />
        <H2 className="mb-1">Session done.</H2>
        <SkeletonText variant="caption" width={140} className="mb-7" />
        <View className="bg-surface-2 mb-5 w-full flex-row overflow-hidden rounded-2xl">
          {[0, 1, 2].map((i) => (
            <View
              key={i}
              className="border-border-subtle flex-1 items-center py-4"
              style={{ borderRightWidth: i < 2 ? 1 : 0 }}>
              <SkeletonText variant="h2" width={44} onCard />
              <SkeletonText
                variant="caption"
                width={52}
                onCard
                className="mt-0.5"
              />
            </View>
          ))}
        </View>
        <View className="bg-surface-2 border-border-subtle w-full rounded-2xl border px-4.5 py-4">
          <SkeletonText
            variant="rowTitle"
            width="45%"
            onCard
            className="mb-0.5"
          />
          <SkeletonText variant="meta" width="65%" onCard className="mb-3" />
          <View style={{ height: 34 }} />
          <View className="justify-center" style={{ height: 32 }}>
            <Skeleton height={4} radius={2} onCard />
          </View>
          <View className="mt-2 flex-row items-center justify-between">
            <SkeletonText variant="caption" width={10} onCard />
            <SkeletonText variant="caption" width={16} onCard />
          </View>
        </View>
      </View>
      <View className="pb-9">
        <SkeletonButton />
      </View>
    </SkeletonGroup>
  );
}

type SessionStats = { sets: number; exercises: number };

async function loadSummaryStats(
  sessionCompletionId: string,
  sessionId: string,
  athleteProfileId: string | undefined,
) {
  const [session, logs, lastRpe] = await Promise.all([
    // Still cached from the player.
    queryClient.fetchQuery(sessionDetailQuery(sessionId)),
    getLogsForCompletion(sessionCompletionId),
    athleteProfileId ? getLastEffortRpe(athleteProfileId) : null,
  ]);
  const completedLogs = logs.filter((l) => l.status === "completed");
  // Logs are one row per measurement position, so a set tracking e.g. reps +
  // weight is two rows — count distinct (block_exercise_id, set_index) pairs.
  const completedSets = new Set(
    completedLogs.map((l) => `${l.block_exercise_id}:${l.set_index}`),
  );
  const exerciseIds = new Set(completedLogs.map((l) => l.block_exercise_id));
  return {
    sessionName: session.name,
    stats: { sets: completedSets.size, exercises: exerciseIds.size },
    lastRpe,
  };
}

function useCompletionSummary(
  sessionCompletionId: string | undefined,
  sessionId: string | undefined,
  athleteProfileId: string | undefined,
) {
  const [completion, setCompletion] = useState<SessionCompletionRow | null>(
    null,
  );
  const [sessionName, setSessionName] = useState("");
  const [stats, setStats] = useState<SessionStats | null>(null);
  const [lastRpe, setLastRpe] = useState<number | null>(null);
  const [finalizeError, setFinalizeError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!sessionCompletionId || !sessionId) return;
    let cancelled = false;

    async function run() {
      // Critical: freeze the attempt as completed the moment this screen
      // opens, so backing out before rating it (Android back / iOS swipe)
      // can't leave a session stuck in_progress after the UI has announced
      // "Session done." effort_rpe stays null until Done fills it in.
      let finalized: SessionCompletionRow;
      try {
        finalized = await completeSession(sessionCompletionId!, null);
      } catch (e) {
        if (!cancelled) {
          console.warn("Failed to finalise the session", e);
          setFinalizeError(true);
        }
        return;
      }
      // The sets just logged are now everyone's "last values".
      if (athleteProfileId)
        queryClient.removeQueries({
          queryKey: ["sessionPrefill", athleteProfileId],
        });
      if (cancelled) return;
      setCompletion(finalized);

      // Cosmetic: the name + set/exercise counts + last RPE. A failure here
      // (session renamed/deleted, flaky network) must not block the athlete
      // from rating the session and leaving — just show the stats as
      // unknown and leave the RPE slider unseeded.
      try {
        const summary = await loadSummaryStats(
          sessionCompletionId!,
          sessionId!,
          athleteProfileId,
        );
        if (cancelled) return;
        setSessionName(summary.sessionName);
        setStats(summary.stats);
        setLastRpe(summary.lastRpe);
      } catch (e) {
        if (!cancelled) console.warn("Couldn't load the session summary", e);
      }
    }

    setFinalizeError(false);
    run();
    return () => {
      cancelled = true;
    };
  }, [sessionCompletionId, sessionId, athleteProfileId, reloadKey]);

  return {
    completion,
    sessionName,
    stats,
    lastRpe,
    finalizeError,
    retry: () => setReloadKey((k) => k + 1),
  };
}

/** After Done: the "week fills up" moment, then back to the session's
 * program list — popping to it when it's already in the stack (started
 * from there), or swapping it in (resumed from the home screen), using the
 * stack's own transition either way. The moment is prepared as soon as the
 * attempt is completed, so Done can show it straight away; if it couldn't
 * be prepared, Done goes straight on. */
function useFinishFlow(
  completed: boolean,
  sessionId: string | undefined,
  athleteProfileId: string | undefined,
) {
  const router = useRouter();
  const [prepared, setPrepared] = useState<{
    programId: string;
    data: WeekMomentData | null;
  } | null>(null);
  const [showing, setShowing] = useState(false);

  useEffect(() => {
    if (!completed || !sessionId || !athleteProfileId) return;
    let cancelled = false;
    async function prepare() {
      try {
        const result = await loadWeekMoment(sessionId!, athleteProfileId!);
        if (!cancelled) setPrepared(result);
      } catch (e) {
        console.warn("Couldn't prepare the week moment", e);
      }
    }
    prepare();
    return () => {
      cancelled = true;
    };
  }, [completed, sessionId, athleteProfileId]);

  function leave() {
    if (athleteProfileId)
      void queryClient.invalidateQueries({
        queryKey: athleteHomeQuery(athleteProfileId).queryKey,
      });
    // Without the prepared moment (still loading, or it failed), the
    // session detail the player cached still names the program — so the
    // athlete lands on the same list, with the same fade.
    const programId =
      prepared?.programId ??
      (sessionId
        ? queryClient.getQueryData(sessionDetailQuery(sessionId).queryKey)
            ?.program_id
        : undefined);
    if (!programId) {
      router.replace("/(app)/player");
      return;
    }
    router.dismissTo({
      pathname: "/(app)/training/program",
      params: { programId, completed: sessionId },
    });
  }

  return {
    moment: showing ? (prepared?.data ?? null) : null,
    /** Shows the moment if there is one, otherwise leaves straight away. */
    finish: () => (prepared?.data ? setShowing(true) : leave()),
    leave,
  };
}

export default function SessionCompleteScreen() {
  const { sessionCompletionId, sessionId } = useLocalSearchParams<{
    sessionCompletionId: string;
    sessionId: string;
  }>();
  const profile = useAuthStore((s) => s.profile);
  const { completion, sessionName, stats, lastRpe, finalizeError, retry } =
    useCompletionSummary(sessionCompletionId, sessionId, profile?.id);
  const flow = useFinishFlow(!!completion, sessionId, profile?.id);
  // Starts null, then seeded from the athlete's last logged RPE (see
  // lastRpe/userTouchedRpeRef below) so a returning athlete can press Done
  // without dragging the slider when nothing's changed — RPE feeds coach
  // load monitoring, so this only ever carries forward a real prior rating,
  // never a fabricated mid-range guess.
  const [rpe, setRpe] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // The athlete's corrected duration; null keeps the timed one.
  const [editedSeconds, setEditedSeconds] = useState<number | null>(null);
  // Guards against the cosmetic lastRpe fetch overwriting a value the
  // athlete has already dragged the slider to themselves.
  const userTouchedRpeRef = useRef(false);

  useEffect(() => {
    if (!userTouchedRpeRef.current && lastRpe != null) setRpe(lastRpe);
  }, [lastRpe]);

  function handleRpeChange(n: number) {
    userTouchedRpeRef.current = true;
    setRpe(n);
  }

  async function handleDone() {
    if (!completion || submitting || rpe === null) return;
    setSubmitting(true);
    try {
      await setSessionEffortRpe(completion.id, rpe, editedSeconds ?? undefined);
      flow.finish();
    } finally {
      setSubmitting(false);
    }
  }

  if (finalizeError) {
    return (
      <View className="bg-surface flex-1 items-center justify-center px-8">
        <Caption className="mb-4 text-center">
          Couldn&apos;t save your session. Your logged sets are safe.
        </Caption>
        <Button variant="primary" size="md" onPress={retry}>
          Try again
        </Button>
      </View>
    );
  }

  if (!completion) return <CompleteSkeleton />;

  if (flow.moment)
    return <WeekProgressMoment data={flow.moment} onFinish={flow.leave} />;

  return (
    <ValueEditorHost>
      <View className="bg-surface flex-1 px-6">
        <View className="flex-1 items-center justify-center">
          <SuccessBadge />
          <H2 className="mb-1">Session done.</H2>
          <Caption className="mb-7">{sessionName || " "}</Caption>
          <StatsRow
            durationSeconds={
              editedSeconds ?? completion.active_duration_seconds ?? 0
            }
            onDurationChange={setEditedSeconds}
            sets={stats?.sets ?? null}
            exercises={stats?.exercises ?? null}
          />
          <RpeCard rpe={rpe} onChange={handleRpeChange} />
        </View>
        <View className="pb-9">
          <Button
            variant="primary"
            size="lg"
            disabled={submitting || rpe === null}
            onPress={handleDone}>
            {submitting ? <ActivityIndicator color="#fff" /> : "Done"}
          </Button>
        </View>
      </View>
    </ValueEditorHost>
  );
}
