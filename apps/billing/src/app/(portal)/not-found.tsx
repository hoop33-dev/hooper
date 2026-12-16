import {
  ArrowIcon,
  CalendarIcon,
  CreditIcon,
  ReceiptIcon,
} from "@/src/components/icons";
import { BackButton } from "@/src/components/ui/BackButton";
import { cn } from "@/src/lib/cn";
import { AppLink } from "@hooper/shared/next";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Page not found · Hooper Billing" };

/** #C9441A is the design's darker orange, so white button text and the small
 * "Error 404" label pass 4.5:1. */
const BTN =
  "inline-flex h-11 items-center justify-center gap-2 rounded-[10px] border px-[18px] text-sm font-bold";

const SHORTCUTS = [
  { href: "/", title: "Pay an invoice", Icon: ReceiptIcon },
  { href: "/memberships", title: "Memberships", Icon: CalendarIcon },
  { href: "/account", title: "Payment card", Icon: CreditIcon },
] as const;

/** Billing 404 ("Not Found – Billing Portal", design A). Shown inside the
 * portal shell for unknown URLs (via `[...missing]`) and for `notFound()`
 * calls under (portal). Signed-out visitors never get here: middleware sends
 * them to /start first. */
export default function NotFound() {
  return (
    <div className="flex flex-1 items-start justify-center px-4 py-6 md:items-center md:p-10">
      <div className="w-full motion-safe:animate-[nf-rise_400ms_cubic-bezier(0.16,1,0.3,1)_both] md:w-[500px]">
        <div className="border-bp-border bg-bp-card mb-3.5 rounded-xl border p-[22px] text-center md:p-8">
          <div className="bg-orange/9 mx-auto mb-4 flex size-[54px] items-center justify-center rounded-[14px]">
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
          <h1 className="font-title tracking-title text-bp-text1 mb-2.5 text-[26px] leading-[1.1] font-extrabold md:text-[30px]">
            We can’t find that page
          </h1>
          <p className="mb-[22px] text-sm leading-[1.6] text-[#5E585A]">
            The link may be old, or the page has moved. Nothing has changed on
            your account.
          </p>
          <div className="flex flex-col justify-center gap-2.5 md:flex-row">
            <AppLink
              href="/"
              className={cn(BTN, "border-[#C9441A] bg-[#C9441A] text-white")}>
              Go to Overview
            </AppLink>
            <BackButton
              fallbackHref="/"
              className={cn(BTN, "border-bp-border bg-bp-card text-bp-text1")}>
              <ArrowIcon size={16} className="rotate-180" />
              Go back
            </BackButton>
          </div>
        </div>
        <div className="border-bp-border bg-bp-card rounded-xl border">
          <div className="px-[18px] pt-3.5 pb-1.5 text-[10.5px] font-semibold tracking-[0.12em] text-[#5E585A] uppercase">
            Looking for one of these?
          </div>
          {SHORTCUTS.map(({ href, title, Icon }, i) => (
            <AppLink
              key={title}
              href={href}
              className={cn(
                "flex items-center gap-3 px-[18px] py-3",
                i > 0 && "border-bp-border border-t",
              )}>
              <Icon size={20} className="text-bp-text2" />
              <span className="text-bp-text1 flex-1 text-sm font-semibold">
                {title}
              </span>
              <ArrowIcon size={16} className="text-bp-text3" />
            </AppLink>
          ))}
        </div>
      </div>
    </div>
  );
}
