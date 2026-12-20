import type { FormCreateFormData } from "@/src/components/portal/forms/FormCreateModal";
import { FormsListShell } from "@/src/components/portal/forms/FormsListShell";
import {
  emptyPage,
  PAGE_SIZE,
  parseListParams,
  pastEndRedirect,
  type SearchParams,
} from "@/src/lib/pagination";
import { getCoachProfileId } from "@/src/services/auth.service";
import { listFormsPage } from "@/src/services/form.service";
import { redirect } from "next/navigation";
import {
  createFormAction,
  deleteFormAction,
  updateFormAction,
} from "./actions";

export default async function FormsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const resolvedSearchParams = await searchParams;
  const params = parseListParams(resolvedSearchParams);
  const [formsResult, profileResult] = await Promise.all([
    listFormsPage(params),
    getCoachProfileId(),
  ]);

  const page = formsResult.ok
    ? formsResult.data
    : emptyPage<never>(params.page, PAGE_SIZE);
  const outOfRange = pastEndRedirect("/forms", resolvedSearchParams, page);
  if (outOfRange) redirect(outOfRange);
  const profileId = profileResult.ok ? profileResult.data : "";
  const initialCreateOpen = resolvedSearchParams.create === "1";

  async function wrappedCreate(data: FormCreateFormData) {
    "use server";
    return createFormAction({ ...data, created_by: profileId });
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <FormsListShell
        page={page}
        q={params.q}
        initialCreateOpen={initialCreateOpen}
        createAction={wrappedCreate}
        updateAction={updateFormAction}
        deleteAction={deleteFormAction}
      />
    </div>
  );
}
