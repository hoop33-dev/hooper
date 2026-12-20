import { SequenceListShell } from "@/src/components/portal/sequences/SequenceListShell";
import {
  emptyPage,
  PAGE_SIZE,
  parseListParams,
  pastEndRedirect,
  type SearchParams,
} from "@/src/lib/pagination";
import { listSequencesPage } from "@/src/services/sequence.service";
import { redirect } from "next/navigation";
import {
  createSequenceAction,
  deleteSequenceAction,
  updateSequenceDetailsAction,
} from "./actions";

export default async function SequencesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const sp = await searchParams;
  const params = parseListParams(sp);
  const result = await listSequencesPage(params);
  const page = result.ok
    ? result.data
    : emptyPage<never>(params.page, PAGE_SIZE);
  const outOfRange = pastEndRedirect("/sequences", sp, page);
  if (outOfRange) redirect(outOfRange);
  return (
    <div className="flex h-full flex-col overflow-hidden">
      <SequenceListShell
        page={page}
        q={params.q}
        deleteAction={deleteSequenceAction}
        createAction={createSequenceAction}
        updateDetailsAction={updateSequenceDetailsAction}
      />
    </div>
  );
}
