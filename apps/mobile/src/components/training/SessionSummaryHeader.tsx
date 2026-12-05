import { Hero, MicroLabel, Overline, SkeletonText } from "@/src/components/ui";
import { colors } from "@/src/constants/theme";
import { sessionTotals } from "@/src/lib/measurementSummary";
import type { AthleteSessionDetail } from "@hooper/api";
import { View } from "react-native";

type Totals = { blocks: number; exercises: number; sets: number };

/** `totals` null while the session tree is still loading — the strip keeps
 * its size with skeleton values, so nothing jumps when they arrive. */
function StatsStrip({ totals }: { totals: Totals | null }) {
  const cells: [string, number | null][] = [
    ["Blocks", totals?.blocks ?? null],
    ["Exercises", totals?.exercises ?? null],
    ["Sets", totals?.sets ?? null],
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
          {value === null ? (
            <SkeletonText variant="hero" width={28} onCard />
          ) : (
            <Hero>{value}</Hero>
          )}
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
    <SessionSummaryHeaderView
      position={session.position}
      name={session.name}
      totals={sessionTotals(session)}
    />
  );
}

/** The same header from just the session's list entry (position + name),
 * shown while its full tree loads — the stats strip fills in after. */
export function SessionSummaryHeaderView({
  position,
  name,
  totals = null,
}: {
  position: number;
  name: string;
  totals?: Totals | null;
}) {
  return (
    <View>
      <Overline className="text-brand-orange mb-1.5">
        Session {position + 1}
      </Overline>
      <Hero className="mb-4">{name}</Hero>
      <StatsStrip totals={totals} />
    </View>
  );
}

/** The header with nothing known yet (opened without the program's session
 * list cached). */
export function SessionSummaryHeaderSkeleton() {
  return (
    <View>
      <SkeletonText variant="overline" width={70} className="mb-1.5" />
      <SkeletonText variant="hero" width="60%" className="mb-4" />
      <StatsStrip totals={null} />
    </View>
  );
}
