import { Hero, MicroLabel, Overline } from "@/src/components/ui";
import { colors } from "@/src/constants/theme";
import { sessionTotals } from "@/src/lib/measurementSummary";
import type { AthleteSessionDetail } from "@hooper/api";
import { View } from "react-native";

function StatsStrip({ session }: { session: AthleteSessionDetail }) {
  const totals = sessionTotals(session);
  const cells: [string, number][] = [
    ["Blocks", totals.blocks],
    ["Exercises", totals.exercises],
    ["Sets", totals.sets],
  ];
  return (
    <View className="bg-surface-2 border-border-subtle flex-row overflow-hidden rounded-2xl border">
      {cells.map(([label, value], i) => (
        <View
          key={label}
          className="flex-1 items-center px-2.5 py-3"
          style={{
            borderRightWidth: i < cells.length - 1 ? 1 : 0,
            borderRightColor: colors.borderSubtle,
          }}>
          <Hero>{value}</Hero>
          <MicroLabel className="mt-1.5">{label}</MicroLabel>
        </View>
      ))}
    </View>
  );
}

/** "Session N" / session name / blocks-exercises-sets strip — shown at the
 * top of the session preview and the pre-session check-in, so the athlete
 * always knows which session they're about to start. */
export function SessionSummaryHeader({
  session,
}: {
  session: AthleteSessionDetail;
}) {
  return (
    <View>
      <Overline className="text-brand-orange mb-1.5">
        Session {session.position + 1}
      </Overline>
      <Hero className="mb-4">{session.name}</Hero>
      <StatsStrip session={session} />
    </View>
  );
}
