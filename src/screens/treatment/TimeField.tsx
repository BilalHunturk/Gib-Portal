import DateTimePicker, { DateTimePickerEvent } from "@react-native-community/datetimepicker";
import React, { useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";

import { colors, radius, spacing, typography } from "../../ui";

type Props = {
  label: string;
  /** HH:mm ya da boş */
  value: string;
  onChange: (value: string) => void;
  error?: string;
};

const pad = (n: number) => String(n).padStart(2, "0");

function toDate(value: string): Date {
  const d = new Date();
  const m = /^(\d{1,2}):(\d{2})$/.exec(value);
  if (m) d.setHours(Number(m[1]), Number(m[2]), 0, 0);
  return d;
}

/** Alarm kurar gibi saat/dakika tekerleğiyle saat seçimi. */
export function TimeField({ label, value, onChange, error }: Props) {
  const [open, setOpen] = useState(false);

  function handle(event: DateTimePickerEvent, date?: Date) {
    if (Platform.OS === "android") setOpen(false);
    if (event.type === "set" && date) {
      onChange(`${pad(date.getHours())}:${pad(date.getMinutes())}`);
    }
  }

  return (
    <View style={{ flex: 1, gap: spacing.xs + 2 }}>
      <Text style={typography.label}>{label}</Text>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value || "seçilmedi"}`}
        style={{
          borderWidth: 1,
          borderColor: error ? colors.danger : colors.borderStrong,
          borderRadius: radius.md,
          paddingVertical: spacing.md,
          alignItems: "center",
          backgroundColor: colors.surface,
        }}
      >
        <Text style={{ fontSize: 26, fontWeight: "700", color: value ? colors.text : colors.textSubtle }}>
          {value || "--:--"}
        </Text>
      </Pressable>
      {error ? <Text style={typography.error}>{error}</Text> : null}
      {open ? (
        <DateTimePicker value={toDate(value)} mode="time" display="spinner" is24Hour onChange={handle} />
      ) : null}
    </View>
  );
}
