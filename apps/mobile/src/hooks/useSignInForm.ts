import { useRouter } from "expo-router";
import { useState } from "react";
import { KeyboardController } from "react-native-keyboard-controller";

import { signInWithUsername } from "@/src/services/auth.service";
import { useAuthStore } from "@/src/stores/auth.store";

/** The form's state and submit: validation, sign-in, and the hand-off to
 * verify-email for an unverified account. */
export function useSignInForm() {
  const router = useRouter();
  const { signInComplete, setVerificationPending } = useAuthStore();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [usernameError, setUsernameError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  function validate(): boolean {
    setUsernameError(username.trim() ? "" : "Required");
    setPasswordError(password ? "" : "Required");
    return !!username.trim() && !!password;
  }

  async function submit() {
    setSubmitError("");
    if (!validate()) return;
    // Out of the way while signing in; left up on a validation error so the
    // field can be fixed straight away.
    void KeyboardController.dismiss();
    setIsSubmitting(true);

    const result = await signInWithUsername(username.trim(), password);
    if (!result.ok) {
      setIsSubmitting(false);
      setSubmitError(result.error);
      return;
    }

    // Unverified account: route to verify-email; OTP completes the sign-in.
    // push (not replace) keeps this screen on the stack so verify-email's back
    // works. The screen stays mounted, so reset isSubmitting so the button
    // isn't stuck loading when the user navigates back.
    if (result.requiresVerification) {
      setIsSubmitting(false);
      setVerificationPending(result.email);
      router.push("/(auth)/verify-email");
      return;
    }

    try {
      await signInComplete(result.session, {
        profile: result.profile,
        primaryRole: result.primaryRole,
      });
      // isSubmitting intentionally not reset — guard navigates away and screen unmounts.
    } catch {
      setIsSubmitting(false);
      setSubmitError("Unable to sign in. Please try again.");
    }
  }

  return {
    username,
    password,
    usernameError,
    passwordError,
    submitError,
    isSubmitting,
    setUsername: (v: string) => {
      setUsername(v);
      setUsernameError("");
    },
    setPassword: (v: string) => {
      setPassword(v);
      setPasswordError("");
    },
    submit,
  };
}

export type SignInForm = ReturnType<typeof useSignInForm>;
