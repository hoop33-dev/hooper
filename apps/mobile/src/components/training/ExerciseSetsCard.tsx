import { ChevronIcon } from "@/src/components/dashboard/icons";
import { BodySm, Caption, H4, Meta, Title } from "@/src/components/ui";
import { colors, radii } from "@/src/constants/theme";
import { sortByUnitTypePriority } from "@/src/constants/unitTypes";
import { useCelebration } from "@/src/hooks/useCelebration";
import {
  groupSetsByVariant,
  resolveGroupStyle,
  resolveSetStyle,
} from "@/src/lib/blockExerciseDisplay";
import { exerciseMediaItems } from "@/src/lib/exerciseMedia";
import type { AthleteBlockExercise, AthleteExercise } from "@hooper/api";
import type { BlockExerciseMeasurementRow } from "@hooper/db";
import { useEffect, useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import Animated, {
  cubicBezier,
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { Path, Svg } from "react-native-svg";

import { ExerciseMediaThumbnail, mediaSummary } from "./ExerciseMediaThumbnail";
import { NoteIcon } from "./icons";
import { useOpenValueEditor } from "./ValueEditorHost";
import { ExerciseMediaViewer } from "./videoPlayer/ExerciseMediaViewer";

const EASE_OUT = Easing.out(Easing.cubic);
/** The same ease-out-cubic, for CSS transitions. */
const EASE_OUT_CSS = cubicBezier(0.33, 1, 0.68, 1);

// Performance: a session renders dozens of set rows at once, so a row holds
// no animation state at rest. Its fade and value colour are CSS transitions
// (no per-row hooks), and the one-shot completion effects — field flash,
// done disc, tick redraw — mount only while they play (useCelebration).

// Row (Part 1 baseline) — always plays, with or without reduced motion.
const FIELD_TEXT_FADE_DURATION = 260;
const ROW_FADE_DURATION = 280;
const ROW_FADE_OPACITY = 0.5;

// Field flash (Part 1 effect layer) — dropped under reduced motion.
const FLASH_DURATION = 340;
const FLASH_STAGGER = 70;
const FLASH_BG = "rgba(56,161,105,0.22)";
const FLASH_BORDER = "rgba(56,161,105,0.55)";
const FIELD_RADIUS = 8;

// Done control (Part 2) — dropped under reduced motion.
const DONE_SIZE = 38;
const DISC_STEP1_DURATION = 79; // 18% of 440ms
const DISC_STEP2_DURATION = 150; // 52% - 18% of 440ms
const DISC_STEP3_DURATION = 211; // 100% - 52% of 440ms

const TICK_VIEWBOX = 16;
const TICK_PATH = "M13.333 4L6 11.333L2.667 8";
const TICK_PATH_LENGTH = 15.08;
const TICK_SCALE_DELAY = 240;
const TICK_SCALE_DURATION = 260;
const TICK_STROKE_DELAY = 280;
const TICK_STROKE_DURATION = 240;
const TICK_OPACITY_DURATION = TICK_SCALE_DURATION * 0.6;

// Tick-all button (Part 3 — "mark/unmark everything in this group at once").
// Shown beside an exercise/round's done count; a persistent toggle rather
// than something that appears/disappears.
const TICK_ALL_SIZE = 34;
// Same chevron as TICK_PATH, shifted +5 on x so the two overlap like a
// "done all" glyph, in a wider viewBox that fits both.
const DOUBLE_TICK_VIEWBOX = "0 0 20 16";
const DOUBLE_TICK_FRONT_PATH = "M18.333 4L11 11.333L7.667 8";

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** Absolutely-positioned green pulse over a field, staggered by its index in
 * the row (Part 1 — "field settle"). Plays once on mount; FieldBox mounts it
 * only for the completion moment, never under reduced motion (the field's
 * own 260ms colour transition still plays). */
function FieldFlashPulse({ index }: { index: number }) {
  const opacity = useSharedValue(0);

  useEffect(() => {
    opacity.value = withSequence(
      withDelay(index * FLASH_STAGGER, withTiming(1, { duration: 0 })),
      withTiming(0, { duration: FLASH_DURATION, easing: EASE_OUT }),
    );
  }, [index, opacity]);

  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          borderRadius: FIELD_RADIUS,
          borderWidth: 1,
          backgroundColor: FLASH_BG,
          borderColor: FLASH_BORDER,
        },
        style,
      ]}
    />
  );
}

/** The flex-row holding a set's fields + done button — eases to 50% opacity
 * over 280ms when the set completes, instead of snapping. Always plays
 * (reduced motion or not) since this alone is what settles the row into its
 * correct completed look. Shared by plain exercises and supersets. */
export function SetFieldRow({
  done,
  children,
}: {
  done: boolean;
  children: React.ReactNode;
}) {
  return (
    <Animated.View
      className="flex-row items-center gap-2"
      style={{
        opacity: done ? ROW_FADE_OPACITY : 1,
        transitionProperty: "opacity",
        transitionDuration: ROW_FADE_DURATION,
        transitionTimingFunction: EASE_OUT_CSS,
      }}>
      {children}
    </Animated.View>
  );
}

/** The green disc behind the done-button's tick (Part 2 — "dot-to-tick
 * flip"): snaps in small, expands to fill the circle, holds, then fades out
 * in place. Plays once on mount — SetDoneButton mounts it only for the
 * completion moment, never under reduced motion. */
function DoneDiscBurst() {
  const scale = useSharedValue(0.18);
  const opacity = useSharedValue(0);

  useEffect(() => {
    scale.value = withSequence(
      withTiming(0.3, { duration: DISC_STEP1_DURATION, easing: EASE_OUT }),
      withTiming(1, { duration: DISC_STEP2_DURATION, easing: EASE_OUT }),
    );
    opacity.value = withSequence(
      withTiming(1, { duration: DISC_STEP1_DURATION, easing: EASE_OUT }),
      withDelay(
        DISC_STEP2_DURATION,
        withTiming(0, { duration: DISC_STEP3_DURATION, easing: EASE_OUT }),
      ),
    );
  }, [scale, opacity]);

  const style = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: "absolute",
          top: 0,
          left: 0,
          width: DONE_SIZE,
          height: DONE_SIZE,
          borderRadius: radii.full,
          backgroundColor: colors.success,
        },
        style,
      ]}
    />
  );
}

/** The done-button's check mark at rest: fully drawn, orange before
 * completion and green after. */
function CheckTick({ size, color }: { size: number; color: string }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox={`0 0 ${TICK_VIEWBOX} ${TICK_VIEWBOX}`}
      fill="none">
      <Path
        d={TICK_PATH}
        stroke={color}
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** The check mark's completion moment: re-draws itself under a scale pop —
 * the "confirmation stamp" that lands as the disc behind it fades out. Plays
 * once on mount and ends exactly as CheckTick looks, which replaces it when
 * the moment is over. Kept separate from the shared CheckIcon (used
 * elsewhere with no animation). */
function CheckTickStamp({ size, color }: { size: number; color: string }) {
  const scale = useSharedValue(0.35);
  const opacity = useSharedValue(0);
  const strokeOffset = useSharedValue(TICK_PATH_LENGTH);

  useEffect(() => {
    scale.value = withDelay(
      TICK_SCALE_DELAY,
      withSequence(
        withTiming(1.12, {
          duration: TICK_SCALE_DURATION * 0.6,
          easing: EASE_OUT,
        }),
        withTiming(1, {
          duration: TICK_SCALE_DURATION * 0.4,
          easing: EASE_OUT,
        }),
      ),
    );
    opacity.value = withDelay(
      TICK_SCALE_DELAY,
      withTiming(1, { duration: TICK_OPACITY_DURATION, easing: EASE_OUT }),
    );
    strokeOffset.value = withDelay(
      TICK_STROKE_DELAY,
      withTiming(0, { duration: TICK_STROKE_DURATION, easing: EASE_OUT }),
    );
  }, [scale, opacity, strokeOffset]);

  const containerStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));
  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: strokeOffset.value,
  }));

  return (
    <Animated.View style={containerStyle}>
      <Svg
        width={size}
        height={size}
        viewBox={`0 0 ${TICK_VIEWBOX} ${TICK_VIEWBOX}`}
        fill="none">
        <AnimatedPath
          d={TICK_PATH}
          stroke={color}
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={[TICK_PATH_LENGTH, TICK_PATH_LENGTH]}
          animatedProps={animatedProps}
        />
      </Svg>
    </Animated.View>
  );
}

/** Long enough for the slowest one-shot to finish: the tick's stroke
 * (delay + duration) and the last field's staggered flash. */
const TICK_CELEBRATION_MS = TICK_STROKE_DELAY + TICK_STROKE_DURATION + 40;
const FLASH_CELEBRATION_MS = (index: number) =>
  index * FLASH_STAGGER + FLASH_DURATION + 40;

function DoubleCheckIcon({ size, color }: { size: number; color: string }) {
  return (
    <Svg
      width={size}
      height={(size * 16) / 20}
      viewBox={DOUBLE_TICK_VIEWBOX}
      fill="none">
      <Path
        d={TICK_PATH}
        stroke={color}
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d={DOUBLE_TICK_FRONT_PATH}
        stroke={color}
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** "Tick everything in this group at once" — sits beside an exercise/round's
 * done count and stays put (it never disappears): while the group isn't
 * fully done it's an outline button that ticks every remaining set, and once
 * the group is fully done it flips to a filled "active" look — tapping it
 * again unticks every set in the group. */
export function TickAllButton({
  allDone,
  onPress,
}: {
  allDone: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      style={{
        width: TICK_ALL_SIZE,
        height: TICK_ALL_SIZE,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: radii.full,
        borderWidth: allDone ? 0 : 1.5,
        backgroundColor: allDone ? colors.success : "rgba(241,88,37,0.1)",
        borderColor: "rgba(241,88,37,0.28)",
      }}>
      <DoubleCheckIcon
        size={15}
        color={allDone ? "#fff" : colors.brandOrange}
      />
    </Pressable>
  );
}

export type SetRowState = {
  done: boolean;
  /** Measurement position (0-2, matches block_exercise_measurements.position) -> value. */
  values: Record<number, number>;
};

/** A (blockExerciseId, setIndex) pair the tick-all button acts on in one go
 * — plain positions rather than SetRowStates, since the caller (the session
 * player's persistence layer) is the one that knows how to write each set's
 * already-entered values through as "completed"/"pending". */
export type GroupSetTarget = { blockExerciseId: string; setIndex: number };

type ExerciseSetsCardProps = {
  blockExercise: AthleteBlockExercise;
  sets: SetRowState[];
  onValueChange: (setIndex: number, position: number, value: number) => void;
  onApplyForward: (
    position: number,
    value: number,
    targetSetIndices: number[],
  ) => void;
  onSetDone: (setIndex: number) => void;
  onSetManyDone: (targets: GroupSetTarget[], done: boolean) => void;
};

export function CoachNotes({ notes }: { notes: string }) {
  const [open, setOpen] = useState(true);
  return (
    <View className="mt-2">
      <Pressable
        onPress={() => setOpen((o) => !o)}
        className="flex-row items-center gap-1.5">
        <NoteIcon size={13} color={colors.textTertiary} />
        <Caption>Coach notes</Caption>
        <View style={{ transform: [{ rotate: open ? "-90deg" : "90deg" }] }}>
          <ChevronIcon size={11} color={colors.textTertiary} />
        </View>
      </Pressable>
      {open ? (
        <View className="border-border-subtle mt-2 rounded-lg border bg-white/[0.04] px-3 py-2.5">
          <BodySm>{notes}</BodySm>
        </View>
      ) : null}
    </View>
  );
}

function ExerciseHeader({
  exercise,
  notes,
  setsLabel,
  doneCount,
  total,
  allDone,
  onTickAll,
}: {
  exercise: AthleteExercise;
  notes: string | null;
  /** Only set when the whole group shares one style — e.g. "Warmup · 4
   * sets". There's no plain "4 sets" fallback; per-set style subheadings
   * (or nothing at all) cover the rest. */
  setsLabel: string | null;
  doneCount: number;
  total: number;
  allDone: boolean;
  onTickAll: () => void;
}) {
  const media = useMemo(() => exerciseMediaItems(exercise), [exercise]);
  const [viewerStart, setViewerStart] = useState<number | null>(null);
  return (
    <View className="bg-surface-2 border-border-subtle border px-4 py-3">
      <View className="flex-row items-start gap-3">
        <ExerciseMediaThumbnail items={media} onOpen={setViewerStart} />
        <View className="flex-1">
          <Title
            className={allDone ? "text-text-secondary" : "text-text-primary"}>
            {exercise.name}
          </Title>
          {setsLabel ? <Meta className="mt-0.5">{setsLabel}</Meta> : null}
          {media.length > 1 ? (
            <Pressable
              onPress={() => setViewerStart(0)}
              hitSlop={6}
              className="mt-1.5 flex-row items-center gap-1 self-start">
              <Meta className="text-text-secondary">{mediaSummary(media)}</Meta>
              <ChevronIcon size={12} color={colors.textSecondary} />
            </Pressable>
          ) : null}
        </View>
        <View className="items-end gap-1.5">
          <View className="flex-row items-baseline">
            <H4
              style={{
                color: allDone ? colors.textSecondary : colors.brandOrange,
              }}>
              {doneCount}
            </H4>
            <Caption>/{total}</Caption>
          </View>
          <TickAllButton allDone={allDone} onPress={onTickAll} />
        </View>
      </View>
      {notes ? <CoachNotes notes={notes} /> : null}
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

/** A single measurement's value box — tapping anywhere in it (not just the
 * digits) opens a bottom sheet with the value editable above the keyboard,
 * so it can't end up hidden behind it (the box itself can sit anywhere in a
 * long scrolling set list). Commit semantics are unchanged from the earlier
 * inline-edit version: the same commit() reverts invalid input and there's
 * no separate cancel — the sheet's Done button and backdrop/back dismissal
 * all just call it, same as blur used to. */
export function FieldBox({
  unitType,
  value,
  done,
  index,
  onChange,
  hasLaterSets = false,
  onApplyForward,
}: {
  unitType: string;
  value: number | undefined;
  done: boolean;
  /** This field's position in the row (0-2) — staggers its completion flash
   * by `index * 70ms` so the motion reads left-to-right across the row. */
  index: number;
  onChange: (value: number) => void;
  /** True when a later set of this exercise shares this measurement — gates
   * the editor's "Apply to later sets" action. */
  hasLaterSets?: boolean;
  onApplyForward?: (value: number) => void;
}) {
  const openEditor = useOpenValueEditor();
  const reducedMotion = useReducedMotion();
  const flash = useCelebration(
    done,
    !reducedMotion,
    FLASH_CELEBRATION_MS(index),
  );
  const display = value !== undefined ? String(value) : "";

  return (
    <Pressable
      onPress={() =>
        openEditor({
          unitType,
          initialValue: value,
          showApplyForward: hasLaterSets,
          onCommit: (next) => {
            if (next !== null && next !== value) onChange(next);
          },
          onApplyForward: (next) => onApplyForward?.(next),
        })
      }
      className="flex-1 rounded-lg border px-3 py-2"
      style={{
        backgroundColor: "rgba(255,255,255,0.04)",
        borderColor: colors.borderSubtle,
      }}>
      <Meta
        className="uppercase"
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}>
        {unitType}
      </Meta>
      {/* The value colour cross-fades to its dimmer completed shade over
       * 260ms — always plays, reduced motion or not (the flash is the
       * effect layer on top). */}
      <Animated.Text
        style={{
          fontFamily: "BarlowCondensed-ExtraBold",
          fontSize: 20,
          lineHeight: 20 * 1.15,
          letterSpacing: 20 * 0.02,
          color: !display
            ? colors.textDisabled
            : done
              ? colors.textSecondary
              : colors.textPrimary,
          transitionProperty: "color",
          transitionDuration: FIELD_TEXT_FADE_DURATION,
          transitionTimingFunction: EASE_OUT_CSS,
        }}>
        {display || "—"}
      </Animated.Text>
      {flash !== null ? <FieldFlashPulse key={flash} index={index} /> : null}
    </Pressable>
  );
}

/** The round tick button — stretches to the row's full height and adds a
 * bit of horizontal padding around the circle, so the tappable area is the
 * whole right-hand column, not just the 38px circle itself (which was easy
 * for a thumb to miss by a few pixels and land on nothing). Once done, the
 * orange fill/border drop away and it's a bare green tick — the "dot-to-tick
 * flip" (DoneDiscBurst + CheckTickStamp) plays behind/on it as the
 * confirmation moment. */
export function SetDoneButton({
  done,
  onPress,
}: {
  done: boolean;
  onPress: () => void;
}) {
  const reducedMotion = useReducedMotion();
  const celebration = useCelebration(done, !reducedMotion, TICK_CELEBRATION_MS);
  const tickColor = done ? colors.success : colors.brandOrange;
  return (
    <Pressable
      onPress={onPress}
      className="items-center justify-center px-2"
      style={{ alignSelf: "stretch" }}>
      <View
        style={{
          width: DONE_SIZE,
          height: DONE_SIZE,
          alignItems: "center",
          justifyContent: "center",
          borderRadius: radii.full,
          // Toggle the border/fill values rather than adding/removing these
          // style keys entirely — swapping the whole object in and out (as
          // opposed to changing values on stable keys) is what caused the
          // native view to occasionally lose its corner radius and render
          // square after a done → undone → done cycle.
          borderWidth: done ? 0 : 1.5,
          backgroundColor: done ? "transparent" : "rgba(241,88,37,0.1)",
          borderColor: done ? "transparent" : "rgba(241,88,37,0.28)",
        }}>
        {celebration !== null ? <DoneDiscBurst key={celebration} /> : null}
        {celebration !== null ? (
          <CheckTickStamp key={celebration} size={12} color={tickColor} />
        ) : (
          <CheckTick size={12} color={tickColor} />
        )}
      </View>
    </Pressable>
  );
}

function SetRow({
  set,
  measurements,
  styleName,
  laterSetIndices,
  onValueChange,
  onApplyForward,
  onSetDone,
}: {
  set: SetRowState;
  measurements: BlockExerciseMeasurementRow[];
  /** This set's own style, shown as a small subheading above the row —
   * only passed when the group's sets don't all share one style (see
   * resolveGroupStyle's `uniform`), since that case is already named once
   * on the exercise header instead. */
  styleName?: string | null;
  /** The later sets of this exercise a value can be copied into (same
   * variant group, after this one) — empty for the last set. */
  laterSetIndices: number[];
  onValueChange: (position: number, value: number) => void;
  onApplyForward: (
    position: number,
    value: number,
    targetSetIndices: number[],
  ) => void;
  onSetDone: () => void;
}) {
  return (
    <View>
      {styleName ? <Meta className="mb-1">{styleName}</Meta> : null}
      <SetFieldRow done={set.done}>
        {measurements.map((m, i) => (
          <FieldBox
            key={m.position}
            index={i}
            unitType={m.unit_type}
            value={set.values[m.position]}
            done={set.done}
            hasLaterSets={laterSetIndices.length > 0}
            onChange={(value) => onValueChange(m.position, value)}
            onApplyForward={(value) =>
              onApplyForward(m.position, value, laterSetIndices)
            }
          />
        ))}

        <SetDoneButton done={set.done} onPress={onSetDone} />
      </SetFieldRow>
    </View>
  );
}

/** A variant group's set rows — split out of ExerciseVariantGroup purely to
 * keep that component within the line-count lint budget. */
function ExerciseSetRows({
  blockExercise,
  group,
  sets,
  measurementsBySet,
  showPerSetStyle,
  onValueChange,
  onApplyForward,
  onSetDone,
}: {
  blockExercise: AthleteBlockExercise;
  group: { exercise: AthleteBlockExercise["exercise"]; setIndices: number[] };
  sets: SetRowState[];
  measurementsBySet: Map<number, BlockExerciseMeasurementRow[]>;
  showPerSetStyle: boolean;
  onValueChange: (setIndex: number, position: number, value: number) => void;
  onApplyForward: (
    position: number,
    value: number,
    targetSetIndices: number[],
  ) => void;
  onSetDone: (setIndex: number) => void;
}) {
  return (
    <View className="bg-surface-2 border-border-subtle gap-2 border border-t-0 px-4 py-3">
      {group.setIndices.map((setIndex) => {
        const set = sets[setIndex];
        if (!set) return null;
        return (
          <SetRow
            key={setIndex}
            set={set}
            measurements={sortByUnitTypePriority(
              measurementsBySet.get(setIndex) ?? [],
            )}
            styleName={
              showPerSetStyle
                ? resolveSetStyle(blockExercise, setIndex)?.name
                : null
            }
            laterSetIndices={group.setIndices.filter((i) => i > setIndex)}
            onValueChange={(position, value) =>
              onValueChange(setIndex, position, value)
            }
            onApplyForward={onApplyForward}
            onSetDone={() => onSetDone(setIndex)}
          />
        );
      })}
    </View>
  );
}

/** One variant group's card — header + its set rows. Split out of
 * ExerciseSetsCard purely to keep that component within the line-count lint
 * budget once the tick-all wiring was added. */
function ExerciseVariantGroup({
  blockExercise,
  group,
  groupIndex,
  sets,
  measurementsBySet,
  notes,
  onValueChange,
  onApplyForward,
  onSetDone,
  onSetManyDone,
}: {
  blockExercise: AthleteBlockExercise;
  group: { exercise: AthleteBlockExercise["exercise"]; setIndices: number[] };
  groupIndex: number;
  sets: SetRowState[];
  measurementsBySet: Map<number, BlockExerciseMeasurementRow[]>;
  notes: string | null;
  onValueChange: (setIndex: number, position: number, value: number) => void;
  onApplyForward: (
    position: number,
    value: number,
    targetSetIndices: number[],
  ) => void;
  onSetDone: (setIndex: number) => void;
  onSetManyDone: (targets: GroupSetTarget[], done: boolean) => void;
}) {
  const groupSets = group.setIndices
    .map((setIndex) => sets[setIndex])
    .filter(Boolean);
  const doneCount = groupSets.filter((s) => s.done).length;
  const allDone = doneCount === groupSets.length && groupSets.length > 0;
  const groupStyle = resolveGroupStyle(blockExercise, group.setIndices);
  // A style that applies to every set in the group (not just the most
  // common) is named once, under the exercise name, in place of a sets
  // count — there's no plain sets-count line otherwise. A style that only
  // wins a plurality among a mix is instead shown per-row (see styleName
  // below) since one name can't represent the whole group.
  const setsLabel = groupStyle?.uniform ? groupStyle.name : null;
  const showPerSetStyle = !!groupStyle && !groupStyle.uniform;

  return (
    <View
      className="mb-3 overflow-hidden rounded-2xl"
      style={{ opacity: allDone ? 0.8 : 1 }}>
      <ExerciseHeader
        exercise={group.exercise}
        notes={groupIndex === 0 ? notes : null}
        setsLabel={setsLabel}
        doneCount={doneCount}
        total={groupSets.length}
        allDone={allDone}
        onTickAll={() =>
          onSetManyDone(
            group.setIndices.map((setIndex) => ({
              blockExerciseId: blockExercise.id,
              setIndex,
            })),
            !allDone,
          )
        }
      />
      <ExerciseSetRows
        blockExercise={blockExercise}
        group={group}
        sets={sets}
        measurementsBySet={measurementsBySet}
        showPerSetStyle={showPerSetStyle}
        onValueChange={onValueChange}
        onApplyForward={onApplyForward}
        onSetDone={onSetDone}
      />
    </View>
  );
}

export function ExerciseSetsCard({
  blockExercise,
  sets,
  onValueChange,
  onApplyForward,
  onSetDone,
  onSetManyDone,
}: ExerciseSetsCardProps) {
  const { measurements, notes } = blockExercise;

  const measurementsBySet = new Map<number, BlockExerciseMeasurementRow[]>();
  for (const m of measurements) {
    const list = measurementsBySet.get(m.set_index) ?? [];
    list.push(m);
    measurementsBySet.set(m.set_index, list);
  }

  const groups = groupSetsByVariant(blockExercise);

  return (
    <>
      {groups.map((group, groupIndex) => (
        <ExerciseVariantGroup
          key={group.exercise.id + groupIndex}
          blockExercise={blockExercise}
          group={group}
          groupIndex={groupIndex}
          sets={sets}
          measurementsBySet={measurementsBySet}
          notes={notes}
          onValueChange={onValueChange}
          onApplyForward={onApplyForward}
          onSetDone={onSetDone}
          onSetManyDone={onSetManyDone}
        />
      ))}
    </>
  );
}
