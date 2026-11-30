"use client";

import { CameraIcon } from "@/src/components/icons";
import { Avatar } from "@/src/components/ui/primitives";
import {
  AVATAR_TYPES,
  removeOldAvatars,
  uploadAvatar,
} from "@/src/services/avatar.client";
import { useEffect, useRef, useState, useTransition } from "react";

type SaveResult = { ok: true } | { ok: false; error: string };

/** An avatar you can click to choose a new photo. The file goes straight
 * from the browser to the `avatars` bucket, then `save` (a server action)
 * points the profile at it. The chosen image shows immediately; it's
 * reverted if the upload or save fails. */
export function AvatarUpload({
  profileId,
  initials,
  imageUrl,
  size = 52,
  tone = "navy",
  save,
}: {
  profileId: string;
  initials: string;
  imageUrl: string | null;
  size?: number;
  tone?: "orange" | "blue" | "navy" | "slate";
  save: (avatarUrl: string) => Promise<SaveResult>;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // Release the local preview's object URL when it's replaced or unmounted.
  useEffect(() => {
    if (!preview) return;
    return () => URL.revokeObjectURL(preview);
  }, [preview]);

  function choose(file: File | undefined) {
    if (!file) return;
    setError(null);
    setPreview(URL.createObjectURL(file));
    startTransition(async () => {
      const uploaded = await uploadAvatar(profileId, file);
      if (!uploaded.ok) {
        setPreview(null);
        setError(uploaded.error);
        return;
      }
      const saved = await save(uploaded.data);
      if (!saved.ok) {
        setPreview(null);
        setError(saved.error);
        return;
      }
      // The server re-render now carries the new URL as `imageUrl`.
      setPreview(null);
      await removeOldAvatars(profileId, uploaded.data);
    });
  }

  return (
    <div className="flex flex-col items-start gap-1.5">
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={pending}
        aria-label={imageUrl ? "Change photo" : "Add photo"}
        title={imageUrl ? "Change photo" : "Add photo"}
        className="group relative shrink-0 rounded-full disabled:cursor-wait">
        <span className={pending ? "block opacity-60" : "block"}>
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
          choose(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {error && (
        <span role="alert" className="text-danger max-w-[220px] text-[12px]">
          {error}
        </span>
      )}
    </div>
  );
}
