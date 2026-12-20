import type { SearchParams } from "@/src/lib/pagination";
import { ExercisesPageContent } from "../ExercisesPageContent";

interface Props {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}

export default async function ExerciseDetailPage({
  params,
  searchParams,
}: Props) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  return <ExercisesPageContent editExerciseId={id} searchParams={sp} />;
}
