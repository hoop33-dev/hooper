import {
  FormQuestionField,
  clampNumericAnswer,
  defaultAnswerForQuestion,
  type FormAnswerValue,
} from "@/src/components/forms/FormQuestionField";
import { SessionSummaryHeader } from "@/src/components/training/SessionSummaryHeader";
import {
  Button,
  Caption,
  H2,
  Lead,
  RowTitle,
  ScreenHeader,
} from "@/src/components/ui";
import { colors } from "@/src/constants/theme";
import {
  getLastFormResponse,
  getProgramForm,
  submitPreSessionForm,
} from "@/src/services/formResponse.service";
import {
  getSessionDetail,
  type AthleteSessionDetail,
} from "@/src/services/program.service";
import { startOrResumeSession } from "@/src/services/sessionCompletion.service";
import { useAuthStore } from "@/src/stores/auth.store";
import type { FormQuestionWithOptions, FormWithQuestions } from "@hooper/db";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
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

function PreSessionFormBody({
  session,
  form,
  answers,
  onAnswerChange,
  submitting,
  onSubmit,
}: {
  session: AthleteSessionDetail;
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
      <View className="px-5 pb-2">
        <View className="mb-6">
          <SessionSummaryHeader session={session} />
        </View>
        <H2 className="mb-1">Before you start</H2>
        <Caption>A few quick questions for your coach</Caption>
      </View>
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

/** Loads the program's check-in form plus the athlete's last response, or
 * redirects straight into the player when there's no form. Any failure
 * (offline, 5xx on either query) surfaces as `loadError` with a `retry` —
 * an unhandled rejection here would otherwise strand the athlete on the
 * spinner, unable to start the session. */
function usePreSessionForm(
  programId: string,
  sessionId: string,
  athleteProfileId: string | undefined,
) {
  const router = useRouter();
  const [form, setForm] = useState<FormWithQuestions | null | undefined>(
    undefined,
  );
  const [session, setSession] = useState<AthleteSessionDetail | null>(null);
  const [answers, setAnswers] = useState<Answers>({});
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!athleteProfileId || !sessionId || !programId) return;
    let cancelled = false;

    async function load() {
      try {
        // The session is only for the header — fetched alongside the form so
        // it adds no wait.
        const [programForm, sessionDetail] = await Promise.all([
          getProgramForm(programId),
          getSessionDetail(sessionId),
        ]);
        if (cancelled) return;
        if (!programForm || programForm.questions.length === 0) {
          // No check-in form attached (or one with no questions to ask) —
          // start the session directly.
          await startOrResumeSession(sessionId, athleteProfileId!);
          if (cancelled) return;
          router.replace({
            pathname: "/(app)/training/play",
            params: { sessionId },
          });
          return;
        }
        const lastResponse = await getLastFormResponse(
          athleteProfileId!,
          programForm.id,
        );
        if (cancelled) return;
        setAnswers(buildInitialAnswers(programForm, lastResponse));
        setSession(sessionDetail);
        setForm(programForm);
      } catch (e) {
        if (cancelled) return;
        console.warn("Failed to load pre-session form", e);
        setLoadError(true);
      }
    }

    setLoadError(false);
    load();
    return () => {
      cancelled = true;
    };
  }, [athleteProfileId, sessionId, programId, router, reloadKey]);

  return {
    form,
    session,
    answers,
    setAnswers,
    loadError,
    retry: () => setReloadKey((k) => k + 1),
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

  async function handleSubmit() {
    if (!profile || !form || submitting) return;
    setSubmitting(true);
    try {
      await submitPreSessionForm(sessionId, profile.id, form.id, answers);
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
      ) : form === undefined ? (
        <ActivityIndicator
          color={colors.textTertiary}
          style={{ marginTop: 48 }}
        />
      ) : form === null || !session ? null : (
        <PreSessionFormBody
          session={session}
          form={form}
          answers={answers}
          onAnswerChange={(questionId, value) =>
            setAnswers((prev) => ({ ...prev, [questionId]: value }))
          }
          submitting={submitting}
          onSubmit={handleSubmit}
        />
      )}
    </View>
  );
}
