"use client";

import { updateChildAction } from "@/src/app/childActions";
import { ChildFields } from "@/src/components/children/ChildFields";
import { AvatarPicker, useAvatarDraft } from "@/src/components/ui/AvatarPicker";
import { Btn } from "@/src/components/ui/Btn";
import { Card, Label } from "@/src/components/ui/primitives";
import { initials } from "@/src/lib/format";
import {
  validateChild,
  type ChildFormFields,
  type FieldErrors,
} from "@/src/lib/validation";
import type { Child } from "@/src/services/children.service";
import { useState, useTransition, type FormEvent } from "react";

export function ChildProfileForm({ child }: { child: Child }) {
  const [values, setValues] = useState<ChildFormFields>({
    firstName: child.first_name ?? "",
    lastName: child.last_name ?? "",
    dateOfBirth: child.date_of_birth ?? "",
    username: child.username,
    password: "",
    confirmPassword: "",
  });
  const [errors, setErrors] = useState<FieldErrors<keyof ChildFormFields>>({});
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const [pending, startTransition] = useTransition();
  const draft = useAvatarDraft(child.profile_id, child.avatar_url);

  function submit(e: FormEvent) {
    e.preventDefault();
    setMessage(null);
    startTransition(async () => {
      const { password: _pw, confirmPassword: _cpw, ...fields } = values;
      // Upload a picked photo only once the fields will pass; the action
      // reports the field errors otherwise.
      const valid =
        Object.keys(validateChild(values, { requirePassword: false }))
          .length === 0;
      const upload = valid ? await draft.upload() : null;
      if (upload && !upload.ok) return;
      const res = await updateChildAction(
        child.profile_id,
        fields,
        upload?.data ?? undefined,
      );
      if (!res.ok) {
        setErrors(res.errors);
        if (res.formError) setMessage({ ok: false, text: res.formError });
        return;
      }
      draft.saved(upload?.data ?? null);
      setErrors({});
      setMessage({ ok: true, text: "Saved" });
    });
  }

  return (
    <Card>
      <Label className="mb-3.5">Profile</Label>
      <AvatarPicker
        className="mb-4"
        draft={draft}
        initials={initials(child.first_name, child.last_name)}
        imageUrl={child.avatar_url}
        tone="orange"
        disabled={pending}>
        <div className="text-bp-text2 text-[12.5px]">
          Their photo in the Hooper app. JPG, PNG or WebP, up to 5 MB.
        </div>
      </AvatarPicker>
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <ChildFields
          values={values}
          errors={errors}
          onChange={setValues}
          withPassword={false}
          disabled={pending}
        />
        <div className="flex items-center gap-3">
          <Btn type="submit" variant="primary" size="sm" loading={pending}>
            Save changes
          </Btn>
          <span
            role="status"
            className={`text-[12.5px] ${message?.ok ? "text-green" : "text-danger"}`}>
            {message?.text}
          </span>
        </div>
        <div className="text-bp-text3 text-xs">
          Changing their username changes how they sign in to the app.
        </div>
      </form>
    </Card>
  );
}
