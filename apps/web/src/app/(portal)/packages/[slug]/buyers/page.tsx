import { PackageBuyersTab } from "@/src/components/portal/packages/PackageBuyersTab";
import {
  emptyPage,
  PAGE_SIZE,
  parseListParams,
  pastEndRedirect,
  type SearchParams,
} from "@/src/lib/pagination";
import {
  getPackageBySlug,
  listPackageBuyersPage,
} from "@/src/services/package.service";
import { notFound, redirect } from "next/navigation";

export default async function PackageBuyersPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const listParams = parseListParams(sp);
  // getPackageBySlug is cache()'d, so on a full load this reuses the
  // layout's fetch; on a tab switch both queries run together.
  const [packageResult, buyersResult] = await Promise.all([
    getPackageBySlug(slug),
    listPackageBuyersPage(slug, listParams),
  ]);
  if (!packageResult.ok) notFound();

  const page = buyersResult.ok
    ? buyersResult.data
    : emptyPage<never>(listParams.page, PAGE_SIZE);
  const outOfRange = pastEndRedirect(`/packages/${slug}/buyers`, sp, page);
  if (outOfRange) redirect(outOfRange);

  return (
    <>
      {!buyersResult.ok && (
        <div className="border-b border-red-200 bg-red-50 px-7 py-2 text-xs text-red-600">
          Couldn&apos;t load buyers: {buyersResult.error}
        </div>
      )}
      <PackageBuyersTab page={page} q={listParams.q} />
    </>
  );
}
