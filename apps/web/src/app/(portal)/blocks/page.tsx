import { BlockLibraryListShell } from "@/src/components/portal/blocks/BlockLibraryListShell";
import {
  emptyPage,
  PAGE_SIZE,
  parseListParams,
  pastEndRedirect,
  type SearchParams,
} from "@/src/lib/pagination";
import { getCoachProfileId } from "@/src/services/auth.service";
import { listSessionTemplatesPage } from "@/src/services/sessionTemplate.service";
import { redirect } from "next/navigation";
import {
  createSessionTemplateAction,
  deleteSessionTemplateAction,
  updateSessionTemplateNameAction,
} from "./actions";

export default async function BlockLibraryPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const sp = await searchParams;
  const params = parseListParams(sp);
  const [templatesResult, profileResult] = await Promise.all([
    listSessionTemplatesPage(params),
    getCoachProfileId(),
  ]);

  const page = templatesResult.ok
    ? templatesResult.data
    : emptyPage<never>(params.page, PAGE_SIZE);
  const outOfRange = pastEndRedirect("/blocks", sp, page);
  if (outOfRange) redirect(outOfRange);
  const profileId = profileResult.ok ? profileResult.data : "";

  async function wrappedCreate(name: string) {
    "use server";
    return createSessionTemplateAction({ name, created_by: profileId });
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <BlockLibraryListShell
        page={page}
        q={params.q}
        createAction={wrappedCreate}
        renameAction={updateSessionTemplateNameAction}
        deleteAction={deleteSessionTemplateAction}
      />
    </div>
  );
}
