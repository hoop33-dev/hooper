import { describe, expect, it } from "vitest";
import {
  escapeLike,
  fetchPage,
  hrefForPage,
  ilikeAnyFilter,
  lastPage,
  pageRange,
  parseListParams,
  pastEndRedirect,
  searchWords,
} from "./pagination";

describe("parseListParams", () => {
  it("defaults to page 1 and no search", () => {
    expect(parseListParams({})).toEqual({ page: 1, q: "" });
  });
  it("reads page and trims the search", () => {
    expect(parseListParams({ page: "3", q: "  squat " })).toEqual({
      page: 3,
      q: "squat",
    });
  });
  it("treats invalid pages as page 1", () => {
    for (const page of ["0", "-2", "abc", ""]) {
      expect(parseListParams({ page }).page).toBe(1);
    }
  });
  it("takes the first of repeated params", () => {
    expect(parseListParams({ page: ["2", "5"] }).page).toBe(2);
  });
});

describe("pageRange / lastPage", () => {
  it("maps a page to an inclusive row range", () => {
    expect(pageRange(1, 25)).toEqual([0, 24]);
    expect(pageRange(3, 25)).toEqual([50, 74]);
  });
  it("is 1 page for an empty list", () => {
    expect(lastPage(0, 25)).toBe(1);
    expect(lastPage(25, 25)).toBe(1);
    expect(lastPage(26, 25)).toBe(2);
    expect(lastPage(1284, 25)).toBe(52);
  });
});

describe("escapeLike / ilikeAnyFilter", () => {
  it("escapes LIKE metacharacters", () => {
    expect(escapeLike("100%_a\\b")).toBe("100\\%\\_a\\\\b");
  });
  it("quotes the pattern so commas and parens stay inside it", () => {
    expect(ilikeAnyFilter(["name", "description"], "a,b(c)")).toBe(
      'name.ilike."%a,b(c)%",description.ilike."%a,b(c)%"',
    );
  });
  it("escapes backslashes and quotes for PostgREST's quoted values", () => {
    // LIKE escape for % → \%, then PostgREST quoting doubles the backslash.
    expect(ilikeAnyFilter(["name"], '5%"')).toBe('name.ilike."%5\\\\%\\"%"');
  });
  it("splits search words", () => {
    expect(searchWords("  john   smi ")).toEqual(["john", "smi"]);
  });
});

describe("fetchPage", () => {
  type Call = [number, number];
  function query(
    calls: Call[],
    respond: (
      from: number,
      to: number,
    ) => {
      data: number[] | null;
      error: { message: string; code?: string } | null;
      count: number | null;
    },
  ) {
    return () => ({
      range(from: number, to: number) {
        calls.push([from, to]);
        return Promise.resolve(respond(from, to));
      },
    });
  }

  it("returns the page and total", async () => {
    const calls: Call[] = [];
    const result = await fetchPage(
      query(calls, () => ({ data: [1, 2], error: null, count: 27 })),
      2,
      25,
    );
    expect(calls).toEqual([[25, 49]]);
    expect(result).toEqual({
      ok: true,
      data: { rows: [1, 2], total: 27, page: 2, pageSize: 25 },
    });
  });

  it("recovers the total when the page is past the end", async () => {
    const calls: Call[] = [];
    const result = await fetchPage(
      query(calls, (from) =>
        from > 0
          ? {
              data: null,
              error: { message: "range", code: "PGRST103" },
              count: null,
            }
          : { data: [1], error: null, count: 3 },
      ),
      4,
      25,
    );
    expect(calls).toEqual([
      [75, 99],
      [0, 0],
    ]);
    expect(result).toEqual({
      ok: true,
      data: { rows: [], total: 3, page: 4, pageSize: 25 },
    });
    if (result.ok) {
      expect(
        pastEndRedirect("/athletes", { page: "4", q: "x" }, result.data),
      ).toBe("/athletes?q=x");
    }
  });

  it("passes other errors through", async () => {
    const result = await fetchPage(
      query([], () => ({
        data: null,
        error: { message: "boom" },
        count: null,
      })),
      1,
      25,
    );
    expect(result).toEqual({ ok: false, error: "boom" });
  });
});

describe("hrefForPage", () => {
  it("keeps other params and drops page 1", () => {
    expect(hrefForPage("/programs", { status: "draft", page: "3" }, 1)).toBe(
      "/programs?status=draft",
    );
    expect(hrefForPage("/programs", new URLSearchParams("q=a"), 4)).toBe(
      "/programs?q=a&page=4",
    );
  });
  it("has no redirect when the page is in range", () => {
    expect(
      pastEndRedirect("/x", {}, { rows: [], total: 0, page: 1, pageSize: 25 }),
    ).toBeNull();
  });
});
