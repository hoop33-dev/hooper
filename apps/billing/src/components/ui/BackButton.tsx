"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

/** Steps back through the browser history, or goes to `fallbackHref` when
 * there's nothing to go back to (e.g. a link opened from an email in a new
 * tab). */
export function BackButton({
  fallbackHref,
  className,
  children,
}: {
  fallbackHref: string;
  className?: string;
  children: ReactNode;
}) {
  const router = useRouter();
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        if (window.history.length > 1) router.back();
        else router.push(fallbackHref);
      }}>
      {children}
    </button>
  );
}
