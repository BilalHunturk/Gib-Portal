import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import type { Visit } from "../../modules/agenda/agenda.types";
import { longDayLabel } from "../../modules/agenda/calendar";
import { colors, radius, spacing, touchTarget } from "../../ui";
import { AgendaIcon } from "./AgendaIcon";

type Props = {
  visit: Visit;
  /** Önceki günlerden kalan kayıtta günü de yaz. */
  showDay?: boolean;
  onPress: (visit: Visit) => void;
  onLongPress: (visit: Visit, pageY: number) => void;
};

/** Ajandadaki bir satır: firma, saati ve notu. Yapılan üstü çizili, taslak soluktur. */
export function VisitCard({ visit, showDay, onPress, onLongPress }: Props) {
  const done = visit.durum === "yapildi";
  const info = [showDay ? longDayLabel(visit.tarih) : "", visit.taslak ? "Taslak" : "", visit.not].filter(Boolean).join(" · ");
  return (
    <Pressable
      style={({ pressed }) => [styles.card, visit.taslak && styles.draft, pressed && { backgroundColor: colors.surfaceMuted }]}
      onPress={() => onPress(visit)}
      onLongPress={(e) => onLongPress(visit, e.nativeEvent.pageY)}
      delayLongPress={350}
      accessibilityRole="button"
      accessibilityLabel={[visit.ad, visit.saat, done ? "yapıldı" : "", info].filter(Boolean).join(", ")}
      accessibilityHint="Seçenekler için basılı tutun"
    >
      {done ? <AgendaIcon name="done" color={colors.success} size={20} /> : null}
      <View style={{ flex: 1 }}>
        <Text style={[styles.name, done && styles.nameDone]} numberOfLines={2}>
          {visit.ad}
        </Text>
        {info ? (
          <Text style={styles.info} numberOfLines={2}>
            {info}
          </Text>
        ) : null}
      </View>
      {visit.saat ? <Text style={styles.time}>{visit.saat}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    minHeight: touchTarget + 4,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  draft: { borderStyle: "dashed", borderColor: colors.borderStrong, opacity: 0.65 },
  name: { fontSize: 16, fontWeight: "700", color: colors.text },
  nameDone: { textDecorationLine: "line-through", color: colors.textMuted, fontWeight: "600" },
  info: { fontSize: 13, color: colors.textMuted, marginTop: 1 },
  time: { fontSize: 15, fontWeight: "700", color: colors.primary },
});
