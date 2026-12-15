import {
  FormQuestionField,
  clampNumericAnswer,
  defaultAnswerForQuestion,
  type FormAnswerValue,
} from "@/src/components/forms/FormQuestionField";
import {
  SessionSummaryHeader,
  SessionSummaryHeaderSkeleton,
} from "@/src/components/training/SessionSummaryHeader";
import {
  Button,
  Caption,
  H2,
  Lead,
  RowTitle,
  ScreenHeader,
  Skeleton,
  SkeletonButton,
  SkeletonGroup,
  SkeletonText,
} from "@/src/components/ui";
import { perfMark, perfStart, perfStep } from "@/src/lib/perfTrace";
import { queryClient } from "@/src/lib/queryClient";
import {
  handOffCompletion,
  lastFormResponseQuery,
  programFormQuery,
  sessionDetailQuery,
} from "@/src/queries/training";
import { submitPreSessionForm } from "@/src/services/formResponse.service";
import { type AthleteSessionDetail } from "@/src/services/program.service";
import { startOrResumeSession } from "@/src/services/sessionCompletion.service";
import { useAuthStore } from "@/src/stores/auth.store";
import type { FormQuestionWithOptions, FormWithQuestions } from "@hooper/db";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import {
  KeyboardAwareScrollView,
  KeyboardStickyView,
} from "react-native-keyboard-controller";

type Answers = Record<string, FormAnswerValue>;

/** The athlete's prior answer to this question, if it's still usable —
 * short_text is deliberately never carried forward (typed answers go stale
 * fast), and a stale dropdown value that no longer matches any option is
 * dropped rather than silently selecting nothing behind the scenes. A
 * number/slider value is clamped into the question's *current*
 * min_value/max_value: a coach can narrow or move those bounds after the
 * athlete's last response, and without this an old out-of-range value would
 * get seeded untouched, letting Continue submit it without the athlete ever
 * having to revisit the field. */
function priorAnswerValue(
  question: FormQuestionWithOptions,
  prior: unknown,
): FormAnswerValue | undefined {
  switch (question.type) {
    case "number":
    case "slider":
      return typeof prior === "number"
        ? clampNumericAnswer(question, prior)
        : undefined;
    case "yes_no":
      return typeof prior === "boolean" ? prior : undefined;
    case "dropdown":
      return typeof prior === "string" &&
        question.options.some((o) => o.label === prior)
        ? prior
        : undefined;
    case "short_text":
      return undefined;
  }
}

/** Seeds every question's answer state (required and optional alike), so a
 * returning athlete can just press continue when nothing's changed since
 * last time: their own last response (all types but short_text) falling
 * back to the field's cosmetic default (number/slider only; dropdown/
 * yes_no/short_text have no meaningful unselected default).
 *
 * Required questions used to be deliberately skipped here — so e.g. an
 * injury check-in couldn't be skipped past on a prefilled "no" the athlete
 * never read — but that's now an accepted tradeoff: a stale yes_no answer
 * can be submitted unread. short_text is still never carried forward
 * (typed answers go stale fast) and a stale dropdown option is still
 * dropped, so both of those still block submit until re-answered. */
function buildInitialAnswers(
  form: FormWithQuestions,
  lastResponse: Record<string, unknown> | null,
): Answers {
  const answers: Answers = {};
  for (const question of form.questions) {
    const prior = priorAnswerValue(question, lastResponse?.[question.id]);
    const seeded =
      prior !== undefined ? prior : defaultAnswerForQuestion(question);
    if (seeded !== undefined) answers[question.id] = seeded;
  }
  return answers;
}

function QuestionListItem({
  index,
  question,
  answers,
  onAnswerChange,
}: {
  index: number;
  question: FormQuestionWithOptions;
  answers: Answers;
  onAnswerChange: (questionId: string, value: FormAnswerValue) => void;
}) {
  return (
    <View className="mb-6">
      <View className="mb-3 flex-row items-baseline gap-1.5">
        <Lead className="text-brand-orange">{index + 1}.</Lead>
        <RowTitle className="flex-1">{question.prompt}</RowTitle>
      </View>
      <FormQuestionField
        question={question}
        value={answers[question.id]}
        onChange={(value) => onAnswerChange(question.id, value)}
      />
    </View>
  );
}

/** Which session this check-in is for, and what it is. Shown from cache the
 * moment the screen opens — it's the same header the preview just showed. */
function PreSessionFormIntro({
  session,
}: {
  session: AthleteSessionDetail | undefined;
}) {
  return (
    <View className="px-5 pb-2">
      <View className="mb-6">
        {session ? (
          <SessionSummaryHeader session={session} />
        ) : (
          <SessionSummaryHeaderSkeleton />
        )}
      </View>
      <H2 className="mb-1">Before you start</H2>
      <Caption>A few quick questions for your coach</Caption>
    </View>
  );
}

/** The intro before the form is known: header, title and subtitle bars. */
function PreSessionFormIntroSkeleton() {
  return (
    <View className="px-5 pb-2">
      <View className="mb-6">
        <SessionSummaryHeaderSkeleton />
      </View>
      <SkeletonText variant="h2" width="55%" className="mb-1" />
      <SkeletonText variant="caption" width="50%" />
    </View>
  );
}

/** The question list and submit footer while the form or the previous
 * answers load — numbered prompt line over a field, per question. */
function QuestionsSkeleton({ count }: { count: number }) {
  return (
    <>
      <View className="flex-1 overflow-hidden px-5 pt-4">
        {Array.from({ length: Math.min(count, 5) }, (_, i) => (
          <View key={i} className="mb-6">
            <View className="mb-3 flex-row items-center gap-1.5">
              <SkeletonText variant="lead" width={14} />
              <SkeletonText variant="rowTitle" width="65%" />
            </View>
            <Skeleton height={48} className="rounded-xl" radius={12} />
          </View>
        ))}
      </View>
      <View className="border-border-subtle bg-surface border-t px-5 pt-3 pb-8">
        <SkeletonButton />
      </View>
    </>
  );
}

/** Until the form and the previous answers are in: the real intro once the
 * form is known to have questions, skeletons for everything else. Also what
 * shows for the instant before a form-less session redirects to the player. */
function PreSessionFormLoading({
  form,
  session,
}: {
  form: FormWithQuestions | null | undefined;
  session: AthleteSessionDetail | undefined;
}) {
  const questionCount = form?.questions.length ?? 0;
  return (
    <SkeletonGroup className="flex-1">
      {questionCount > 0 ? (
        <PreSessionFormIntro session={session} />
      ) : (
        <PreSessionFormIntroSkeleton />
      )}
      <QuestionsSkeleton count={questionCount || 3} />
    </SkeletonGroup>
  );
}

function PreSessionFormBody({
  form,
  answers,
  onAnswerChange,
  submitting,
  onSubmit,
}: {
  form: FormWithQuestions;
  answers: Answers;
  onAnswerChange: (questionId: string, value: FormAnswerValue) => void;
  submitting: boolean;
  onSubmit: () => void;
}) {
  const requiredMissing = form.questions.some((q) => {
    if (!q.required) return false;
    const a = answers[q.id];
    // Empty or whitespace-only text (typed then cleared) must still count as
    // unanswered, not just a literal undefined.
    return a == null || (typeof a === "string" && a.trim() === "");
  });

  return (
    <>
      <KeyboardAwareScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        bottomOffset={120}
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: 16,
          paddingBottom: 24,
        }}
        className="flex-1">
        {form.questions.map((question, i) => (
          <QuestionListItem
            key={question.id}
            index={i}
            question={question}
            answers={answers}
            onAnswerChange={onAnswerChange}
          />
        ))}
      </KeyboardAwareScrollView>
      <KeyboardStickyView>
        <View className="border-border-subtle bg-surface border-t px-5 pt-3 pb-8">
          <Button
            variant="primary"
            size="lg"
            disabled={requiredMissing || submitting}
            onPress={onSubmit}>
            {submitting ? (
              <ActivityIndicator color="#fff" />
            ) : (
              "Let's get to work."
            )}
          </Button>
        </View>
      </KeyboardStickyView>
    </>
  );
}

/** Seeds the answers once from the form and the athlete's last response
 * (prefetched by the preview, so usually already here). A failed
 * last-response lookup seeds without prior answers rather than blocking the
 * check-in — pre-fill is a convenience. */
function useSeededAnswers(
  form: FormWithQuestions | null | undefined,
  athleteProfileId: string | undefined,
) {
  const formId = form && form.questions.length > 0 ? form.id : null;
  const last = useQuery({
    ...lastFormResponseQuery(athleteProfileId ?? "", formId ?? ""),
    enabled: !!formId && !!athleteProfileId,
  });
  const [answers, setAnswers] = useState<Answers | null>(null);
  const lastSettled = last.data !== undefined || last.isError;
  useEffect(() => {
    if (answers !== null || !form || !formId || !lastSettled) return;
    setAnswers(buildInitialAnswers(form, last.data ?? null));
  }, [answers, form, formId, lastSettled, last.data]);
  return [answers, setAnswers] as const;
}

/** With no check-in to fill in (no form, or one without questions), starts
 * the session and goes straight to the player. */
function useSkipWithoutForm(
  form: FormWithQuestions | null | undefined,
  sessionId: string,
  athleteProfileId: string | undefined,
  attempt: number,
) {
  const router = useRouter();
  const [error, setError] = useState(false);
  const started = useRef(-1);
  // Unmount-only guard: `started` means a dependency change must not cancel
  // the one start in flight, or the redirect would never happen.
  const mounted = useRef(true);
  useEffect(
    () => () => {
      mounted.current = false;
    },
    [],
  );
  const noForm = form === null || (form != null && form.questions.length === 0);
  useEffect(() => {
    if (!noForm || !athleteProfileId || started.current === attempt) return;
    started.current = attempt;
    async function start() {
      setError(false);
      try {
        const completion = await startOrResumeSession(
          sessionId,
          athleteProfileId!,
        );
        // Backed out meanwhile: don't leave a handoff nobody will take.
        if (!mounted.current) return;
        handOffCompletion(completion);
        router.replace({
          pathname: "/(app)/training/play",
          params: { sessionId },
        });
      } catch (e) {
        if (!mounted.current) return;
        console.warn("Failed to start session", e);
        setError(true);
      }
    }
    start();
  }, [noForm, athleteProfileId, sessionId, router, attempt]);
  return error;
}

/** The check-in form, the session header and the athlete's last answers —
 * all usually cached by the preview — or a redirect straight into the
 * player when there's no form. Any failure that leaves nothing to show
 * surfaces as `loadError` with a `retry`, so the athlete is never stranded
 * on the spinner. */
function usePreSessionForm(
  programId: string,
  sessionId: string,
  athleteProfileId: string | undefined,
) {
  const formQuery = useQuery({
    ...programFormQuery(programId),
    enabled: !!programId,
  });
  const { data: session } = useQuery({
    ...sessionDetailQuery(sessionId),
    enabled: !!sessionId,
  });
  const form = formQuery.data;
  const [answers, setAnswers] = useSeededAnswers(form, athleteProfileId);
  const [attempt, setAttempt] = useState(0);
  const startError = useSkipWithoutForm(
    form,
    sessionId,
    athleteProfileId,
    attempt,
  );

  return {
    form,
    session,
    answers,
    setAnswers,
    loadError: (formQuery.isError && form === undefined) || startError,
    retry: () => {
      if (formQuery.isError) void formQuery.refetch();
      setAttempt((n) => n + 1);
    },
  };
}

export default function PreSessionFormScreen() {
  const { sessionId, programId } = useLocalSearchParams<{
    sessionId: string;
    programId: string;
  }>();
  const router = useRouter();
  const profile = useAuthStore((s) => s.profile);
  const { form, session, answers, setAnswers, loadError, retry } =
    usePreSessionForm(programId, sessionId, profile?.id);
  const [submitting, setSubmitting] = useState(false);
  const hasQuestions = !!form && form.questions.length > 0;

  async function handleSubmit() {
    if (!profile || !form || !answers || submitting) return;
    setSubmitting(true);
    perfStart("check-in submitted");
    try {
      handOffCompletion(
        await perfStep(
          "submitPreSessionForm",
          submitPreSessionForm(sessionId, profile.id, form.id, answers),
        ),
      );
      // Next check-in pre-fills from these answers.
      void queryClient.invalidateQueries({
        queryKey: lastFormResponseQuery(profile.id, form.id).queryKey,
      });
      perfMark("navigating to player");
      router.replace({
        pathname: "/(app)/training/play",
        params: { sessionId },
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <View className="bg-surface flex-1">
      <ScreenHeader backLabel="Session overview" onBack={() => router.back()} />
      {loadError ? (
        <View className="flex-1 items-center justify-center px-8">
          <Lead className="mb-4 text-center">
            Couldn&apos;t load your check-in.
          </Lead>
          <Button variant="primary" size="md" onPress={retry}>
            Try again
          </Button>
        </View>
      ) : hasQuestions && answers ? (
        <>
          <PreSessionFormIntro session={session} />
          <PreSessionFormBody
            form={form}
            answers={answers}
            onAnswerChange={(questionId, value) =>
              setAnswers((prev) => ({ ...prev, [questionId]: value }))
            }
            submitting={submitting}
            onSubmit={handleSubmit}
          />
        </>
      ) : (
        <PreSessionFormLoading form={form} session={session} />
      )}
    </View>
  );
}
