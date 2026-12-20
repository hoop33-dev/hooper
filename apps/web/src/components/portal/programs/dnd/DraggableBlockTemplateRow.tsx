"use client";

import { cn } from "@/src/lib/cn";
import { useDraggable } from "@dnd-kit/core";

interface DraggableBlockTemplateRowProps {
  /** Full dnd drag id — see LibraryTemplate in blockTemplateFilter.ts. */
  dragId: string;
  name: string;
  exerciseCount: number;
  blockCount: number;
  /** "tile" is a card that fills its cell in the program tray's grid. */
  variant?: "list" | "card" | "tile";
  /** Highlights this row as the current keyboard-arrow selection — the
   * target of the Shift+A "quick add" shortcut. */
  isSelected?: boolean;
}

export function DraggableBlockTemplateRow({
  dragId,
  name,
  exerciseCount,
  blockCount,
  variant = "list",
  isSelected = false,
}: DraggableBlockTemplateRowProps) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: dragId,
  });

  const exerciseLabel = `${exerciseCount} exercise${exerciseCount === 1 ? "" : "s"}`;
  const countLabel =
    blockCount === 1 ? exerciseLabel : `${blockCount} blocks, ${exerciseLabel}`;

  if (variant !== "list") {
    return (
      <div
        ref={setNodeRef}
        {...attributes}
        {...listeners}
        className={cn(
          "border-portal-border bg-portal-bg flex-shrink-0 cursor-grab rounded-lg border px-2.5 py-2 select-none active:cursor-grabbing",
          variant === "tile" ? "h-full w-full min-w-0" : "w-[136px]",
          isDragging && "opacity-30",
          isSelected && "border-portal-orange ring-portal-orange ring-1",
        )}>
        <div className="text-portal-text1 truncate text-[11px] font-bold">
          {name}
        </div>
        <div className="text-portal-text3 mt-0.5 truncate text-[9px]">
          {countLabel}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      className={cn(
        "border-portal-border hover:bg-portal-orange-soft flex cursor-grab items-center gap-2 border-b px-3.5 py-2.5 select-none active:cursor-grabbing",
        isDragging && "opacity-30",
        isSelected && "bg-portal-orange-soft border-portal-orange",
      )}>
      <div className="min-w-0 flex-1">
        <div className="text-portal-text1 truncate text-[12px] font-semibold">
          {name}
        </div>
        <div className="text-portal-text3 mt-0.5 truncate text-[10px]">
          {countLabel}
        </div>
      </div>
    </div>
  );
}
