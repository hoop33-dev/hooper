"use client";

import { PrefetchKind } from "next/dist/client/components/router-reducer/router-reducer-types";
import Link, { useLinkStatus } from "next/link";
import { useRouter } from "next/navigation";
import type { ComponentProps } from "react";
import { useReportNavPending } from "./NavProgress";

/**
 * `next/link` with its pending state wired into the global `<TopProgressBar />`.
 *
 * `useLinkStatus()` only works inside a `<Link>`, so the bridge lives in a
 * zero-DOM child component rather than here.
 */
function LinkStatusReporter() {
  const { pending } = useLinkStatus();
  useReportNavPending(pending);
  return null;
}

type AppLinkProps = ComponentProps<typeof Link> & {
  /**
   * When the pointer or keyboard focus reaches the link, start loading the
   * page ahead of the click.
   *
   * - `true`: prefetch only then, never just because the link scrolled into
   *   view. For links to pages whose layout loads data (an athlete or package
   *   detail page): a list of them would otherwise render every visible row's
   *   layout in the background — dozens of database reads nobody asked for,
   *   competing with the page in front of the coach.
   * - `"full"`: keep the usual in-view prefetch (just the loading skeleton,
   *   for a dynamic page) and on intent fetch the whole page, data included.
   *   For a handful of always-visible links, like the sidebar.
   */
  prefetchOnIntent?: boolean | "full";
};

export function AppLink({
  children,
  prefetchOnIntent = false,
  ...props
}: AppLinkProps) {
  if (prefetchOnIntent) {
    return (
      <IntentPrefetchLink {...props} full={prefetchOnIntent === "full"}>
        {children}
      </IntentPrefetchLink>
    );
  }
  return (
    <Link {...props}>
      {children}
      <LinkStatusReporter />
    </Link>
  );
}

function IntentPrefetchLink({
  children,
  full,
  onMouseEnter,
  onFocus,
  onTouchStart,
  ...props
}: ComponentProps<typeof Link> & { full: boolean }) {
  const router = useRouter();
  const href = typeof props.href === "string" ? props.href : null;
  const prefetch = () => {
    if (!href) return;
    if (full) router.prefetch(href, { kind: PrefetchKind.FULL });
    else router.prefetch(href);
  };
  return (
    <Link
      {...props}
      prefetch={full ? props.prefetch : false}
      onMouseEnter={(e) => {
        prefetch();
        onMouseEnter?.(e);
      }}
      onFocus={(e) => {
        prefetch();
        onFocus?.(e);
      }}
      onTouchStart={(e) => {
        prefetch();
        onTouchStart?.(e);
      }}>
      {children}
      <LinkStatusReporter />
    </Link>
  );
}
