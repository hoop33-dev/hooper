import { notFound } from "next/navigation";

/** Catches every URL no other route matches, so the 404 renders inside the
 * portal shell (`(portal)/not-found.tsx`) instead of Next's bare root page. */
export default function Missing() {
  notFound();
}
