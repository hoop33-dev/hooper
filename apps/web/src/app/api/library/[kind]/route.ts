import {
  MAX_PAGE_SIZE,
  normalizeQuery,
  PAGE_SIZE,
  parsePage,
} from "@/src/lib/pagination";
import type { Result } from "@/src/lib/result";
import { getCoachProfile } from "@/src/services/auth.service";
import {
  listBaseExerciseOptions,
  listExercises,
  listExercisesPage,
} from "@/src/services/exercise.service";
import { listSequencesPage } from "@/src/services/sequence.service";
import { listSessionTemplatesPage } from "@/src/services/sessionTemplate.service";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Paged library reads for the program / session / block editors' pickers,
 * fetched from the browser as the coach pages, searches or filters (GET, so
 * requests run in parallel and can be aborted). Same services and RLS as the
 * server-rendered list pages.
 *
 *   /api/library/exercises?q&category&page&size  base exercises, best match first
 *   /api/library/blocks?q&page&size&exclude      block-library templates with blocks
 *   /api/library/sequences?q&page&size
 *   /api/library/exercise-options                every base exercise's id + name
 *   /api/library/exercises-all                   the whole library (the placed
 *                                                sequence editor's step picker)
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ kind: string }> },
) {
  const { kind } = await params;
  const profile = await getCoachProfile();
  if (!profile.ok) {
    return NextResponse.json(
      { error: "Not signed in as a coach." },
      { status: 403 },
    );
  }

  const sp = request.nextUrl.searchParams;
  const page = parsePage(sp.get("page"));
  const q = normalizeQuery(sp.get("q"));
  const size = Math.min(
    MAX_PAGE_SIZE,
    Math.max(1, Number.parseInt(sp.get("size") ?? "", 10) || PAGE_SIZE),
  );

  const result = await load(kind, { page, q, size, sp });
  if (!result) {
    return NextResponse.json({ error: "Unknown library." }, { status: 404 });
  }
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 500 });
  }
  return NextResponse.json(result.data, {
    headers: { "Cache-Control": "private, no-store" },
  });
}

function load(
  kind: string,
  {
    page,
    q,
    size,
    sp,
  }: { page: number; q: string; size: number; sp: URLSearchParams },
): Promise<Result<unknown>> | null {
  switch (kind) {
    case "exercises":
      return listExercisesPage({
        page,
        q,
        categoryId: sp.get("category") ?? undefined,
        basesOnly: true,
        pageSize: size,
      });
    case "blocks":
      return listSessionTemplatesPage({
        page,
        q,
        pageSize: size,
        nonEmptyOnly: true,
        excludeId: sp.get("exclude") ?? undefined,
      });
    case "sequences":
      return listSequencesPage({ page, q, pageSize: size });
    case "exercise-options":
      return listBaseExerciseOptions();
    case "exercises-all":
      return listExercises();
    default:
      return null;
  }
}
