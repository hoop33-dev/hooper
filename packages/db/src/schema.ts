/**
 * STUB — do not hand-edit the real version.
 *
 * The authoritative Supabase schema types are generated from the shared
 * Supabase project once migrations have been applied:
 *
 *   supabase gen types typescript --project-id <id> > packages/db/src/schema.ts
 *
 * Replace this stub wholesale with the generated output. Both apps consume the
 * `Database` type from here (via `@hooper/db`), so there is a single source of
 * truth for the generated schema.
 */

// The Supabase-generated schema declares enums inline, so this file is kept
// self-contained (no import from ./index) to avoid a circular dependency.
type UserRoleEnum = "player" | "coach" | "parent";

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type ProfileRow = {
  id: string;
  auth_user_id: string;
  first_name: string | null;
  last_name: string | null;
  username: string | null;
  date_of_birth: string | null;
  mobile: string | null;
  region_id: string | null;
  bio: string | null;
  is_private: boolean;
  show_age: boolean;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
};

export type UserRoleRow = {
  id: string;
  profile_id: string;
  role: UserRoleEnum;
  created_at: string;
};

export type RegionRow = {
  id: string;
  name: string;
  slug: string;
  created_at: string;
};

/** view: profile_with_verification (security_invoker) — profiles joined to
 * auth.users, only readable where the caller's own profiles RLS allows the
 * underlying row. */
export type ProfileWithVerificationRow = ProfileRow & {
  is_verified: boolean;
  auth_email: string | null;
  last_sign_in_at: string | null;
};

/** view: program_recency (security_invoker) — dashboard sort key: most
 * recent completed session per program, if any. */
export type ProgramRecencyRow = {
  program_id: string;
  updated_at: string;
  last_completed_at: string | null;
  /** COALESCE(last_completed_at, updated_at) — the actual sort key. Sorting
   * by last_completed_at DESC NULLS LAST alone puts every completed program
   * ahead of every uncompleted one regardless of recency, so a newly
   * created/edited program can never surface once 6+ programs have any
   * completion. */
  recency_at: string;
};

/** view: team_recency (security_invoker) — dashboard sort key: most recent
 * team_members join date per team, if any. */
export type TeamRecencyRow = {
  team_id: string;
  updated_at: string;
  last_member_joined_at: string | null;
  /** COALESCE(last_member_joined_at, updated_at) — see ProgramRecencyRow.recency_at. */
  recency_at: string;
};

/** view: form_recency (security_invoker) — dashboard sort key: most recent
 * submitted response per form, if any. */
export type FormRecencyRow = {
  form_id: string;
  updated_at: string;
  last_submitted_at: string | null;
  /** COALESCE(last_submitted_at, updated_at) — see ProgramRecencyRow.recency_at. */
  recency_at: string;
};

export type TeamRow = {
  id: string;
  name: string;
  description: string | null;
  avatar_url: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export type TeamMemberRow = {
  team_id: string;
  profile_id: string;
  created_at: string;
};

/** view: team_memberships — manual team_members rows ∪ athletes holding an
 * active purchase of a package that includes the team. An athlete can
 * appear once per source, so dedupe by profile_id. */
export type TeamMembershipRow = {
  team_id: string;
  profile_id: string;
  joined_at: string;
  source: "manual" | "package";
  package_id: string | null;
  package_name: string | null;
};

/** view: team_member_counts (security_invoker) — distinct athletes per
 * team over team_memberships. Teams with no members have no row. */
export type TeamMemberCountRow = {
  team_id: string;
  member_count: number;
};

export type ProgramAthleteRow = {
  program_id: string;
  profile_id: string;
  created_at: string;
};

export type ProgramTeamRow = {
  program_id: string;
  team_id: string;
  created_at: string;
};

export type PackageBillingType = "recurring" | "one_time";
export type PackageBillingInterval = "week" | "month" | "quarter" | "year";

/** A sellable bundle of programs + coaches. `slug` is the permanent public
 * link id — immutable and never reused (rows are soft-deleted via
 * `deleted_at`, which RLS hides). Recurring packages set `billing_interval`;
 * one-off packages set `access_weeks` instead, or leave it null for
 * unlimited access. */
export type PackageRow = {
  id: string;
  slug: string;
  name: string;
  price_cents: number;
  currency: string;
  billing_type: PackageBillingType;
  billing_interval: PackageBillingInterval | null;
  access_weeks: number | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type PackageProgramRow = {
  package_id: string;
  program_id: string;
  created_at: string;
};

export type PackageTeamRow = {
  package_id: string;
  team_id: string;
  created_at: string;
};

/** view: package_program_access — programs an athlete gets through an
 * active package purchase, one row per (purchase, program). */
export type PackageProgramAccessRow = {
  profile_id: string;
  program_id: string;
  program_name: string;
  package_id: string;
  package_name: string;
};

export type PackageCoachRow = {
  package_id: string;
  profile_id: string;
  created_at: string;
};

export type BillingCustomerRow = {
  profile_id: string;
  stripe_customer_id: string;
  created_at: string;
};

export type PackagePurchaseKind = "subscription" | "one_time";
export type PackagePurchaseStatus =
  | "incomplete"
  | "active"
  | "past_due"
  | "canceled"
  | "expired";

/** A package bought through the billing portal. Written only by the Stripe
 * edge functions (service role); clients read their own rows. `payer` and
 * `athlete` are the same profile until buying for a child exists. One-off
 * purchases grant access until `access_until` (null = unlimited). */
export type PackagePurchaseRow = {
  id: string;
  package_id: string;
  payer_profile_id: string;
  athlete_profile_id: string;
  kind: PackagePurchaseKind;
  status: PackagePurchaseStatus;
  stripe_subscription_id: string | null;
  stripe_payment_intent_id: string | null;
  /** A coach-started one-off, charged by a (possibly scheduled) invoice. */
  stripe_invoice_id: string | null;
  amount_cents: number;
  currency: string;
  current_period_end: string | null;
  paid_at: string | null;
  access_until: string | null;
  canceled_at: string | null;
  /** Stopped by the payer; access runs to current_period_end, then ends. */
  cancel_at_period_end: boolean;
  cancel_reason: string | null;
  /** When access starts; null = from creation. Only a coach-started
   * package can start later than it was created. */
  starts_at: string | null;
  /** The first charge; null = charged at creation. */
  billing_starts_at: string | null;
  /** The coach who started it from the portal, if any. */
  created_by_coach: string | null;
  /** The purchase a coach's switch replaced this one with; cleared if this
   * one is kept. */
  switched_to_purchase_id: string | null;
  switched_at: string | null;
  created_at: string;
  updated_at: string;
};

/** view: package_buyers — coach-only, one row per purchase of a package
 * (abandoned 'incomplete' checkouts excluded) with the athlete's profile. */
export type PackageBuyerRow = {
  purchase_id: string;
  package_id: string;
  profile_id: string;
  first_name: string | null;
  last_name: string | null;
  username: string | null;
  avatar_url: string | null;
  kind: PackagePurchaseKind;
  status: PackagePurchaseStatus;
  /** Currently has access — purchase_is_live(), the same rule as
   * package_program_ids(). False for a package that hasn't started yet. */
  is_active: boolean;
  created_at: string;
  paid_at: string | null;
  current_period_end: string | null;
  access_until: string | null;
  canceled_at: string | null;
  cancel_at_period_end: boolean;
  package_slug: string;
  starts_at: string | null;
  /** The package a switch replaced this one with. */
  switched_to_package_name: string | null;
};

/** view: package_buyer_counts — coach-only, one row per live package with
 * at least one purchase. */
export type PackageBuyerCountRow = {
  package_id: string;
  package_slug: string;
  /** Distinct athletes with access right now. */
  active_buyers: number;
  /** Every purchase, ended ones included. */
  purchases: number;
};

/** Steps as replace_sequence_steps / save_sequence take them, in display
 * order with picks already normalized for the set count. */
export type SequenceStepsPayload = {
  label: string;
  category_id: string | null;
  picks: { set_index: number; exercise_id: string }[];
}[];

/** get_public_package(slug) — the anon-readable checkout view of a package. */
export type PublicPackage = {
  id: string;
  slug: string;
  name: string;
  price_cents: number;
  currency: string;
  billing_type: PackageBillingType;
  billing_interval: PackageBillingInterval | null;
  access_weeks: number | null;
  programs: { name: string; weeks: number; session_count: number }[];
  coaches: { first_name: string | null; last_name: string | null }[];
  teams: { name: string; member_count: number }[];
};

/** my_package_purchases() — purchases the caller paid for or receives,
 * joined to package display fields and who each one is for (a payer sees
 * their children's purchases alongside their own). */
export type MyPackagePurchase = Pick<
  PackagePurchaseRow,
  | "id"
  | "package_id"
  | "kind"
  | "status"
  | "amount_cents"
  | "currency"
  | "current_period_end"
  | "access_until"
  | "paid_at"
  | "canceled_at"
  | "cancel_at_period_end"
  | "created_at"
  | "payer_profile_id"
  | "athlete_profile_id"
  | "starts_at"
> & {
  package_name: string;
  package_slug: string;
  billing_type: PackageBillingType;
  billing_interval: PackageBillingInterval | null;
  access_weeks: number | null;
  athlete_first_name: string | null;
  athlete_last_name: string | null;
  athlete_username: string | null;
  program_names: string[];
  coach_names: string[];
  team_names: string[];
  /** The team_names this purchase alone keeps the athlete on — what
   * stopping it would remove them from. */
  leaving_team_names: string[];
  /** The package a coach's switch replaced this one with. */
  switched_to_package_name: string | null;
};

/** my_children() — the caller's actively linked children. */
export type MyChild = {
  profile_id: string;
  first_name: string | null;
  last_name: string | null;
  username: string;
  date_of_birth: string | null;
  region_id: string | null;
  has_real_email: boolean;
  linked_at: string;
};

export type ExerciseCategoryRow = {
  id: string;
  name: string;
  description: string | null;
  parent_id: string | null;
  position: number;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export type ExerciseVideoSource = "upload" | "link";
export type ExerciseVideoOrientation = "landscape" | "portrait";

export type ExerciseRow = {
  id: string;
  name: string;
  description: string | null;
  video_url: string | null;
  /** Whether video_url points at an uploaded file or an external link. Null iff video_url is null. */
  video_source: ExerciseVideoSource | null;
  /** Landscape vs portrait framing for the in-app player, so it can rotate a
   * landscape video to fill its always-portrait frame. Computed once
   * server-side from YouTube's oEmbed thumbnail dimensions when video_source
   * is "link"; always null for "upload" (the player reads orientation live
   * from the decoded video instead) and when there's no video. */
  video_orientation: ExerciseVideoOrientation | null;
  /** Captured client-side at upload time (see
   * apps/web/src/lib/videoThumbnailCapture.ts) — uploads have no
   * ID-derived thumbnail the way YouTube links do. Null for "link" videos
   * (mobile derives their thumbnail from the URL) and when there's no
   * video. */
  video_thumbnail_url: string | null;
  /** The base exercise this is a variant of — null for a base exercise.
   * Single-level only (a variant's own parent_id is never itself set),
   * enforced at the app layer, not the DB. */
  parent_id: string | null;
  /** Default style/descriptor for this exercise (e.g. "should be dying") —
   * copied onto block_exercises.style_id when placed into a program, then
   * freely editable per placement. */
  default_style_id: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export type ExerciseStyleRow = {
  id: string;
  name: string;
  description: string | null;
  position: number;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export type ExerciseCategoryLinkRow = {
  exercise_id: string;
  category_id: string;
};

export type UnitTypeRow = {
  id: string;
  name: string;
  description: string | null;
  position: number;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export type ExerciseUnitTypeRow = {
  exercise_id: string;
  unit_type_id: string;
  position: number;
};

/** One of up to 5 captioned photos on an exercise, shown after the demo
 * video in `position` order. `storage_path` is the object path in the
 * exercise-photos bucket (kept so a removed photo's file can be deleted). */
export type ExercisePhotoRow = {
  id: string;
  exercise_id: string;
  position: number;
  url: string;
  storage_path: string;
  caption: string;
  created_at: string;
};

export type ProgramStatus = "draft" | "active";

export type ProgramRow = {
  id: string;
  name: string;
  description: string | null;
  notes: string | null;
  weeks: number;
  status: ProgramStatus;
  created_by: string;
  /** Profile that last edited the program or anything in it. Null only if
   * that profile has since been deleted. */
  updated_by: string | null;
  /** At most one form per program; the same form may be attached to many
   * programs (see FormRow) — null when no form is attached. */
  form_id: string | null;
  created_at: string;
  updated_at: string;
};

export type SessionRow = {
  id: string;
  program_id: string;
  week_number: number;
  name: string;
  position: number;
  /** Shared across sessions duplicated together across weeks — null when
   * this session isn't linked to any others. */
  link_group_id: string | null;
  created_at: string;
  updated_at: string;
};

export type BlockRow = {
  id: string;
  session_id: string;
  name: string;
  color: string;
  position: number;
  /** Shared across the corresponding block in each linked sibling session. */
  link_group_id: string | null;
  /** When true, `sets` is the shared round count for every exercise placed
   * in this block (a superset/circuit) — each block_exercises.sets is kept
   * in sync with it by the app layer. */
  is_superset: boolean;
  /** Only meaningful when is_superset is true; null otherwise. */
  sets: number | null;
  created_at: string;
  updated_at: string;
};

export type BlockExerciseRow = {
  id: string;
  block_id: string;
  /** Null iff this placement is a sequence (sequence_name is set instead). */
  exercise_id: string | null;
  position: number;
  sets: number;
  notes: string | null;
  /** Shared across the corresponding placement in each linked sibling block. */
  link_group_id: string | null;
  /** Copied from exercise.default_style_id when placed, then editable per
   * placement — null if the exercise has no default and none was chosen. */
  style_id: string | null;
  /** Set iff this placement is a sequence — a copy of a library sequence
   * (or a fresh one) whose steps live in block_exercise_sequence_steps. */
  sequence_name: string | null;
  sequence_description: string | null;
  /** The library sequence this was copied from, if any. Informational only. */
  source_sequence_id: string | null;
  created_at: string;
  updated_at: string;
};

export type EnteredBy = "coach" | "athlete";

export type BlockExerciseSetVariantRow = {
  block_exercise_id: string;
  /** Which set (0-indexed) this override applies to. */
  set_index: number;
  /** The variant exercise to use for this set instead of the placement's
   * own exercise_id. A row only exists when the set's variant differs from
   * the placement default — sparse, not one row per set. */
  exercise_id: string;
};

export type BlockExerciseSetStyleRow = {
  block_exercise_id: string;
  /** Which set (0-indexed) this override applies to. */
  set_index: number;
  /** The style to use for this set instead of the placement's own style_id
   * — null means this set explicitly has no style, distinct from the row
   * not existing at all (which means "inherits the placement default"). A
   * row only exists when the set's style differs from the placement
   * default — sparse, not one row per set. */
  style_id: string | null;
};

export type BlockExerciseMeasurementRow = {
  block_exercise_id: string;
  /** Which unit-type slot this is (Reps, Weight, ... — up to 3 per
   * placement), not which set. */
  position: number;
  /** Which set (0-indexed) this value belongs to — a placement with `sets`
   * sets has `sets` rows per unit-type slot, one per set_index, so a
   * pyramid/wave set can hold a distinct value per set. */
  set_index: number;
  unit_type: string;
  value: number | null;
  value_entered_by: EnteredBy;
  value_unit: string | null;
  created_at: string;
  updated_at: string;
};

/** A step of a placed sequence (e.g. "Dribble", "Finish"). `category_id`
 * only narrows the exercise picker; it doesn't constrain picks. */
export type SequenceStepRow = {
  id: string;
  position: number;
  label: string;
  category_id: string | null;
};

/** The exercise used for a step on one set. Sparse: set 0 defines the
 * step, and a later set carries the latest earlier pick forward until it
 * has its own row. */
export type SequenceStepPickRow = {
  step_id: string;
  set_index: number;
  exercise_id: string;
};

export type BlockExerciseSequenceStepRow = SequenceStepRow & {
  block_exercise_id: string;
};

export type BlockTemplateExerciseSequenceStepRow = SequenceStepRow & {
  block_template_exercise_id: string;
};

export type LibrarySequenceRow = {
  id: string;
  name: string;
  description: string | null;
  sets: number;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export type LibrarySequenceStepRow = SequenceStepRow & {
  sequence_id: string;
};

export type LibrarySequenceMeasurementRow = {
  sequence_id: string;
  position: number;
  set_index: number;
  unit_type: string;
  value: number | null;
  value_entered_by: EnteredBy;
  value_unit: string | null;
};

export type ProgramSourceRow = {
  id: string;
  source_program_id: string;
  destination_program_id: string;
  created_at: string;
};

export type SessionTemplateRow = {
  id: string;
  name: string;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export type BlockTemplateRow = {
  id: string;
  session_template_id: string;
  name: string;
  color: string;
  position: number;
  is_superset: boolean;
  sets: number | null;
  created_at: string;
  updated_at: string;
};

export type BlockTemplateExerciseRow = {
  id: string;
  block_template_id: string;
  exercise_id: string | null;
  position: number;
  sets: number;
  notes: string | null;
  sequence_name: string | null;
  sequence_description: string | null;
  source_sequence_id: string | null;
  created_at: string;
  updated_at: string;
};

export type BlockTemplateExerciseMeasurementRow = {
  block_template_exercise_id: string;
  position: number;
  set_index: number;
  unit_type: string;
  value: number | null;
  value_entered_by: EnteredBy;
  value_unit: string | null;
  created_at: string;
  updated_at: string;
};

export type FormRow = {
  id: string;
  name: string;
  description: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export type FormQuestionType =
  | "short_text"
  | "number"
  | "slider"
  | "dropdown"
  | "yes_no";

export type FormQuestionUnit =
  | "secs"
  | "mins"
  | "hrs"
  | "kg"
  | "lbs"
  | "reps"
  | "%";

export type FormQuestionRow = {
  id: string;
  form_id: string;
  position: number;
  prompt: string;
  description: string | null;
  type: FormQuestionType;
  required: boolean;
  /** Only meaningful for 'number' and 'slider' questions — a UI concern,
   * same convention as block_exercises.reps/value. */
  min_value: number | null;
  max_value: number | null;
  /** Only meaningful for 'number' questions. */
  unit: FormQuestionUnit | null;
  /** Only meaningful for 'slider' questions — labels for the fixed 1-10
   * scale's low/high ends (e.g. "Need Recovery" / "Ready to grind"). */
  min_label: string | null;
  max_label: string | null;
  created_at: string;
  updated_at: string;
};

export type FormQuestionOptionRow = {
  question_id: string;
  /** 0-4 — up to 5 options, 'dropdown' questions only. */
  position: number;
  label: string;
};

export type SessionCompletionStatus = "in_progress" | "completed" | "abandoned";

export type SessionCompletionRow = {
  id: string;
  session_id: string;
  athlete_profile_id: string;
  status: SessionCompletionStatus;
  started_at: string;
  completed_at: string | null;
  /** Local calendar day, set by the client — avoids UTC day-boundary skew. */
  session_date: string;
  paused_at: string | null;
  paused_duration_seconds: number;
  /** Computed once at completion; null until then. */
  active_duration_seconds: number | null;
  effort_rpe: number | null;
  pre_form_response_id: string | null;
  created_at: string;
  updated_at: string;
};

export type MeasurementLogStatus = "pending" | "completed" | "skipped";

export type AthleteMeasurementLogRow = {
  session_completion_id: string;
  block_exercise_id: string;
  /** Which unit-type slot, matches block_exercise_measurements.position. */
  position: number;
  set_index: number;
  athlete_profile_id: string;
  /** The exercise resolved for this set; null for a sequence placement. */
  exercise_id: string | null;
  unit_type: string;
  /** Snapshot of the coach's planned value at logging time. */
  planned_value: number | null;
  actual_value: number | null;
  status: MeasurementLogStatus;
  logged_at: string | null;
  created_at: string;
  updated_at: string;
};

export type FormResponseRow = {
  id: string;
  form_id: string;
  athlete_profile_id: string;
  session_completion_id: string | null;
  /** question_id -> answer value. */
  answers: Json;
  submitted_at: string;
};

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: ProfileRow;
        Insert: Partial<ProfileRow>;
        Update: Partial<ProfileRow>;
        Relationships: [];
      };
      user_roles: {
        Row: UserRoleRow;
        Insert: Partial<UserRoleRow>;
        Update: Partial<UserRoleRow>;
        Relationships: [];
      };
      regions: {
        Row: RegionRow;
        Insert: Partial<RegionRow> & Pick<RegionRow, "name" | "slug">;
        Update: Partial<RegionRow>;
        Relationships: [];
      };
      teams: {
        Row: TeamRow;
        Insert: Partial<TeamRow> & Pick<TeamRow, "name" | "created_by">;
        Update: Partial<TeamRow>;
        Relationships: [];
      };
      team_members: {
        Row: TeamMemberRow;
        Insert: Partial<TeamMemberRow> &
          Pick<TeamMemberRow, "team_id" | "profile_id">;
        Update: Partial<TeamMemberRow>;
        Relationships: [];
      };
      program_athletes: {
        Row: ProgramAthleteRow;
        Insert: Partial<ProgramAthleteRow> &
          Pick<ProgramAthleteRow, "program_id" | "profile_id">;
        Update: Partial<ProgramAthleteRow>;
        Relationships: [];
      };
      program_teams: {
        Row: ProgramTeamRow;
        Insert: Partial<ProgramTeamRow> &
          Pick<ProgramTeamRow, "program_id" | "team_id">;
        Update: Partial<ProgramTeamRow>;
        Relationships: [];
      };
      packages: {
        Row: PackageRow;
        Insert: Partial<PackageRow> &
          Pick<
            PackageRow,
            "slug" | "name" | "price_cents" | "billing_type" | "created_by"
          >;
        Update: Partial<PackageRow>;
        Relationships: [];
      };
      package_programs: {
        Row: PackageProgramRow;
        Insert: Partial<PackageProgramRow> &
          Pick<PackageProgramRow, "package_id" | "program_id">;
        Update: Partial<PackageProgramRow>;
        Relationships: [];
      };
      package_teams: {
        Row: PackageTeamRow;
        Insert: Partial<PackageTeamRow> &
          Pick<PackageTeamRow, "package_id" | "team_id">;
        Update: Partial<PackageTeamRow>;
        Relationships: [];
      };
      package_coaches: {
        Row: PackageCoachRow;
        Insert: Partial<PackageCoachRow> &
          Pick<PackageCoachRow, "package_id" | "profile_id">;
        Update: Partial<PackageCoachRow>;
        Relationships: [];
      };
      billing_customers: {
        Row: BillingCustomerRow;
        Insert: Partial<BillingCustomerRow> &
          Pick<BillingCustomerRow, "profile_id" | "stripe_customer_id">;
        Update: Partial<BillingCustomerRow>;
        Relationships: [];
      };
      package_purchases: {
        Row: PackagePurchaseRow;
        Insert: Partial<PackagePurchaseRow> &
          Pick<
            PackagePurchaseRow,
            | "package_id"
            | "payer_profile_id"
            | "athlete_profile_id"
            | "kind"
            | "amount_cents"
            | "currency"
          >;
        Update: Partial<PackagePurchaseRow>;
        Relationships: [];
      };
      exercise_categories: {
        Row: ExerciseCategoryRow;
        Insert: Partial<ExerciseCategoryRow> &
          Pick<ExerciseCategoryRow, "name" | "created_by">;
        Update: Partial<ExerciseCategoryRow>;
        Relationships: [];
      };
      exercises: {
        Row: ExerciseRow;
        Insert: Partial<ExerciseRow> & Pick<ExerciseRow, "name" | "created_by">;
        Update: Partial<ExerciseRow>;
        Relationships: [];
      };
      exercise_category_links: {
        Row: ExerciseCategoryLinkRow;
        Insert: ExerciseCategoryLinkRow;
        Update: Partial<ExerciseCategoryLinkRow>;
        Relationships: [];
      };
      exercise_unit_types: {
        Row: ExerciseUnitTypeRow;
        Insert: ExerciseUnitTypeRow;
        Update: Partial<ExerciseUnitTypeRow>;
        Relationships: [];
      };
      exercise_photos: {
        Row: ExercisePhotoRow;
        Insert: Omit<ExercisePhotoRow, "id" | "created_at"> &
          Partial<Pick<ExercisePhotoRow, "id" | "created_at">>;
        Update: Partial<ExercisePhotoRow>;
        Relationships: [];
      };
      exercise_styles: {
        Row: ExerciseStyleRow;
        Insert: Partial<ExerciseStyleRow> &
          Pick<ExerciseStyleRow, "name" | "created_by">;
        Update: Partial<ExerciseStyleRow>;
        Relationships: [];
      };
      unit_types: {
        Row: UnitTypeRow;
        Insert: Partial<UnitTypeRow> & Pick<UnitTypeRow, "name" | "created_by">;
        Update: Partial<UnitTypeRow>;
        Relationships: [];
      };
      programs: {
        Row: ProgramRow;
        Insert: Partial<ProgramRow> &
          Pick<ProgramRow, "name" | "weeks" | "created_by">;
        Update: Partial<ProgramRow>;
        Relationships: [];
      };
      sessions: {
        Row: SessionRow;
        Insert: Partial<SessionRow> &
          Pick<SessionRow, "program_id" | "week_number" | "name">;
        Update: Partial<SessionRow>;
        Relationships: [];
      };
      blocks: {
        Row: BlockRow;
        Insert: Partial<BlockRow> &
          Pick<BlockRow, "session_id" | "name" | "color">;
        Update: Partial<BlockRow>;
        Relationships: [];
      };
      block_exercises: {
        Row: BlockExerciseRow;
        Insert: Partial<BlockExerciseRow> & Pick<BlockExerciseRow, "block_id">;
        Update: Partial<BlockExerciseRow>;
        Relationships: [];
      };
      block_exercise_measurements: {
        Row: BlockExerciseMeasurementRow;
        Insert: Partial<BlockExerciseMeasurementRow> &
          Pick<
            BlockExerciseMeasurementRow,
            "block_exercise_id" | "position" | "unit_type"
          >;
        Update: Partial<BlockExerciseMeasurementRow>;
        Relationships: [];
      };
      block_exercise_set_variants: {
        Row: BlockExerciseSetVariantRow;
        Insert: BlockExerciseSetVariantRow;
        Update: Partial<BlockExerciseSetVariantRow>;
        Relationships: [];
      };
      block_exercise_set_styles: {
        Row: BlockExerciseSetStyleRow;
        Insert: BlockExerciseSetStyleRow;
        Update: Partial<BlockExerciseSetStyleRow>;
        Relationships: [];
      };
      block_exercise_sequence_steps: {
        Row: BlockExerciseSequenceStepRow;
        Insert: Partial<BlockExerciseSequenceStepRow> &
          Pick<BlockExerciseSequenceStepRow, "block_exercise_id">;
        Update: Partial<BlockExerciseSequenceStepRow>;
        Relationships: [];
      };
      block_exercise_sequence_picks: {
        Row: SequenceStepPickRow;
        Insert: SequenceStepPickRow;
        Update: Partial<SequenceStepPickRow>;
        Relationships: [];
      };
      block_template_exercise_sequence_steps: {
        Row: BlockTemplateExerciseSequenceStepRow;
        Insert: Partial<BlockTemplateExerciseSequenceStepRow> &
          Pick<
            BlockTemplateExerciseSequenceStepRow,
            "block_template_exercise_id"
          >;
        Update: Partial<BlockTemplateExerciseSequenceStepRow>;
        Relationships: [];
      };
      block_template_exercise_sequence_picks: {
        Row: SequenceStepPickRow;
        Insert: SequenceStepPickRow;
        Update: Partial<SequenceStepPickRow>;
        Relationships: [];
      };
      sequences: {
        Row: LibrarySequenceRow;
        Insert: Partial<LibrarySequenceRow> &
          Pick<LibrarySequenceRow, "name" | "created_by">;
        Update: Partial<LibrarySequenceRow>;
        Relationships: [];
      };
      sequence_steps: {
        Row: LibrarySequenceStepRow;
        Insert: Partial<LibrarySequenceStepRow> &
          Pick<LibrarySequenceStepRow, "sequence_id">;
        Update: Partial<LibrarySequenceStepRow>;
        Relationships: [];
      };
      sequence_step_picks: {
        Row: SequenceStepPickRow;
        Insert: SequenceStepPickRow;
        Update: Partial<SequenceStepPickRow>;
        Relationships: [];
      };
      sequence_measurements: {
        Row: LibrarySequenceMeasurementRow;
        Insert: Partial<LibrarySequenceMeasurementRow> &
          Pick<
            LibrarySequenceMeasurementRow,
            "sequence_id" | "position" | "unit_type"
          >;
        Update: Partial<LibrarySequenceMeasurementRow>;
        Relationships: [];
      };
      program_sources: {
        Row: ProgramSourceRow;
        Insert: Partial<ProgramSourceRow> &
          Pick<
            ProgramSourceRow,
            "source_program_id" | "destination_program_id"
          >;
        Update: Partial<ProgramSourceRow>;
        Relationships: [];
      };
      session_templates: {
        Row: SessionTemplateRow;
        Insert: Partial<SessionTemplateRow> &
          Pick<SessionTemplateRow, "name" | "created_by">;
        Update: Partial<SessionTemplateRow>;
        Relationships: [];
      };
      block_templates: {
        Row: BlockTemplateRow;
        Insert: Partial<BlockTemplateRow> &
          Pick<BlockTemplateRow, "session_template_id" | "name" | "color">;
        Update: Partial<BlockTemplateRow>;
        Relationships: [];
      };
      block_template_exercises: {
        Row: BlockTemplateExerciseRow;
        Insert: Partial<BlockTemplateExerciseRow> &
          Pick<BlockTemplateExerciseRow, "block_template_id">;
        Update: Partial<BlockTemplateExerciseRow>;
        Relationships: [];
      };
      block_template_exercise_measurements: {
        Row: BlockTemplateExerciseMeasurementRow;
        Insert: Partial<BlockTemplateExerciseMeasurementRow> &
          Pick<
            BlockTemplateExerciseMeasurementRow,
            "block_template_exercise_id" | "position" | "unit_type"
          >;
        Update: Partial<BlockTemplateExerciseMeasurementRow>;
        Relationships: [];
      };
      forms: {
        Row: FormRow;
        Insert: Partial<FormRow> & Pick<FormRow, "name" | "created_by">;
        Update: Partial<FormRow>;
        Relationships: [];
      };
      form_questions: {
        Row: FormQuestionRow;
        Insert: Partial<FormQuestionRow> &
          Pick<FormQuestionRow, "form_id" | "prompt" | "type">;
        Update: Partial<FormQuestionRow>;
        Relationships: [];
      };
      form_question_options: {
        Row: FormQuestionOptionRow;
        Insert: FormQuestionOptionRow;
        Update: Partial<FormQuestionOptionRow>;
        Relationships: [];
      };
      session_completions: {
        Row: SessionCompletionRow;
        Insert: Partial<SessionCompletionRow> &
          Pick<SessionCompletionRow, "session_id" | "athlete_profile_id">;
        Update: Partial<SessionCompletionRow>;
        Relationships: [];
      };
      athlete_measurement_logs: {
        Row: AthleteMeasurementLogRow;
        Insert: Partial<AthleteMeasurementLogRow> &
          Pick<
            AthleteMeasurementLogRow,
            | "session_completion_id"
            | "block_exercise_id"
            | "position"
            | "set_index"
            | "athlete_profile_id"
            | "exercise_id"
            | "unit_type"
          >;
        Update: Partial<AthleteMeasurementLogRow>;
        Relationships: [];
      };
      form_responses: {
        Row: FormResponseRow;
        Insert: Partial<FormResponseRow> &
          Pick<FormResponseRow, "form_id" | "athlete_profile_id">;
        Update: Partial<FormResponseRow>;
        Relationships: [];
      };
    };
    Views: {
      profile_with_verification: {
        Row: ProfileWithVerificationRow;
        Relationships: [];
      };
      program_recency: {
        Row: ProgramRecencyRow;
        Relationships: [];
      };
      team_recency: {
        Row: TeamRecencyRow;
        Relationships: [];
      };
      team_memberships: {
        Row: TeamMembershipRow;
        Relationships: [];
      };
      team_member_counts: {
        Row: TeamMemberCountRow;
        Relationships: [];
      };
      package_program_access: {
        Row: PackageProgramAccessRow;
        Relationships: [];
      };
      package_buyers: {
        Row: PackageBuyerRow;
        Relationships: [];
      };
      package_buyer_counts: {
        Row: PackageBuyerCountRow;
        Relationships: [];
      };
      form_recency: {
        Row: FormRecencyRow;
        Relationships: [];
      };
    };
    Functions: {
      get_athlete_last_sign_ins: {
        Args: { p_profile_ids: string[] };
        Returns: { profile_id: string; last_sign_in_at: string | null }[];
      };
      list_athletes_by_last_sign_in: {
        Args: { p_limit: number };
        Returns: { profile_id: string; last_sign_in_at: string | null }[];
      };
      is_username_available: {
        Args: { p_username: string };
        Returns: boolean;
      };
      package_slug_available: {
        Args: { p_slug: string };
        Returns: boolean;
      };
      soft_delete_package: {
        Args: { p_package_id: string };
        Returns: undefined;
      };
      replace_exercise_photos: {
        Args: {
          p_exercise_id: string;
          p_photos: { storage_path: string; url: string; caption: string }[];
        };
        Returns: undefined;
      };
      replace_sequence_steps: {
        Args: {
          p_owner: "library" | "placement" | "template";
          p_parent_id: string;
          p_steps: SequenceStepsPayload;
        };
        Returns: undefined;
      };
      save_sequence: {
        Args: {
          p_sequence_id: string;
          p_name: string;
          p_description: string | null;
          p_sets: number;
          p_measurements: {
            position: number;
            set_index: number;
            unit_type: string;
            value: number | null;
            value_entered_by: string;
            value_unit: string | null;
          }[];
          p_steps: SequenceStepsPayload;
        };
        Returns: LibrarySequenceRow;
      };
      get_public_package: {
        Args: { p_slug: string };
        Returns: PublicPackage | null;
      };
      package_program_ids: {
        Args: { p_athlete_profile_id: string };
        Returns: string[];
      };
      /** AthleteProgramCard[] (packages/api program.service) as jsonb. */
      athlete_program_cards: {
        Args: { p_athlete_profile_id: string };
        Returns: unknown;
      };
      my_package_purchases: {
        Args: Record<string, never>;
        Returns: MyPackagePurchase[];
      };
      my_children: {
        Args: Record<string, never>;
        Returns: MyChild[];
      };
      coach_athlete_account: {
        Args: { p_profile_id: string };
        Returns: {
          email: string | null;
          has_real_email: boolean;
          joined_at: string;
          last_sign_in_at: string | null;
          parent_name: string | null;
        }[];
      };
      /** One page of exercise ids, best match first, plus the total
       * (20261220000000_list_pagination.sql). */
      search_exercise_ids: {
        Args: {
          p_query?: string | null;
          p_category_ids?: string[] | null;
          p_bases_only?: boolean;
          p_limit?: number;
          p_offset?: number;
        };
        Returns: { total: number; ids: string[] }[];
      };
      /** The same page with the rows (and their variants) embedded, in one
       * round-trip (20261221000000_search_exercises_page.sql). `rows` is
       * unordered; `ids` carries the ranked order. */
      search_exercises_page: {
        Args: {
          p_query?: string | null;
          p_category_ids?: string[] | null;
          p_bases_only?: boolean;
          p_limit?: number;
          p_offset?: number;
        };
        Returns: { total: number; ids: string[]; rows: unknown[] };
      };
      coach_athlete_programs: {
        Args: { p_profile_ids: string[] };
        Returns: {
          profile_id: string;
          programs: { id: string; name: string }[];
        }[];
      };
      coach_update_athlete_profile: {
        Args: {
          p_profile_id: string;
          p_first_name: string;
          p_last_name: string;
          p_username: string;
          p_mobile: string | null;
          p_date_of_birth: string | null;
          p_region_id: string | null;
          p_bio: string | null;
        };
        Returns: undefined;
      };
    };
    Enums: {
      user_role: UserRoleEnum;
      program_status: ProgramStatus;
    };
    CompositeTypes: { [_ in never]: never };
  };
};
