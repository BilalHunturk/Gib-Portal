import React from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  ViewStyle,
} from "react-native";

import { colors, fieldTarget, radius, spacing, touchTarget } from "./theme";

type Variant = "primary" | "secondary" | "ghost" | "success" | "successOutline" | "danger";

type Props = {
  title: string;
  onPress: () => void;
  variant?: Variant;
  /** lg: sahada en çok basılan ana düğme. */
  size?: "lg" | "md" | "sm";
  loading?: boolean;
  disabled?: boolean;
  /** Yatayda kalan alanı doldur. */
  flex?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
};

const palette: Record<Variant, { bg: string; fg: string; border: string }> = {
  primary: { bg: colors.primary, fg: colors.onPrimary, border: colors.primary },
  secondary: { bg: colors.primarySoft, fg: colors.primary, border: colors.primarySoft },
  ghost: { bg: colors.surface, fg: colors.text, border: colors.border },
  success: { bg: colors.success, fg: colors.onPrimary, border: colors.success },
  successOutline: { bg: colors.surface, fg: colors.success, border: colors.success },
  danger: { bg: colors.surface, fg: colors.danger, border: colors.border },
};

export function Button({
  title,
  onPress,
  variant = "primary",
  size = "md",
  loading,
  disabled,
  flex,
  style,
  accessibilityLabel,
}: Props) {
  const tone = palette[variant];
  const inactive = disabled || loading;

  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      hitSlop={size === "sm" ? 2 : undefined}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: Boolean(inactive), busy: Boolean(loading) }}
      style={({ pressed }) => [
        styles.base,
        size === "sm" && styles.small,
        size === "lg" && styles.large,
        { backgroundColor: tone.bg, borderColor: tone.border },
        flex && styles.flex,
        pressed && !inactive && styles.pressed,
        inactive && styles.inactive,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={tone.fg} size="small" />
      ) : (
        <Text style={[styles.text, size === "sm" && styles.smallText, { color: tone.fg }]}>
          {title}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: touchTarget,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
  },
  large: {
    minHeight: fieldTarget,
  },
  small: {
    minHeight: 44,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm + 2,
  },
  flex: {
    flex: 1,
  },
  pressed: {
    opacity: 0.85,
  },
  inactive: {
    opacity: 0.5,
  },
  text: {
    fontSize: 16,
    fontWeight: "800",
    textAlign: "center",
  },
  smallText: {
    fontSize: 14,
    fontWeight: "700",
  },
});
