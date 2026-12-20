import type { TeamCreateFormData } from "@/src/components/portal/athletes/teams/TeamCreateModal";
import { TeamsListShell } from "@/src/components/portal/athletes/teams/TeamsListShell";
import { PageHeader } from "@/src/components/portal/ui/PageHeader";
import {
  emptyPage,
  PAGE_SIZE,
  parseListParams,
  pastEndRedirect,
  type SearchParams,
} from "@/src/lib/pagination";
import { getCoachProfileId } from "@/src/services/auth.service";
import { listTeamsPage } from "@/src/services/team.service";
import { redirect } from "next/navigation";
import { createTeamAction, updateTeamAction } from "./actions";

export default async function TeamsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const sp = await searchParams;
  const params = parseListParams(sp);
  const [teamsResult, profileResult] = await Promise.all([
    listTeamsPage(params),
    getCoachProfileId(),
  ]);

  const page = teamsResult.ok
    ? teamsResult.data
    : emptyPage<never>(params.page, PAGE_SIZE);
  const outOfRange = pastEndRedirect("/teams", sp, page);
  if (outOfRange) redirect(outOfRange);
  const profileId = profileResult.ok ? profileResult.data : "";

  async function wrappedCreate(data: TeamCreateFormData) {
    "use server";
    return createTeamAction({ ...data, created_by: profileId });
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <PageHeader
        title="Teams"
        subtitle="Group athletes into teams and assign programs together"
      />
      {!teamsResult.ok && (
        <div className="border-b border-red-200 bg-red-50 px-7 py-2 text-xs text-red-600">
          Couldn&apos;t load teams: {teamsResult.error}
        </div>
      )}
      <TeamsListShell
        page={page}
        q={params.q}
        createAction={wrappedCreate}
        updateAvatarAction={updateTeamAction}
      />
    </div>
  );
}
