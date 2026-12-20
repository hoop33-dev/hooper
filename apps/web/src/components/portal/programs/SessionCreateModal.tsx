"use client";

import { cn } from "@/src/lib/cn";
import { PAGE_SIZE } from "@/src/lib/pagination";
import type { SessionRow } from "@hooper/db";
import { useState } from "react";
import { XIcon } from "../ui/icons";
import { PortalButton } from "../ui/PortalButton";
import { PortalInput } from "../ui/PortalInput";
import { useModalDismiss } from "../ui/useModalDismiss";
import { useLibraryPicker, type LibraryPicker } from "./library/libraryStore";
import {
  pickerBodyClass,
  PickerBusyBar,
  PickerCount,
  PickerPageJump,
  PickerStatus,
} from "./library/PickerChrome";

export type SessionCreateData =
  | { mode: "blank"; name: string; week_number: number }
  | { mode: "copy"; sourceSessionId: string; week_number: number }
  | { mode: "template"; sessionTemplateId: string; week_number: number };

interface SessionCreateModalProps {
  weekNumber: number;
  existingSessions: SessionRow[];
  /** Set when opened by dropping a library exercise on the "+ Add session"
   * zone — locks the modal to a plain named session (blank mode is the only
   * one that makes sense once an exercise is already picked) and shows what
   * will be added to its first block. */
  seedExerciseName?: string;
  onClose: () => void;
  onCreate: (data: SessionCreateData) => Promise<void>;
}

type Mode = "blank" | "copy" | "template";

function StartModeOption({
  label,
  description,
  active,
  onClick,
}: {
  label: string;
  description: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-lg border p-2.5 text-left ${
        active
          ? "border-portal-orange bg-portal-orange-soft"
          : "border-portal-border bg-portal-bg"
      }`}>
      <div
        className={`text-xs font-bold ${active ? "text-portal-orange" : "text-portal-text1"}`}>
        {label}
      </div>
      <div className="text-portal-text3 mt-0.5 text-[11px]">{description}</div>
    </button>
  );
}

function CopySourceList({
  sessions,
  sourceId,
  onSelect,
}: {
  sessions: SessionRow[];
  sourceId: string | null;
  onSelect: (id: string) => void;
}) {
  if (sessions.length === 0) {
    return (
      <div className="border-portal-border text-portal-text3 rounded-lg border p-3 text-center text-xs">
        No sessions to copy yet
      </div>
    );
  }
  return (
    <div className="border-portal-border max-h-40 overflow-y-auto rounded-lg border">
      {sessions.map((s) => (
        <button
          key={s.id}
          type="button"
          onClick={() => onSelect(s.id)}
          className={`border-portal-border flex w-full items-center gap-2 border-b px-3 py-2 text-left last:border-b-0 ${
            sourceId === s.id ? "bg-portal-orange-soft" : ""
          }`}>
          <span className="text-portal-text1 text-xs font-semibold">
            {s.name}
          </span>
          <span className="text-portal-text3 ml-auto flex-shrink-0 text-[10px]">
            Week {s.week_number}
          </span>
        </button>
      ))}
    </div>
  );
}

/** Block Library templates to start from: searchable, 25 a page (fetched
 * only while this mode is showing). */
function TemplateSourceList({
  templateId,
  onSelect,
}: {
  templateId: string | null;
  onSelect: (id: string) => void;
}) {
  const [search, setSearch] = useState("");
  const picker = useLibraryPicker("blocks", { search, size: PAGE_SIZE });
  const anyPicker = picker as LibraryPicker<unknown>;

  if (picker.data && picker.total === 0 && !picker.q && !search) {
    return (
      <div className="border-portal-border text-portal-text3 rounded-lg border p-3 text-center text-xs">
        No saved templates yet — save a block or session from a program first
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search templates…"
        className="border-portal-border bg-portal-bg text-portal-text1 focus:border-portal-orange h-8 w-full rounded-lg border px-2.5 text-xs outline-none"
      />
      <div className="border-portal-border relative max-h-48 overflow-y-auto rounded-lg border">
        <PickerBusyBar picker={anyPicker} />
        <PickerStatus
          picker={anyPicker}
          empty="No saved templates yet"
          onClearSearch={() => setSearch("")}
        />
        {!picker.data && !picker.error && (
          <div className="text-portal-text3 p-3 text-center text-xs">
            Loading…
          </div>
        )}
        <div className={pickerBodyClass(anyPicker)}>
          {picker.rows.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onSelect(t.id)}
              className={cn(
                "border-portal-border flex w-full items-center gap-2 border-b px-3 py-2 text-left last:border-b-0",
                templateId === t.id && "bg-portal-orange-soft",
              )}>
              <span className="text-portal-text1 text-xs font-semibold">
                {t.name}
              </span>
              <span className="text-portal-text3 ml-auto flex-shrink-0 text-[10px]">
                {t.blocks.length === 1
                  ? "1 block"
                  : `${t.blocks.length} blocks`}
              </span>
            </button>
          ))}
        </div>
      </div>
      <div className="flex items-center justify-between gap-2 text-xs text-[#5E585A] tabular-nums">
        <PickerCount picker={anyPicker} />
        <PickerPageJump picker={anyPicker} onPage={picker.setPage} />
      </div>
    </div>
  );
}

function ModalHeader({
  weekNumber,
  onClose,
}: {
  weekNumber: number;
  onClose: () => void;
}) {
  return (
    <div className="border-portal-border flex items-center justify-between border-b px-5 py-4">
      <div>
        <div className="text-portal-text3 text-[10px] font-bold tracking-wider uppercase">
          Week {weekNumber}
        </div>
        <h2 className="font-title text-portal-text1 text-base font-extrabold tracking-wide">
          Add session
        </h2>
      </div>
      <button
        type="button"
        onClick={onClose}
        className="border-portal-border text-portal-text2 flex h-7 w-7 items-center justify-center rounded-full border">
        <XIcon />
      </button>
    </div>
  );
}

interface ModalBodyProps {
  mode: Mode;
  onMode: (m: Mode) => void;
  name: string;
  onName: (v: string) => void;
  existingSessions: SessionRow[];
  sourceId: string | null;
  onSourceId: (id: string) => void;
  templateId: string | null;
  onTemplateId: (id: string) => void;
  seedExerciseName?: string;
}

function ModalBody({
  mode,
  onMode,
  name,
  onName,
  existingSessions,
  sourceId,
  onSourceId,
  templateId,
  onTemplateId,
  seedExerciseName,
}: ModalBodyProps) {
  if (seedExerciseName) {
    return (
      <div className="flex flex-col gap-3.5 px-5 py-4">
        <div className="border-portal-border bg-portal-bg rounded-lg border p-2.5 text-xs">
          <span className="text-portal-text3">Adding </span>
          <span className="text-portal-text1 font-semibold">
            {seedExerciseName}
          </span>
          <span className="text-portal-text3">
            {" "}
            to a new block in this session.
          </span>
        </div>
        <PortalInput
          label="Session name"
          value={name}
          onChange={(e) => onName(e.target.value)}
          placeholder="e.g. Upper Body Power"
          autoFocus
        />
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3.5 px-5 py-4">
      <div className="grid grid-cols-3 gap-2">
        <StartModeOption
          label="Blank session"
          description="Start with empty blocks"
          active={mode === "blank"}
          onClick={() => onMode("blank")}
        />
        <StartModeOption
          label="Copy existing"
          description="Duplicate a previous session"
          active={mode === "copy"}
          onClick={() => onMode("copy")}
        />
        <StartModeOption
          label="From template"
          description="Load a saved Block Library session"
          active={mode === "template"}
          onClick={() => onMode("template")}
        />
      </div>
      {mode === "blank" && (
        <PortalInput
          label="Session name"
          value={name}
          onChange={(e) => onName(e.target.value)}
          placeholder="e.g. Upper Body Power"
          autoFocus
        />
      )}
      {mode === "copy" && (
        <CopySourceList
          sessions={existingSessions}
          sourceId={sourceId}
          onSelect={onSourceId}
        />
      )}
      {mode === "template" && (
        <TemplateSourceList templateId={templateId} onSelect={onTemplateId} />
      )}
    </div>
  );
}

export function SessionCreateModal({
  weekNumber,
  existingSessions,
  seedExerciseName,
  onClose,
  onCreate,
}: SessionCreateModalProps) {
  const [mode, setMode] = useState<Mode>("blank");
  const [name, setName] = useState("");
  const [sourceId, setSourceId] = useState<string | null>(null);
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const onBackdropClick = useModalDismiss(onClose);

  const canSubmit =
    mode === "blank"
      ? name.trim().length > 0
      : mode === "copy"
        ? sourceId !== null
        : templateId !== null;

  async function handleCreate() {
    if (!canSubmit || saving) return;
    setSaving(true);
    if (mode === "blank") {
      await onCreate({
        mode: "blank",
        name: name.trim(),
        week_number: weekNumber,
      });
    } else if (mode === "copy" && sourceId) {
      await onCreate({
        mode: "copy",
        sourceSessionId: sourceId,
        week_number: weekNumber,
      });
    } else if (mode === "template" && templateId) {
      await onCreate({
        mode: "template",
        sessionTemplateId: templateId,
        week_number: weekNumber,
      });
    }
    setSaving(false);
  }

  return (
    <div
      onClick={onBackdropClick}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4">
      <div className="bg-portal-card w-full max-w-md rounded-2xl shadow-2xl">
        <ModalHeader weekNumber={weekNumber} onClose={onClose} />
        <ModalBody
          mode={mode}
          onMode={setMode}
          name={name}
          onName={setName}
          existingSessions={existingSessions}
          sourceId={sourceId}
          onSourceId={setSourceId}
          templateId={templateId}
          onTemplateId={setTemplateId}
          seedExerciseName={seedExerciseName}
        />
        <div className="border-portal-border flex justify-end gap-2 border-t px-5 py-4">
          <PortalButton variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </PortalButton>
          <PortalButton
            variant="primary"
            onClick={handleCreate}
            disabled={!canSubmit || saving}>
            {saving ? "Adding…" : "Add session"}
          </PortalButton>
        </div>
      </div>
    </div>
  );
}
