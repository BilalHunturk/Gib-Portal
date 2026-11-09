import React from "react";
import { StyleProp, StyleSheet, Text, View, ViewStyle } from "react-native";

import { USE_TEST_ENV } from "../config/env";
import { colors, radius, spacing } from "./theme";

type Tone = "neutral" | "success" | "warning" | "danger" | "info";

const tones: Record<Tone, { bg: string; fg: string }> = {
  neutral: { bg: "#eef0f3", fg: colors.textMuted },
  success: { bg: colors.successSoft, fg: colors.success },
  warning: { bg: colors.warningSoft, fg: colors.warning },
  danger: { bg: colors.dangerSoft, fg: colors.danger },
  info: { bg: colors.primarySoft, fg: colors.primary },
};

type BadgeProps = { label: string; tone?: Tone; style?: StyleProp<ViewStyle> };

export function Badge({ label, tone = "neutral", style }: BadgeProps) {
  const color = tones[tone];

  return (
    <View style={[styles.badge, { backgroundColor: color.bg }, style]}>
      <Text style={[styles.text, { color: color.fg }]}>{label}</Text>
    </View>
  );
}

/** Sadece test ortamında görünen küçük ortam etiketi. */
export function EnvBadge({ style }: { style?: StyleProp<ViewStyle> }) {
  return USE_TEST_ENV ? <Badge label="TEST ORTAMI" tone="warning" style={style} /> : null;
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: "flex-start",
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 3,
  },
  text: {
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.2,
  },
});
