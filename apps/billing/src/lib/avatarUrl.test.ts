import { describe, expect, it } from "vitest";
import { isOwnAvatarUrl } from "./avatarUrl";

const BASE = "https://abc.supabase.co";
const url = (rest: string) =>
  `${BASE}/storage/v1/object/public/avatars/${rest}`;

describe("isOwnAvatarUrl", () => {
  it("accepts a file in the profile's own folder", () => {
    expect(isOwnAvatarUrl(url("p1/1732950000000.jpg"), "p1", BASE)).toBe(true);
  });

  it("tolerates a trailing slash on the Supabase URL", () => {
    expect(isOwnAvatarUrl(url("p1/a.png"), "p1", `${BASE}/`)).toBe(true);
  });

  it("rejects another profile's folder", () => {
    expect(isOwnAvatarUrl(url("p2/a.jpg"), "p1", BASE)).toBe(false);
  });

  it("rejects nested paths and traversal", () => {
    expect(isOwnAvatarUrl(url("p1/x/a.jpg"), "p1", BASE)).toBe(false);
    expect(isOwnAvatarUrl(url("p1/../p2/a.jpg"), "p1", BASE)).toBe(false);
  });

  it("rejects other hosts and buckets", () => {
    expect(
      isOwnAvatarUrl(
        "https://evil.example/storage/v1/object/public/avatars/p1/a.jpg",
        "p1",
        BASE,
      ),
    ).toBe(false);
    expect(
      isOwnAvatarUrl(
        `${BASE}/storage/v1/object/public/other/p1/a.jpg`,
        "p1",
        BASE,
      ),
    ).toBe(false);
  });

  it("rejects when the Supabase URL is unknown", () => {
    expect(isOwnAvatarUrl(url("p1/a.jpg"), "p1", "")).toBe(false);
  });
});
