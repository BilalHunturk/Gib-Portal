import React, { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { colors, radius, spacing, typography } from "./theme";

type Props = {
  title: string;
  /** Kapalıyken başlığın altında görünen özet, ör. "%10 iskonto". */
  summary?: string;
  open: boolean;
  onToggle: () => void;
  /** Kapalı bölümde hata varsa kullanıcı fark etsin. */
  hasError?: boolean;
  children: ReactNode;
};

/** Ayrıntıları gizleyen açılır bölüm (progressive disclosure). */
export function Disclosure({ title, summary, open, onToggle, hasError, children }: Props) {
  return (
    <View style={[styles.container, hasError && !open && styles.errorBorder]}>
      <Pressable
        style={styles.header}
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
      >
        <View style={styles.titleBlock}>
          <Text style={styles.title}>{title}</Text>
          {!open && summary ? <Text style={styles.summary}>{summary}</Text> : null}
        </View>
        <Text style={styles.action}>{open ? "Gizle" : "Ekle / Düzenle"}</Text>
      </Pressable>

      {open ? <View style={styles.body}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  errorBorder: {
    borderColor: colors.danger,
  },
  header: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  titleBlock: {
    flex: 1,
    gap: 2,
  },
  title: {
    ...typography.label,
    color: colors.text,
  },
  summary: typography.hint,
  action: {
    color: colors.primary,
    fontWeight: "700",
    fontSize: 13,
  },
  body: {
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
  },
});
