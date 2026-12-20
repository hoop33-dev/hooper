import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  invalidateLibrary,
  useKnownLibraryRows,
  useLibraryPicker,
} from "./libraryStore";

type Row = { id: string; name: string; variants: never[] };

function pageResponse(url: string) {
  const params = new URL(url, "http://localhost").searchParams;
  const page = Number(params.get("page"));
  const q = params.get("q") ?? "";
  const rows: Row[] = [
    { id: `${q}-p${page}-a`, name: `${q} ${page} a`, variants: [] },
    { id: `${q}-p${page}-b`, name: `${q} ${page} b`, variants: [] },
  ];
  return { rows, total: 60, page, pageSize: 2 };
}

const fetchMock = vi.fn(async (url: string) => ({
  ok: true,
  json: async () => pageResponse(url),
}));

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  // Unmount first, so invalidating can't make a finished test refetch.
  cleanup();
  fetchMock.mockClear();
  // Each test starts from an empty page cache.
  invalidateLibrary("exercises");
  invalidateLibrary("sequences");
  vi.useRealTimers();
});

function requestedPages(): string[] {
  return fetchMock.mock.calls.map(([url]) => {
    const p = new URL(url, "http://localhost").searchParams;
    return `${p.get("q") ?? ""}#${p.get("page")}`;
  });
}

describe("useLibraryPicker", () => {
  it("loads page 1, then the page asked for", async () => {
    const { result } = renderHook(() =>
      useLibraryPicker("exercises", { search: "", size: 2 }),
    );
    await waitFor(() => expect(result.current.data?.page).toBe(1));
    expect(result.current.total).toBe(60);

    act(() => result.current.setPage(3));
    await waitFor(() => expect(result.current.data?.page).toBe(3));
    expect(result.current.rows[0].id).toBe("-p3-a");
  });

  it("goes back to page 1 when the search changes, without fetching the old page", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { result, rerender } = renderHook(
      ({ search }) => useLibraryPicker("exercises", { search, size: 2 }),
      { initialProps: { search: "" } },
    );
    await waitFor(() => expect(result.current.data?.page).toBe(1));
    act(() => result.current.setPage(4));
    await waitFor(() => expect(result.current.data?.page).toBe(4));

    rerender({ search: "squat" });
    // Still showing page 4 of the old search while the debounce runs.
    expect(result.current.busy).toBe(true);
    await act(async () => {
      vi.advanceTimersByTime(350);
    });
    await waitFor(() => expect(result.current.q).toBe("squat"));
    await waitFor(() =>
      expect(result.current.data?.rows[0].id).toBe("squat-p1-a"),
    );
    expect(result.current.page).toBe(1);
    expect(requestedPages()).not.toContain("squat#4");
  });

  it("serves a page it already has from the cache", async () => {
    const { result } = renderHook(() =>
      useLibraryPicker("sequences", { search: "", size: 2 }),
    );
    await waitFor(() => expect(result.current.data?.page).toBe(1));
    act(() => result.current.setPage(2));
    await waitFor(() => expect(result.current.data?.page).toBe(2));
    act(() => result.current.setPage(1));
    await waitFor(() => expect(result.current.data?.page).toBe(1));
    expect(requestedPages().filter((k) => k === "#1")).toHaveLength(1);
  });

  it("refetches after the kind is invalidated", async () => {
    const { result } = renderHook(() =>
      useLibraryPicker("exercises", { search: "", size: 2 }),
    );
    await waitFor(() => expect(result.current.data?.page).toBe(1));
    act(() => invalidateLibrary("exercises"));
    await waitFor(() =>
      expect(requestedPages().filter((k) => k === "#1")).toHaveLength(2),
    );
  });
});

describe("useKnownLibraryRows", () => {
  it("adds every row a picker has paged in to the seed", async () => {
    const seed = [{ id: "seeded", name: "Seeded", variants: [] }];
    const { result } = renderHook(() => ({
      known: useKnownLibraryRows("exercises", seed as never),
      picker: useLibraryPicker("exercises", { search: "", size: 2 }),
    }));
    await waitFor(() => expect(result.current.picker.data).not.toBeNull());
    await waitFor(() =>
      expect(result.current.known.map((r) => r.id)).toEqual(
        expect.arrayContaining(["seeded", "-p1-a", "-p1-b"]),
      ),
    );
  });
});
