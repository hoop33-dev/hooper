import type { SearchParams } from "@/src/lib/pagination";
import { ExercisesPageContent } from "./ExercisesPageContent";

export default async function ExercisesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return <ExercisesPageContent searchParams={await searchParams} />;
}
