import { View } from "react-native";

type ProgressTrackProps = {
  /** 0–100. */
  pct: number;
  fillColor: string;
  trackColor?: string;
};

/** Thin rounded progress bar used on the home-screen cards. */
export function ProgressTrack({
  pct,
  fillColor,
  trackColor = "rgba(255,255,255,0.12)",
}: ProgressTrackProps) {
  return (
    <View
      className="h-1.5 overflow-hidden rounded-full"
      style={{ backgroundColor: trackColor }}>
      <View
        className="h-full rounded-full"
        style={{
          width: `${Math.max(0, Math.min(100, pct))}%`,
          backgroundColor: fillColor,
        }}
      />
    </View>
  );
}
