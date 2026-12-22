import React, { useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button, colors, radius, spacing, typography } from "../../ui";
import { useKeyboardInset } from "../../ui/useKeyboardInset";
import { Chip, styles as common } from "../treatment/common";
import { trLower } from "../../utils/trText";

type Props = {
  visible: boolean;
  title: string;
  placeholder: string;
  confirmTitle: string;
  initialValue?: string;
  suggestions: string[];
  /** Yazdıkça önerileri daralt (uzun müşteri listesi). */
  filterSuggestions?: boolean;
  onSubmit: (value: string) => void;
  onClose: () => void;
};

/** Alttan açılan, hazır seçenekli kısa metin girişi. Seçeneğe dokunmak onaylar. */
export function TextPromptModal({
  visible,
  title,
  placeholder,
  confirmTitle,
  initialValue = "",
  suggestions,
  filterSuggestions,
  onSubmit,
  onClose,
}: Props) {
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardInset();
  const [value, setValue] = useState(initialValue);

  useEffect(() => {
    if (visible) setValue(initialValue);
  }, [visible, initialValue]);

  const query = trLower(value.trim());
  const shown = filterSuggestions
    ? suggestions.filter((s) => trLower(s).includes(query)).slice(0, 6)
    : suggestions;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Kapat" />
      <View style={[styles.sheet, { paddingBottom: spacing.lg + (keyboard || insets.bottom) }]}>
        <Text style={typography.title}>{title}</Text>
        {shown.length ? (
          <View style={common.chipWrap}>
            {shown.map((s) => (
              <Chip key={s} label={s} onPress={() => onSubmit(s)} />
            ))}
          </View>
        ) : null}
        <TextInput
          style={common.input}
          value={value}
          onChangeText={setValue}
          placeholder={placeholder}
          placeholderTextColor={colors.textSubtle}
          onSubmitEditing={() => {
            if (value.trim()) onSubmit(value.trim());
          }}
        />
        <View style={common.row}>
          <Button title="Vazgeç" variant="ghost" onPress={onClose} />
          <Button title={confirmTitle} onPress={() => onSubmit(value.trim())} disabled={!value.trim()} flex />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.35)" },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
});
