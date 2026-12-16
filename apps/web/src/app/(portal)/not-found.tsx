import { BackButton } from "@/src/components/portal/ui/BackButton";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  DumbbellIcon,
  LayersIcon,
  UserIcon,
} from "@/src/components/portal/ui/icons";
import { cn } from "@/src/lib/cn";
import { AppLink } from "@hooper/shared/next";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Page not found · Hooper" };

/** #C9441A is the design's darker orange, so white button text and the small
 * "Error 404" label pass 4.5:1. */
const BTN =
  "inline-flex h-11 items-center justify-center gap-2 rounded-[10px] border px-[18px] text-sm font-bold";

const SHORTCUTS = [
  { href: "/programs", title: "Programs", Icon: LayersIcon },
  { href: "/athletes", title: "Athletes", Icon: UserIcon },
  { href: "/exercises", title: "Exercise Library", Icon: DumbbellIcon },
] as const;

/** Coach portal 404 ("Not Found – Coach Portal", design D: the billing-style
 * simple card). Shown inside the portal for unknown URLs (via `[...missing]`)
 * and for `notFound()` calls under (portal), e.g. a deleted program's ID.
 * Signed-out visitors never get here: middleware sends them to the login. */
export default function NotFound() {
  return (
    <div className="h-full overflow-y-auto">
      <div className="flex min-h-full items-center justify-center p-10">
        <div className="w-[500px] max-w-full motion-safe:animate-[nf-rise_400ms_cubic-bezier(0.16,1,0.3,1)_both]">
          <div className="border-portal-border bg-portal-card mb-3.5 rounded-xl border p-8 text-center">
            <div className="bg-portal-orange-soft mx-auto mb-4 flex size-[54px] items-center justify-center rounded-[14px]">
              <svg
                aria-hidden="true"
                width="26"
                height="26"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#C9441A"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round">
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-4-4M8.5 11h5" />
              </svg>
            </div>
            <div className="mb-2 text-[10.5px] font-semibold tracking-[0.12em] text-[#C9441A] uppercase">
              Error 404
            </div>
            <h1 className="font-title text-portal-text1 mb-2.5 text-[30px] leading-[1.1] font-extrabold tracking-[0.015em]">
              We can’t find that page
            </h1>
            <p className="mb-[22px] text-sm leading-[1.6] text-[#5E585A]">
              The link may be old, or the page has moved. Your programs and
              athletes haven’t changed.
            </p>
            <div className="flex justify-center gap-2.5">
              <BackButton
                fallbackHref="/dashboard"
                className={cn(
                  BTN,
                  "border-portal-border bg-portal-card text-portal-text1",
                )}>
                <ArrowLeftIcon size={15} />
                Go back
              </BackButton>
              <AppLink
                href="/dashboard"
                className={cn(BTN, "border-[#C9441A] bg-[#C9441A] text-white")}>
                Go to Home
              </AppLink>
            </div>
          </div>
          <div className="border-portal-border bg-portal-card rounded-xl border">
            <div className="px-[18px] pt-3.5 pb-1.5 text-[10.5px] font-semibold tracking-[0.12em] text-[#5E585A] uppercase">
              Looking for one of these?
            </div>
            {SHORTCUTS.map(({ href, title, Icon }, i) => (
              <AppLink
                key={title}
                href={href}
                className={cn(
                  "flex items-center gap-3 px-[18px] py-3",
                  i > 0 && "border-portal-border border-t",
                )}>
                <span className="text-portal-text2 flex">
                  <Icon size={20} />
                </span>
                <span className="text-portal-text1 flex-1 text-sm font-semibold">
                  {title}
                </span>
                <span className="text-portal-text3 flex">
                  <ArrowRightIcon size={15} />
                </span>
              </AppLink>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
