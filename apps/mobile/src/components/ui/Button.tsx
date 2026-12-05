import { bodyFont, colors } from "@/src/constants/theme";
import { useState, type ReactNode } from "react";
import {
  Pressable,
  Text,
  View,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "navy"
  | "ghost"
  | "muted"
  | "icon";
export type ButtonSize = "sm" | "md" | "lg";

type ButtonProps = Omit<PressableProps, "children" | "style"> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  disabled?: boolean;
  className?: string;
  style?: StyleProp<ViewStyle>;
  /** Rendered before a string label, e.g. a play glyph. */
  icon?: ReactNode;
  children?: ReactNode;
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: "h-9 px-5",
  md: "h-12 px-7",
  lg: "h-14 px-7",
};

const sizeText: Record<ButtonSize, number> = {
  sm: 11,
  md: 13,
  lg: 15,
};

function variantClasses(variant: ButtonVariant, disabled: boolean) {
  if (disabled) return "bg-orange-tint-20";
  switch (variant) {
    case "primary":
      return "bg-brand-orange";
    case "secondary":
      return "bg-white";
    case "navy":
      return "bg-brand-navy";
    case "ghost":
      return "bg-orange-tint-10";
    // Grey, recessive — the unchosen side of a choice (e.g. a yes/no
    // question's other answer), so the selected one stands out.
    case "muted":
      return "bg-surface-3";
    case "icon":
      return "bg-surface-2 border border-border-subtle";
  }
}

function variantTextColor(variant: ButtonVariant, disabled: boolean): string {
  if (disabled) return colors.textDisabled;
  switch (variant) {
    case "primary":
    case "navy":
    case "icon":
      return colors.textPrimary;
    case "secondary":
      return colors.textInverse;
    case "ghost":
      return colors.brandOrange;
    case "muted":
      return colors.textSecondary;
  }
}

function ButtonLabel({
  label,
  icon,
  size,
  color,
}: {
  label: string;
  icon: ReactNode;
  size: ButtonSize;
  color: string;
}) {
  return (
    <>
      {icon ? <View className="mr-2">{icon}</View> : null}
      <Text
        style={{
          fontFamily: bodyFont("700"),
          fontSize: sizeText[size],
          letterSpacing: sizeText[size] * 0.08,
          textTransform: "uppercase",
          color,
        }}>
        {label}
      </Text>
    </>
  );
}

export function Button({
  variant = "primary",
  size = "md",
  disabled = false,
  className = "",
  style,
  icon,
  children,
  ...rest
}: ButtonProps) {
  const [pressed, setPressed] = useState(false);

  if (variant === "icon") {
    return (
      <Pressable
        accessibilityRole="button"
        disabled={disabled}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        className={`h-12 w-12 items-center justify-center rounded-2xl ${variantClasses(
          "icon",
          disabled,
        )} ${className}`}
        style={[
          {
            transform: [{ scale: pressed ? 0.97 : 1 }],
            opacity: pressed ? 0.85 : 1,
          },
          style,
        ]}
        {...rest}>
        {children}
      </Pressable>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      className={`flex-row items-center justify-center rounded-2xl ${sizeClasses[size]} ${variantClasses(
        variant,
        disabled,
      )} ${className}`}
      style={[
        {
          transform: [{ scale: pressed && !disabled ? 0.97 : 1 }],
          opacity: pressed && !disabled ? 0.85 : 1,
        },
        style,
        // A glow passed via `style` (e.g. shadows.orangeGlow) is suppressed
        // while pressed or disabled: an elevation shadow behind a scaled-down
        // or translucent (disabled bg) button bleeds through as a dark box,
        // heaviest along the bottom edge.
        (pressed || disabled) && { shadowOpacity: 0, elevation: 0 },
      ]}
      {...rest}>
      {typeof children === "string" ? (
        <ButtonLabel
          label={children}
          icon={icon}
          size={size}
          color={variantTextColor(variant, disabled)}
        />
      ) : (
        children
      )}
    </Pressable>
  );
}
