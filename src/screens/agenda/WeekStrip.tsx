import React, { Ref, useImperativeHandle, useRef } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { WEEKDAYS, WEEKDAYS_SHORT, dayLabel, monthName, monthOf, weekOf } from "../../modules/agenda/calendar";
import { MenuButton } from "../../navigation/MenuButton";
import { colors, spacing, touchTarget } from "../../ui";
import { AgendaIcon } from "./AgendaIcon";
import type { DayRect } from "./dragGeometry";

export type WeekStripHandle = { measureDays: () => Promise<DayRect[]> };

type Props = {
  selected: string;
  today: string;
  /** Günün kayıt ve taslak sayısı. */
  counts: ReadonlyMap<string, { fixed: number; draft: number }>;
  /** Sürüklenen kartın üstünde durduğu gün. */
  target: string | null;
  onSelect: (day: string) => void;
  onShiftWeek: (delta: -1 | 1) => void;
  onPickDate: () => void;
  handle: Ref<WeekStripHandle>;
};

const MAX_DOTS = 3;

/** Sayfanın başlığı (ay) ve seçili günün haftası; günün altındaki noktalar kayıt sayısıdır (içi boş olan taslak). */
export function WeekStrip({ selected, today, counts, target, onSelect, onShiftWeek, onPickDate, handle }: Props) {
  const refs = useRef(new Map<string, View>());
  const week = weekOf(selected);

  useImperativeHandle(handle, () => ({
    measureDays: async () => {
      const list = week.map(
        (date) =>
          new Promise<DayRect | null>((resolve) => {
            const view = refs.current.get(date);
            if (!view) return resolve(null);
            view.measure((_x, _y, width, height, x, y) => resolve({ date, rect: { x, y, width, height } }));
          })
      );
      return (await Promise.all(list)).filter((d): d is DayRect => d !== null);
    },
  }));

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <Pressable style={styles.month} onPress={onPickDate} accessibilityRole="button" accessibilityLabel="Takvimden gün seç">
          <Text style={styles.monthText} numberOfLines={1}>{`${monthName(monthOf(selected))} ${selected.slice(0, 4)}`}</Text>
          <AgendaIcon name="down" color={colors.textMuted} size={16} />
        </Pressable>
        {selected === today ? null : (
          <Pressable style={styles.today} onPress={() => onSelect(today)} accessibilityRole="button">
            <Text style={styles.todayText}>Bugün</Text>
          </Pressable>
        )}
        <Pressable style={styles.arrow} onPress={() => onShiftWeek(-1)} accessibilityRole="button" accessibilityLabel="Önceki hafta">
          <AgendaIcon name="left" color={colors.primary} />
        </Pressable>
        <Pressable style={styles.arrow} onPress={() => onShiftWeek(1)} accessibilityRole="button" accessibilityLabel="Sonraki hafta">
          <AgendaIcon name="right" color={colors.primary} />
        </Pressable>
        <MenuButton />
      </View>
      <View style={styles.days}>
        {week.map((day, i) => {
          const isSelected = day === selected;
          const isToday = day === today;
          const { fixed = 0, draft = 0 } = counts.get(day) ?? {};
          const solid = Math.min(fixed, MAX_DOTS);
          const faint = Math.min(draft, MAX_DOTS - solid);
          return (
            <Pressable
              key={day}
              ref={(view) => {
                if (view) refs.current.set(day, view);
                else refs.current.delete(day);
              }}
              style={[styles.day, target === day && styles.dayTarget]}
              onPress={() => onSelect(day)}
              accessibilityRole="button"
              accessibilityLabel={`${dayLabel(day)} ${WEEKDAYS[i]}${fixed + draft ? `, ${fixed + draft} kayıt` : ""}`}
              accessibilityState={{ selected: isSelected }}
            >
              <Text style={[styles.dayName, isToday && { color: colors.primary }]}>{WEEKDAYS_SHORT[i]}</Text>
              {/* Android sonradan gelen arka planda yuvarlak köşeyi uygulamıyor; durum değişince yeniden oluşur. */}
              <View
                key={`${isSelected}-${isToday}`}
                style={[
                  styles.circle,
                  isToday && { backgroundColor: colors.primarySoft },
                  isSelected && { backgroundColor: isToday ? colors.primary : colors.text },
                ]}
              >
                <Text style={[styles.number, isToday && { color: colors.primary }, isSelected && { color: colors.surface }]}>
                  {Number(day.slice(8, 10))}
                </Text>
              </View>
              <View style={styles.dots}>
                {Array.from({ length: solid + faint }, (_, d) => (
                  <View key={d} style={[styles.dot, d < solid ? { backgroundColor: colors.primary } : styles.draftDot]} />
                ))}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: spacing.sm, paddingBottom: spacing.xs, borderBottomWidth: 1, borderBottomColor: colors.border },
  head: { flexDirection: "row", alignItems: "center", paddingLeft: spacing.sm },
  month: { flex: 1, flexDirection: "row", alignItems: "center", gap: spacing.xs, minHeight: touchTarget },
  monthText: { flexShrink: 1, fontSize: 19, fontWeight: "800", color: colors.text },
  today: { minHeight: 44, justifyContent: "center", paddingHorizontal: spacing.md, borderRadius: 22, backgroundColor: colors.primarySoft },
  todayText: { color: colors.primary, fontWeight: "700" },
  arrow: { width: 44, height: touchTarget, alignItems: "center", justifyContent: "center" },
  days: { flexDirection: "row" },
  day: { flex: 1, alignItems: "center", paddingVertical: spacing.xs, gap: 2, borderRadius: 14 },
  dayTarget: { backgroundColor: "#cfe0fb" },
  dayName: { fontSize: 12, fontWeight: "600", color: colors.textMuted },
  circle: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  number: { fontSize: 17, fontWeight: "700", color: colors.text },
  dots: { flexDirection: "row", gap: 3, height: 6 },
  dot: { width: 5, height: 5, borderRadius: 3 },
  draftDot: { borderWidth: 1, borderColor: colors.primary, opacity: 0.7 },
});
