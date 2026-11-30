#!/usr/bin/env node
// Deterministic guard for SQL files (Layer 5 of the quality system).
//
// Three rules:
//   1. SQL files may only live in supabase/migrations/ or supabase/tests/.
//      Anything else fails the build.
//   2. Editing an *existing* migration warns — migrations are append-only,
//      and editing one that has already been applied corrupts DB state.
//   3. A changed migration that creates a view running as its owner (not
//      security_invoker) must REVOKE ALL on it explicitly — see
//      unrestrictedOwnerViews().
//
// Modes:
//   - Local / pre-commit: diff staged changes against HEAD (git diff --cached).
//   - CI: set BASE_REF (e.g. origin/dev) to diff the PR against its base so
//     edits to already-merged migrations are caught.
import { execSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";

const ALLOWED_DIRS = ["supabase/migrations/", "supabase/tests/"];
const baseRef = process.env.BASE_REF; // e.g. "origin/dev" in CI

function git(args) {
  return execSync(`git ${args}`, { encoding: "utf8" }).trim();
}

function diffRange() {
  if (!baseRef) return "--cached"; // staged vs HEAD (local / pre-commit)
  // Compare the PR tip against the merge-base with its target branch.
  try {
    const mergeBase = git(`merge-base ${baseRef} HEAD`);
    return `${mergeBase}...HEAD`;
  } catch {
    return `${baseRef}...HEAD`;
  }
}

let changed;
try {
  changed = git(`diff --name-status ${diffRange()}`);
} catch (err) {
  console.error(
    `check-db-migrations: unable to compute git diff (${err.message}).`,
  );
  process.exit(0); // never fail the build on a git plumbing hiccup
}

const sqlChanges = changed
  .split("\n")
  .filter(Boolean)
  .map((line) => {
    const parts = line.split("\t");
    return { status: parts[0][0], file: parts[parts.length - 1] };
  })
  .filter((c) => c.file.endsWith(".sql"));

const errors = [];
const warnings = [];

for (const { status, file } of sqlChanges) {
  if (!ALLOWED_DIRS.some((dir) => file.startsWith(dir))) {
    errors.push(
      `  ✗ ${file}\n    SQL files must live in ${ALLOWED_DIRS.join(" or ")}.`,
    );
    continue;
  }
  // Modified (not added) migration → append-only violation.
  if (status === "M" && file.startsWith("supabase/migrations/")) {
    warnings.push(
      `  ⚠ ${file}\n    Migration edited. Migrations are append-only — editing an applied\n    migration corrupts DB state. Add a new migration instead.`,
    );
  }
  if (status !== "D" && file.startsWith("supabase/migrations/")) {
    const existing = viewsCreatedBefore(file);
    const flagged = unrestrictedOwnerViews(readFileSync(file, "utf8")).filter(
      // CREATE OR REPLACE of an earlier view keeps that view's privileges.
      (view) => !existing.has(view),
    );
    for (const view of flagged) {
      errors.push(
        `  ✗ ${file}\n    View "${view}" runs as its owner (no security_invoker = true), so it\n    bypasses RLS on the tables it reads. It inherits ALL for authenticated\n    from the default privileges; add "REVOKE ALL ON ${view} FROM PUBLIC, anon,\n    authenticated;" then GRANT only what's needed (usually SELECT TO\n    authenticated), and make its WHERE clause enforce who sees which rows.\n    Or use WITH (security_invoker = true) so RLS applies.`,
      );
    }
  }
}

/** Views created by migrations that sort before `file`. */
function viewsCreatedBefore(file) {
  const dir = "supabase/migrations";
  const names = new Set();
  for (const other of readdirSync(dir).sort()) {
    if (`${dir}/${other}` >= file) break;
    const sql = readFileSync(`${dir}/${other}`, "utf8");
    for (const m of sql.matchAll(
      /create\s+(?:or\s+replace\s+)?view\s+(?:public\.)?"?([a-z_][a-z0-9_]*)/gi,
    )) {
      names.add(m[1].toLowerCase());
    }
  }
  return names;
}

/**
 * Rule 3: views that run as their owner (the default — not security_invoker)
 * bypass RLS on every table they read, and default privileges hand them ALL
 * for authenticated. Each one must explicitly REVOKE ALL on itself in the same
 * migration so its privileges are deliberate.
 */
function unrestrictedOwnerViews(sql) {
  const text = sql.replace(/--[^\n]*/g, " ").replace(/\s+/g, " ");
  const views = [];
  const re =
    /create (?:or replace )?view (?:public\.)?("?[a-z_][a-z0-9_]*"?)(?: with \(([^)]*)\))?/gi;
  for (const m of text.matchAll(re)) {
    const name = m[1].replaceAll('"', "");
    if (/security_invoker\s*=\s*(true|on)/i.test(m[2] ?? "")) continue;
    const revoke = new RegExp(
      `revoke all (?:privileges )?on (?:table )?(?:public\\.)?"?${name}"?(?: |,|;)`,
      "i",
    );
    if (!revoke.test(text)) views.push(name);
  }
  return views;
}

if (warnings.length) {
  console.warn(
    "\ncheck-db-migrations: warnings\n" + warnings.join("\n") + "\n",
  );
}

if (errors.length) {
  console.error("\ncheck-db-migrations: errors\n" + errors.join("\n") + "\n");
  process.exit(1);
}

console.log("check-db-migrations: ok");
