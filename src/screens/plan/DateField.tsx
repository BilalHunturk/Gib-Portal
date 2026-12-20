import DateTimePicker, { DateTimePickerEvent } from "@react-native-community/datetimepicker";
import React, { useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { fromIsoDate, toIsoDate } from "../../modules/plan/planDocument";
import { formatTrDate } from "../../modules/treatment/formHtml";
import { colors, radius, spacing, touchTarget, typography } from "../../ui";

type Props = {
  label: string;
  /** YYYY-MM-DD */
  value: string;
  onChange: (value: string) => void;
};

/** Takvimden tarih seçimi. */
export function DateField({ label, value, onChange }: Props) {
  const [open, setOpen] = useState(false);

  function handle(event: DateTimePickerEvent, date?: Date) {
    if (Platform.OS === "android") setOpen(false);
    if (event.type === "set" && date) onChange(toIsoDate(date));
  }

  return (
    <View style={{ gap: spacing.xs + 2 }}>
      <Text style={typography.label}>{label}</Text>
      <Pressable
        style={styles.box}
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${formatTrDate(value)}`}
      >
        <Text style={styles.text}>{formatTrDate(value)}</Text>
      </Pressable>
      {open ? <DateTimePicker value={fromIsoDate(value)} mode="date" onChange={handle} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    minHeight: touchTarget,
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.surface,
  },
  text: { fontSize: 16, fontWeight: "600", color: colors.text },
});
