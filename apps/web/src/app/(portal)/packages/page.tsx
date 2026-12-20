import type { PackageCreateFormData } from "@/src/components/portal/packages/PackageCreateModal";
import { PackagesListShell } from "@/src/components/portal/packages/PackagesListShell";
import { PageHeader } from "@/src/components/portal/ui/PageHeader";
import {
  emptyPage,
  PAGE_SIZE,
  parseListParams,
  pastEndRedirect,
  type SearchParams,
} from "@/src/lib/pagination";
import { getCoachProfileId } from "@/src/services/auth.service";
import { listPackagesPage } from "@/src/services/package.service";
import { redirect } from "next/navigation";
import { checkPackageSlugAction, createPackageAction } from "./actions";

export default async function PackagesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const sp = await searchParams;
  const params = parseListParams(sp);
  const [packagesResult, profileResult] = await Promise.all([
    listPackagesPage(params),
    getCoachProfileId(),
  ]);

  const page = packagesResult.ok
    ? packagesResult.data
    : emptyPage<never>(params.page, PAGE_SIZE);
  const outOfRange = pastEndRedirect("/packages", sp, page);
  if (outOfRange) redirect(outOfRange);
  const profileId = profileResult.ok ? profileResult.data : "";

  async function wrappedCreate(data: PackageCreateFormData) {
    "use server";
    return createPackageAction({ ...data, created_by: profileId });
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <PageHeader
        title="Packages"
        subtitle="Bundle programs and coaches into something athletes can buy"
      />
      {!packagesResult.ok && (
        <div className="border-b border-red-200 bg-red-50 px-7 py-2 text-xs text-red-600">
          Couldn&apos;t load packages: {packagesResult.error}
        </div>
      )}
      <PackagesListShell
        page={page}
        q={params.q}
        createAction={wrappedCreate}
        checkSlugAction={checkPackageSlugAction}
      />
    </div>
  );
}
