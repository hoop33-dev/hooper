import type { ProgramCreateFormData } from "@/src/components/portal/programs/ProgramCreateModal";
import { ProgramsListShell } from "@/src/components/portal/programs/ProgramsListShell";
import { PageHeader } from "@/src/components/portal/ui/PageHeader";
import {
  emptyPage,
  firstParam,
  PAGE_SIZE,
  parseListParams,
  pastEndRedirect,
  type SearchParams,
} from "@/src/lib/pagination";
import { getCoachProfileId } from "@/src/services/auth.service";
import { listFormOptions } from "@/src/services/form.service";
import {
  listProgramsPage,
  type ProgramStatusFilter,
} from "@/src/services/program.service";
import { redirect } from "next/navigation";
import {
  attachFormToProgramAction,
  createProgramAction,
  deleteProgramAction,
  publishProgramAction,
  updateProgramAction,
} from "./actions";

export default async function ProgramsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const resolvedSearchParams = await searchParams;
  const params = parseListParams(resolvedSearchParams);
  const rawStatus = firstParam(resolvedSearchParams, "status");
  const status: ProgramStatusFilter =
    rawStatus === "draft" || rawStatus === "active" ? rawStatus : "";
  const [programsResult, formsResult, profileResult] = await Promise.all([
    listProgramsPage({ ...params, status }),
    listFormOptions(),
    getCoachProfileId(),
  ]);

  const page = programsResult.ok
    ? programsResult.data
    : emptyPage<never>(params.page, PAGE_SIZE);
  const outOfRange = pastEndRedirect("/programs", resolvedSearchParams, page);
  if (outOfRange) redirect(outOfRange);
  const forms = formsResult.ok ? formsResult.data : [];
  const profileId = profileResult.ok ? profileResult.data : "";
  const initialCreateOpen = resolvedSearchParams.create === "1";

  async function wrappedCreate(data: ProgramCreateFormData) {
    "use server";
    return createProgramAction({ ...data, weeks: 0, created_by: profileId });
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <PageHeader
        title="Programs"
        subtitle="Create and manage training programs for your athletes"
      />
      <ProgramsListShell
        page={page}
        q={params.q}
        status={status}
        forms={forms}
        initialCreateOpen={initialCreateOpen}
        createAction={wrappedCreate}
        updateAction={updateProgramAction}
        deleteAction={deleteProgramAction}
        publishAction={publishProgramAction}
        attachFormAction={attachFormToProgramAction}
      />
    </div>
  );
}
