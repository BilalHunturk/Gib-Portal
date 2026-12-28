import React, { ReactNode, useState } from "react";
import { LayoutChangeEvent, Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { MenuButton } from "../../navigation/MenuButton";
import { colors, radius, spacing, touchTarget, typography } from "../../ui";

export function ScreenHeader({
  title,
  subtitle,
  onBack,
  right,
  menu = true,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  right?: ReactNode;
  /** Pencere içinde açılan başlıkta ☰ olmaz; menü arkadaki sayfayı değiştirirdi. */
  menu?: boolean;
}) {
  return (
    <View style={styles.header}>
      {onBack ? (
        <Pressable style={styles.back} onPress={onBack} hitSlop={8} accessibilityLabel="Geri">
          <Text style={styles.backText}>‹</Text>
        </Pressable>
      ) : null}
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {right}
      {menu ? <MenuButton /> : null}
    </View>
  );
}

export function Section({
  title,
  children,
  error,
  onLayout,
}: {
  title: string;
  children: ReactNode;
  error?: string;
  onLayout?: (event: LayoutChangeEvent) => void;
}) {
  return (
    <View style={styles.card} onLayout={onLayout}>
      <Text style={styles.cardTitle}>{title}</Text>
      {children}
      {error ? <Text style={typography.error}>{error}</Text> : null}
    </View>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  onLongPress,
}: {
  label: string;
  selected?: boolean;
  onPress: () => void;
  onLongPress?: () => void;
}) {
  return (
    <Pressable
      style={[styles.chip, selected && styles.chipSelected]}
      onPress={onPress}
      onLongPress={onLongPress}
      hitSlop={2}
      accessibilityRole="button"
      accessibilityState={{ selected: Boolean(selected) }}
    >
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </Pressable>
  );
}

/** Düzenlenebilir kısa metin listesi (zararlılar, öneri metinleri). Uzun basınca siler. */
export function EditableChipList({
  items,
  onChange,
  placeholder,
}: {
  items: string[];
  onChange: (items: string[]) => void;
  placeholder: string;
}) {
  const [draft, setDraft] = useState("");

  function add() {
    const value = draft.trim();
    if (value && !items.includes(value)) {
      onChange([...items, value]);
    }
    setDraft("");
  }

  return (
    <View style={{ gap: spacing.sm }}>
      <View style={styles.chipWrap}>
        {items.map((item) => (
          <Chip key={item} label={`${item}  ✕`} onPress={() => onChange(items.filter((i) => i !== item))} />
        ))}
      </View>
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        <TextInput
          style={[styles.input, { flex: 1 }]}
          value={draft}
          onChangeText={setDraft}
          placeholder={placeholder}
          placeholderTextColor={colors.textSubtle}
          onSubmitEditing={add}
        />
        <Pressable style={styles.addButton} onPress={add}>
          <Text style={styles.addButtonText}>Ekle</Text>
        </Pressable>
      </View>
    </View>
  );
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: 120 },
  header: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  back: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface },
  backText: { fontSize: 28, lineHeight: 30, color: colors.text },
  title: { fontSize: 22, fontWeight: "800", color: colors.text },
  subtitle: typography.hint,
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: "#e9ecf0",
    padding: spacing.lg,
    gap: spacing.md,
  },
  cardTitle: typography.title,
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    minHeight: 44,
    justifyContent: "center",
    backgroundColor: colors.surface,
  },
  chipSelected: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  chipText: { color: colors.text, fontWeight: "600" },
  chipTextSelected: { color: colors.primary },
  input: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    minHeight: touchTarget,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  addButton: {
    minHeight: touchTarget,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
    justifyContent: "center",
  },
  addButtonText: { color: colors.primary, fontWeight: "700" },
  imagePreview: { width: 140, height: 90, resizeMode: "contain", backgroundColor: "#fff", borderRadius: radius.sm },
  row: { flexDirection: "row", gap: spacing.sm, alignItems: "center" },
  bottomBar: {
    position: "absolute",
    left: spacing.lg,
    right: spacing.lg,
    flexDirection: "row",
    gap: spacing.sm,
  },
  muted: { color: colors.textMuted },
});
