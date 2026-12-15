import { View } from "react-native";

import { BackButton } from "./BackButton";
import { ScreenTitle } from "./Typography";

type ScreenHeaderProps = {
  /** Omit for a back-link-only header (the screen's own content supplies
   * the heading) — keeps the same gap below the link on every such screen
   * instead of leaving an empty title line. */
  title?: string;
  /** Label for the back link (e.g. the screen you came from). */
  backLabel: string;
  onBack: () => void;
};

/**
 * The standard header for pushed (non-tab) screens: a back link above a large
 * screen title, with the safe-area top padding baked in.
 */
export function ScreenHeader({ title, backLabel, onBack }: ScreenHeaderProps) {
  if (!title)
    return (
      <View className="px-5 pt-[58px] pb-4">
        <BackButton label={backLabel} onPress={onBack} className="mb-0" />
      </View>
    );
  return (
    <View className="px-5 pt-[58px] pb-1">
      <BackButton label={backLabel} onPress={onBack} className="mb-5" />
      <ScreenTitle>{title}</ScreenTitle>
    </View>
  );
}
