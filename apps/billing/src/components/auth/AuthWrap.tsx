import { ChevronIcon } from "@/src/components/icons";
import { LogoMark } from "@/src/components/ui/Logo";
import { cn } from "@/src/lib/cn";
import { AppLink } from "@hooper/shared/next";
import type { ReactNode } from "react";

/** Card surface over the video backdrop: a frosted dark wash so text stays
 * readable whatever frame is behind it. */
export function frostCard(on?: boolean) {
  return cn(
    "rounded-xl border backdrop-blur-[14px]",
    on
      ? "border-orange/25 bg-orange/[0.22]"
      : "border-white/10 bg-[rgba(26,23,24,0.55)]",
  );
}

/** Full-page frame for every auth/checkout screen: logo header, then a
 * centred column (430px, or 980px when a package summary sits beside it).
 * The video backdrop behind it comes from the (auth) layout. `hero` is the
 * Start splash layout: content at the bottom on mobile, on the left on web. */
export function AuthWrap({
  children,
  wide,
  back,
  hero,
}: {
  children: ReactNode;
  wide?: boolean;
  /** Seller label for the "Back to …" link (e.g. their site). */
  back?: { label: string; href: string } | null;
  hero?: boolean;
}) {
  return (
    <div className="relative flex min-h-dvh flex-col font-sans">
      <header className="flex shrink-0 items-center gap-2.5 px-5 pt-5 md:px-8 md:pt-[26px]">
        <LogoMark size={30} />
        <span className="font-title tracking-title text-[19px] font-black text-white uppercase">
          Hooper
        </span>
        {back && (
          <a
            href={back.href}
            className="ml-1 flex h-[22px] items-center gap-1.5 border-l border-white/10 pl-3.5 text-xs text-white/60">
            <ChevronIcon size={13} dir="left" />
            <span className="md:hidden">Back</span>
            <span className="hidden md:inline">Back to {back.label}</span>
          </a>
        )}
      </header>
      <main
        className={cn(
          "flex flex-1 justify-center px-5 pt-6 pb-10 md:pt-10 md:pb-14",
          hero
            ? "items-end md:items-center md:justify-start md:px-[88px]"
            : "items-start md:px-8",
        )}>
        <div
          className={cn(
            "w-full",
            wide
              ? "max-w-[980px]"
              : hero
                ? "max-w-[430px] md:max-w-[470px]"
                : "max-w-[430px]",
          )}>
          {children}
        </div>
      </main>
    </div>
  );
}

export function DarkCard({
  children,
  on,
  className,
}: {
  children: ReactNode;
  on?: boolean;
  className?: string;
}) {
  return <div className={cn(frostCard(on), className)}>{children}</div>;
}

/** Back to the Start screen, for when someone picked the wrong option. The
 * app's back-button style: 16px medium, 65% white, 22px chevron, 44px tap
 * area. */
export function AuthBack({
  href,
  label = "Back",
}: {
  href: string;
  label?: string;
}) {
  return (
    <AppLink
      href={href}
      className="-mt-2.5 mb-2.5 -ml-1.5 flex min-h-11 w-fit items-center gap-1 pr-2.5 text-base font-medium text-white/65 transition-colors hover:text-white">
      <ChevronIcon size={22} dir="left" />
      {label}
    </AppLink>
  );
}

/** Big uppercase condensed headline + optional sub copy. */
export function Hed({
  children,
  sub,
  size = "lg",
}: {
  children: ReactNode;
  sub?: ReactNode;
  size?: "lg" | "xl";
}) {
  return (
    <div className="mb-[26px]">
      <h1
        className={cn(
          "font-title tracking-title leading-[1.02] font-black text-white uppercase",
          size === "xl"
            ? "text-[34px] md:text-[44px]"
            : "text-[34px] md:text-[40px]",
        )}>
        {children}
      </h1>
      {sub && (
        <div className="mt-2.5 text-[14.5px] leading-normal text-white/60">
          {sub}
        </div>
      )}
    </div>
  );
}

/** Numbered form section ("1  YOUR DETAILS"). */
export function Sec({
  n,
  title,
  sub,
  children,
}: {
  n: number;
  title: string;
  sub?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="mb-[30px]">
      <div className={cn("flex items-center gap-2.5", sub ? "mb-1" : "mb-3.5")}>
        <div className="flex size-[22px] shrink-0 items-center justify-center rounded-full border border-white/10 text-[11px] font-bold text-white/60">
          {n}
        </div>
        <h2 className="font-title tracking-title text-xl font-extrabold text-white uppercase">
          {title}
        </h2>
      </div>
      {sub && (
        <div className="mb-3.5 ml-8 text-[13px] leading-[1.45] text-white/60">
          {sub}
        </div>
      )}
      {children}
    </section>
  );
}

export function FormError({ children }: { children: ReactNode }) {
  return (
    <div
      role="alert"
      className="border-danger/40 bg-danger/15 rounded-[10px] border px-3.5 py-2.5 text-[13px] text-[#FCA5A5]">
      {children}
    </div>
  );
}

export function SecureNote() {
  return (
    <div className="mt-3.5 flex items-center justify-center gap-2 text-center text-[11.5px] text-white/40">
      <LockGlyph /> Payments processed by Stripe. Hooper never stores your card
      details.
    </div>
  );
}

function LockGlyph() {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      aria-hidden="true">
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 018 0v4" />
    </svg>
  );
}

export function AuthLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <AppLink href={href} className="text-orange font-bold">
      {children}
    </AppLink>
  );
}

/** Orange-filled radio dot used in the dark pickers (design `Radio`). */
export function Radio({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-[19px] shrink-0 items-center justify-center rounded-full border-[1.5px]",
        on ? "border-orange bg-orange" : "border-white/10 bg-transparent",
      )}>
      {on && (
        <svg
          width="11"
          height="11"
          viewBox="0 0 14 14"
          fill="none"
          stroke="#fff"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round">
          <path d="M2 7l3.5 3.5L12 3" />
        </svg>
      )}
    </span>
  );
}
