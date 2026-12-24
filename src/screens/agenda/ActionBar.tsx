import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { colors, spacing } from "../../ui";
import { AgendaIcon } from "./AgendaIcon";
import { BAR_HEIGHT, BAR_MARGIN } from "./dragGeometry";

export type Action = "done" | "tomorrow" | "waiting" | "pickDay" | "delete";

const LABELS: Record<Action, string> = {
  done: "Yapıldı",
  tomorrow: "Yarına",
  waiting: "Bekleyene",
  pickDay: "Gün seç",
  delete: "Sil",
};
const tint = (action: Action) => (action === "delete" ? colors.danger : action === "done" ? colors.success : colors.primary);

/** Listede olmayan firma bekletilemez. */
export const actionsFor = (hasFirm: boolean): Action[] =>
  hasFirm ? ["done", "tomorrow", "waiting", "pickDay", "delete"] : ["done", "tomorrow", "pickDay", "delete"];

type Props = {
  actions: Action[];
  top: number;
  /** Yapılmış kayıtta "Yapıldı" işaretli görünür; seçilince geri döner. */
  done: boolean;
  /** Parmağın üstünde durduğu seçenek. */
  hovered: number | null;
  onPick: (action: Action) => void;
  onClose: () => void;
};

/** Karta basılı tutunca açılan çubuk; parmağı kaydırıp bırakarak ya da dokunarak seçilir. */
export function ActionBar({ actions, top, done, hovered, onPick, onClose }: Props) {
  return (
    <View style={StyleSheet.absoluteFill}>
      <Pressable style={[StyleSheet.absoluteFill, styles.backdrop]} onPress={onClose} accessibilityLabel="Kapat" />
      <View style={[styles.bar, { top }]}>
        {actions.map((action, i) => {
          const active = hovered === i;
          const checked = action === "done" && done;
          return (
            <Pressable
              key={action}
              style={styles.item}
              onPress={() => onPick(action)}
              accessibilityRole="button"
              accessibilityLabel={checked ? "Yapılmadı" : LABELS[action]}
              accessibilityState={{ selected: active, checked }}
            >
              <View
                key={`${active}-${checked}`}
                style={[styles.bubble, active && styles.bubbleActive, checked && { backgroundColor: colors.success }]}
              >
                <AgendaIcon name={action} color={checked ? colors.surface : tint(action)} size={active ? 28 : 23} />
              </View>
              <Text style={[styles.label, active && { color: tint(action), fontWeight: "800" }]} numberOfLines={1}>
                {LABELS[action]}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { backgroundColor: "rgba(20, 26, 33, 0.25)" },
  bar: {
    position: "absolute",
    left: BAR_MARGIN,
    right: BAR_MARGIN,
    height: BAR_HEIGHT,
    flexDirection: "row",
    borderRadius: BAR_HEIGHT / 2,
    paddingHorizontal: spacing.sm,
    backgroundColor: colors.surface,
    elevation: 8,
  },
  item: { flex: 1, alignItems: "center", justifyContent: "center" },
  bubble: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" },
  bubbleActive: { width: 56, height: 56, borderRadius: 28, marginTop: -14, backgroundColor: colors.primarySoft },
  label: { fontSize: 12, color: colors.textMuted, fontWeight: "600" },
});
