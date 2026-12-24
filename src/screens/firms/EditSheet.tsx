import React, { useState } from "react";
import { KeyboardTypeOptions, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button, Field, colors, radius, spacing, typography } from "../../ui";
import { useKeyboardInset } from "../../ui/useKeyboardInset";

export type SheetField = { key: string; label: string; value: string; keyboardType?: KeyboardTypeOptions; multiline?: boolean };

type Props = {
  title: string;
  fields: SheetField[];
  /** Bu alan boşsa kaydedilmez. */
  required: string;
  onSave: (values: Record<string, string>) => void;
  onClose: () => void;
};

/** Alttan açılan kısa düzenleme formu; yalnız açıkken çizilir. */
export function EditSheet({ title, fields, required, onSave, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardInset();
  const [values, setValues] = useState(() => Object.fromEntries(fields.map((f) => [f.key, f.value])));

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <Pressable style={[styles.backdrop, { minHeight: insets.top + spacing.sm }]} onPress={onClose} accessibilityLabel="Kapat" />
      <View style={[styles.sheet, { paddingBottom: spacing.lg + (keyboard || insets.bottom) }]}>
        <Text style={typography.title}>{title}</Text>
        <ScrollView style={styles.fields} contentContainerStyle={{ gap: spacing.md }} keyboardShouldPersistTaps="handled">
          {fields.map((f) => (
            <Field
              key={f.key}
              label={f.label}
              value={values[f.key]}
              onChangeText={(t) => setValues((v) => ({ ...v, [f.key]: t }))}
              keyboardType={f.keyboardType}
              autoCapitalize={f.keyboardType === "email-address" ? "none" : undefined}
              multiline={f.multiline}
            />
          ))}
        </ScrollView>
        <View style={{ flexDirection: "row", gap: spacing.sm }}>
          <Button title="Vazgeç" variant="ghost" onPress={onClose} />
          <Button
            title="Kaydet"
            flex
            disabled={!values[required].trim()}
            onPress={() => onSave(Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v.trim()])))}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.35)" },
  // Klavye açılınca pencere kısalır, kutular içinde kayar; düğmeler hep görünür.
  sheet: {
    flexShrink: 1,
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  fields: { flexGrow: 0, flexShrink: 1 },
});
