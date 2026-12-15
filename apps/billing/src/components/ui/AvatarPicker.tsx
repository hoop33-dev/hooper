"use client";

import { CameraIcon } from "@/src/components/icons";
import { Avatar } from "@/src/components/ui/primitives";
import type { Result } from "@/src/lib/result";
import { ok } from "@/src/lib/result";
import {
  AVATAR_TYPES,
  avatarFileError,
  removeOldAvatars,
  uploadAvatar,
} from "@/src/services/avatar.client";
import { useEffect, useRef, useState, type ReactNode } from "react";

/** Loads and decodes `url` so swapping an <img> to it paints instantly. */
async function preload(url: string): Promise<void> {
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
  } catch {
    // Worst case the swap shows a brief load; never block the save on it.
  }
}

export type AvatarDraft = ReturnType<typeof useAvatarDraft>;

/** A photo picked but not saved yet. Nothing uploads until the form's save
 * calls `upload()`; after the save succeeds the form calls `saved(url)`.
 *
 * The picked image stays as the preview until the server re-render hands
 * back that URL as `imageUrl`, so the old photo never flashes in between. */
export function useAvatarDraft(profileId: string, imageUrl: string | null) {
  const [file, setFile] = useState<File | null>(null);
  const [savedUrl, setSavedUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (savedUrl && imageUrl === savedUrl) {
      setFile(null);
      setSavedUrl(null);
    }
  }, [imageUrl, savedUrl]);

  return {
    file,
    error,
    /** A photo is picked and hasn't been saved. */
    unsaved: file !== null && savedUrl === null,
    choose(next: File) {
      const invalid = avatarFileError(next);
      setError(invalid);
      if (invalid) return;
      setFile(next);
      setSavedUrl(null);
    },
    discard() {
      setFile(null);
      setError(null);
    },
    /** Uploads the picked photo: its URL, or null when nothing's picked. */
    async upload(): Promise<Result<string | null>> {
      if (!file || savedUrl) return ok(null);
      const res = await uploadAvatar(profileId, file);
      if (!res.ok) {
        setError(res.error);
        return res;
      }
      setError(null);
      await preload(res.data);
      return res;
    },
    /** Call after the save went through with the URL `upload()` gave. */
    saved(url: string | null) {
      if (!url) return;
      setSavedUrl(url);
      void removeOldAvatars(profileId, url);
    },
  };
}

/** An avatar you click to pick a new photo, with `children` (name etc.)
 * beside it. The pick is only a preview, with Undo, until the form saves. */
export function AvatarPicker({
  draft,
  initials,
  imageUrl,
  size = 52,
  tone = "navy",
  disabled = false,
  className,
  children,
}: {
  draft: AvatarDraft;
  initials: string;
  imageUrl: string | null;
  size?: number;
  tone?: "orange" | "blue" | "navy" | "slate";
  disabled?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  const preview = useObjectUrl(draft.file);
  const label = imageUrl || draft.file ? "Change photo" : "Add photo";

  return (
    <div className={className}>
      <div className="flex items-center gap-3.5">
        <button
          type="button"
          onClick={() => input.current?.click()}
          disabled={disabled}
          aria-label={label}
          title={label}
          className="group relative shrink-0 rounded-full disabled:cursor-wait">
          <span className={disabled ? "block opacity-60" : "block"}>
            <Avatar
              initials={initials}
              imageUrl={preview ?? imageUrl}
              size={size}
              tone={tone}
            />
          </span>
          <span className="border-bp-card bg-ink group-hover:bg-orange absolute -right-0.5 -bottom-0.5 flex h-[22px] w-[22px] items-center justify-center rounded-full border-2 text-white">
            <CameraIcon size={11} />
          </span>
        </button>
        <input
          ref={input}
          type="file"
          accept={AVATAR_TYPES.join(",")}
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) draft.choose(file);
            e.target.value = "";
          }}
        />
        {children}
      </div>
      {draft.error ? (
        <p role="alert" className="text-danger mt-2 text-[12.5px]">
          {draft.error}
        </p>
      ) : (
        draft.unsaved && (
          <p className="text-bp-text2 mt-2 text-[12.5px]">
            New photo selected. Save changes to apply it.{" "}
            <button
              type="button"
              onClick={draft.discard}
              disabled={disabled}
              className="text-bp-text1 font-semibold underline underline-offset-2">
              Undo
            </button>
          </p>
        )
      )}
    </div>
  );
}

/** An object URL for `file`, revoked when the file changes or on unmount. */
function useObjectUrl(file: File | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) {
      setUrl(null);
      return;
    }
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url;
}
