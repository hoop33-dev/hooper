import { BlockContent } from "@/src/components/training/BlockContent";
import { BlockProgressHeader } from "@/src/components/training/BlockProgressHeader";
import { BlockTabs } from "@/src/components/training/BlockTabs";
import { PauseOverlay } from "@/src/components/training/PauseOverlay";
import { SessionFooterNav } from "@/src/components/training/SessionFooterNav";
import { SessionPlayerSkeleton } from "@/src/components/training/SessionPlayerSkeleton";
import { SessionProgressBar } from "@/src/components/training/SessionProgressBar";
import { ValueEditorHost } from "@/src/components/training/ValueEditorHost";
import { SessionTimer } from "@/src/components/training/timer/SessionTimer";
import { TimerChip } from "@/src/components/training/timer/TimerChip";
import { Button, Caption } from "@/src/components/ui";
import { ExitGuardSheet } from "@/src/components/ui/ExitGuardSheet";
import { colors } from "@/src/constants/theme";
import { useExitGuard } from "@/src/hooks/useExitGuard";
import {
  isBlockDone,
  useSessionPlayer,
  type SetsByBlockExercise,
} from "@/src/hooks/useSessionPlayer";
import { useSessionTimersStore } from "@/src/hooks/useSessionTimers";
import { perfMark } from "@/src/lib/perfTrace";
import { isCountdownActive, isStopwatchActive } from "@/src/lib/sessionTimers";
import { useAuthStore } from "@/src/stores/auth.store";
import type { AthleteSessionDetail } from "@hooper/api";
import type { SessionCompletionRow } from "@hooper/db";
import { BlurTargetView } from "expo-blur";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState, type RefObject } from "react";
import { View } from "react-native";
import { useSharedValue } from "react-native-reanimated";

function countSets(
  session: AthleteSessionDetail,
  setsState: SetsByBlockExercise,
) {
  let doneSets = 0;
  let totalSets = 0;
  for (const block of session.blocks) {
    for (const be of block.exercises) {
      totalSets += be.sets;
      doneSets += (setsState[be.id] ?? []).filter((s) => s.done).length;
    }
  }
  return { doneSets, totalSets };
}

/** Drives the "Complete session" footer button: completing early (with
 * unlogged sets remaining) confirms first, completing with everything
 * logged skips straight through. Either way, navigation goes through
 * `exitGuard.allowLeave()` first — otherwise the exit guard's
 * `beforeRemove` listener intercepts this navigation the same as a
 * back/exit and shows the exit-session sheet instead. */
function useCompleteSessionFlow(
  player: {
    session: AthleteSessionDetail | null;
    completion: SessionCompletionRow | null;
    setsState: SetsByBlockExercise;
  },
  exitGuard: ReturnType<typeof useExitGuard>,
) {
  const { session, completion, setsState } = player;
  const router = useRouter();
  const [showConfirm, setShowConfirm] = useState(false);

  function goToCompleteScreen() {
    if (!completion || !session) return;
    exitGuard.allowLeave();
    router.replace({
      pathname: "/(app)/training/complete",
      params: { sessionCompletionId: completion.id, sessionId: session.id },
    });
  }

  function handleComplete() {
    if (!completion || !session) return;
    const { doneSets, totalSets } = countSets(session, setsState);
    if (doneSets < totalSets) {
      setShowConfirm(true);
      return;
    }
    goToCompleteScreen();
  }

  function confirmComplete() {
    setShowConfirm(false);
    goToCompleteScreen();
  }

  return {
    showConfirm,
    handleComplete,
    confirmComplete,
    cancelComplete: () => setShowConfirm(false),
  };
}

/** The two "are you sure" sheets on the player — exiting mid-session, and
 * completing with sets still unlogged. Pulled out to keep the screen lean. */
function PlayerConfirmSheets({
  loggedLabel,
  exitGuard,
  completeFlow,
}: {
  loggedLabel: string;
  exitGuard: ReturnType<typeof useExitGuard>;
  completeFlow: ReturnType<typeof useCompleteSessionFlow>;
}) {
  return (
    <>
      <ExitGuardSheet
        visible={exitGuard.visible}
        title="EXIT SESSION?"
        message={`You've logged ${loggedLabel}. Your progress is saved, but the session stays unfinished.`}
        confirmLabel="Exit session"
        cancelLabel="Keep training"
        confirmAccent={colors.brandOrange}
        onConfirm={exitGuard.confirmExit}
        onCancel={exitGuard.cancelExit}
      />
      <ExitGuardSheet
        visible={completeFlow.showConfirm}
        title="Complete session?"
        message={`You've logged ${loggedLabel}. Doing this will complete the session.`}
        confirmLabel="Complete session"
        cancelLabel="Keep training"
        confirmAccent={colors.success}
        onConfirm={completeFlow.confirmComplete}
        onCancel={completeFlow.cancelComplete}
      />
    </>
  );
}

/** TEMPORARY (perfTrace): when the player screen mounts, and when its full
 * content has committed and then painted. */
function usePerfRenderMarks(ready: boolean) {
  useEffect(() => {
    perfMark("player screen mounted (skeleton)");
  }, []);
  useEffect(() => {
    if (!ready) return;
    perfMark("player content committed");
    const frame = requestAnimationFrame(() =>
      perfMark("player content painted (next frame)"),
    );
    return () => cancelAnimationFrame(frame);
  }, [ready]);
}

/** TEMPORARY (perfTrace): when a block change has committed and painted —
 * pair with the pager's "finger lifted" mark. */
function usePerfBlockMarks(blockIdx: number) {
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    perfMark(`block ${blockIdx} committed`);
    const frame = requestAnimationFrame(() =>
      perfMark(`block ${blockIdx} painted`),
    );
    return () => cancelAnimationFrame(frame);
  }, [blockIdx]);
}

/** The session timer: its store, and whether the full-screen timer is open.
 * Opening it shows the countdown if one is going (it's what the header
 * button was showing), else a running stopwatch, else the last tab used. */
function useSessionTimerSheet() {
  const timers = useSessionTimersStore();
  const [open, setOpen] = useState(false);
  function show() {
    const { countdown, stopwatch } = timers.getState();
    if (isCountdownActive(countdown)) timers.setTab("countdown");
    else if (isStopwatchActive(stopwatch)) timers.setTab("stopwatch");
    setOpen(true);
  }
  return { timers, open, show, hide: () => setOpen(false) };
}

/** What covers the player: the pause screen and the full-screen timer, both
 * over a blur of the workout, and the exit / complete checks. `blurTarget` wraps the workout — on Android a
 * blur only sees what's inside a BlurTargetView. */
function PlayerOverlays({
  player,
  completion,
  sessionName,
  doneSets,
  totalSets,
  exitGuard,
  completeFlow,
  timerSheet,
  blurTarget,
}: {
  player: { paused: boolean; togglePause: () => void };
  completion: SessionCompletionRow;
  sessionName: string;
  doneSets: number;
  totalSets: number;
  exitGuard: ReturnType<typeof useExitGuard>;
  completeFlow: ReturnType<typeof useCompleteSessionFlow>;
  timerSheet: ReturnType<typeof useSessionTimerSheet>;
  blurTarget: RefObject<View | null>;
}) {
  return (
    <>
      {player.paused ? (
        <PauseOverlay
          sessionName={sessionName}
          completion={completion}
          doneSets={doneSets}
          totalSets={totalSets}
          onResume={player.togglePause}
          onEnd={exitGuard.requestExit}
          blurTarget={blurTarget}
        />
      ) : null}
      {timerSheet.open ? (
        <SessionTimer
          timers={timerSheet.timers}
          onClose={timerSheet.hide}
          blurTarget={blurTarget}
        />
      ) : null}
      <PlayerConfirmSheets
        loggedLabel={`${doneSets} of ${totalSets} sets`}
        exitGuard={exitGuard}
        completeFlow={completeFlow}
      />
    </>
  );
}

function PlayerLoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <View className="bg-surface flex-1 items-center justify-center px-8">
      <Caption className="mb-4 text-center">
        Couldn&apos;t load this session.
      </Caption>
      <Button variant="primary" size="md" onPress={onRetry}>
        Try again
      </Button>
    </View>
  );
}

export default function SessionPlayerScreen() {
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const profile = useAuthStore((s) => s.profile);
  const player = useSessionPlayer(sessionId, profile?.id);
  // Only guard the exit once the session has loaded — the spinner/error
  // branches render no ExitGuardSheet, so a guard there blocks Back silently.
  const exitGuard = useExitGuard(!!player.session && !player.loadError);
  const completeFlow = useCompleteSessionFlow(player, exitGuard);
  const { session, completion, blockIdx, setsState } = player;
  const curBlock = session?.blocks[blockIdx] ?? null;
  const blockScrollX = useSharedValue(0);
  const blurTarget = useRef<View>(null); // see PlayerOverlays
  const timerSheet = useSessionTimerSheet();
  usePerfRenderMarks(!!session && !!completion);
  usePerfBlockMarks(blockIdx);

  if (player.loadError) {
    return <PlayerLoadError onRetry={player.retryLoad} />;
  }

  if (!session || !curBlock || !completion) return <SessionPlayerSkeleton />;

  const doneFlags = session.blocks.map((b) => isBlockDone(b, setsState));
  const { doneSets, totalSets } = countSets(session, setsState);

  return (
    <ValueEditorHost>
      <View className="bg-surface flex-1">
        <BlurTargetView
          ref={blurTarget}
          style={{ flex: 1, backgroundColor: colors.surface }}>
          <BlockProgressHeader
            blockCount={session.blocks.length}
            scrollX={blockScrollX}
            doneFlags={doneFlags}
            pausing={player.pausing}
            onTogglePause={player.togglePause}
            onExit={exitGuard.requestExit}
            timer={
              <TimerChip timers={timerSheet.timers} onPress={timerSheet.show} />
            }
          />
          <SessionProgressBar doneSets={doneSets} totalSets={totalSets} />
          <BlockTabs
            blocks={session.blocks}
            doneFlags={doneFlags}
            onSelect={player.setBlockIdx}
            scrollX={blockScrollX}
          />
          <BlockContent
            blocks={session.blocks}
            blockIdx={blockIdx}
            setsByBlockExercise={setsState}
            onValueChange={player.setFieldValue}
            onApplyForward={player.applyValueForward}
            onSetDone={player.markSetDone}
            onSetManyDone={player.setManyDone}
            onBlockIdxChange={player.setBlockIdx}
            scrollX={blockScrollX}
          />
          <SessionFooterNav
            canGoPrev={blockIdx > 0}
            isLastBlock={blockIdx === session.blocks.length - 1}
            onPrev={() => player.goBlock(-1)}
            onNext={() => player.goBlock(1)}
            onComplete={completeFlow.handleComplete}
          />
        </BlurTargetView>
        <PlayerOverlays
          player={player}
          completion={completion}
          sessionName={session.name}
          doneSets={doneSets}
          totalSets={totalSets}
          exitGuard={exitGuard}
          completeFlow={completeFlow}
          timerSheet={timerSheet}
          blurTarget={blurTarget}
        />
      </View>
    </ValueEditorHost>
  );
}
