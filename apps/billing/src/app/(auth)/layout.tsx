import {
  AuthBackdrop,
  AuthBackdropFallback,
} from "@/src/components/auth/AuthBackdrop";
import { Suspense, type ReactNode } from "react";

/** Shared by every auth/checkout screen so the video backdrop persists across
 * navigations (and can animate between the splash and the forms). */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <Suspense fallback={<AuthBackdropFallback />}>
        <AuthBackdrop />
      </Suspense>
      {children}
    </>
  );
}
