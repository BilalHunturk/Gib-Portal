import React from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";

import type { AgendaFirm, WaitingItem } from "../../modules/agenda/agenda.types";
import { siklikInfo } from "../../modules/plan/planRisk";
import { formatTrDate } from "../../modules/treatment/formHtml";
import { colors, spacing } from "../../ui";
import { trLower } from "../../utils/trText";

type Props = {
  items: WaitingItem[];
  open: boolean;
  onToggle: () => void;
  onOpenFirm: (firmId: string) => void;
  onStartDrag: (firm: AgendaFirm, x: number, y: number) => void;
  /** Sürüklerken görünmez olur ama yerinde kalır; kalkarsa parmağın hareketi kesilir. */
  hidden: boolean;
};

const WIDTH = 230;

/** Sağ kenardaki bekleyenler; firma basılı tutulup bir güne sürüklenir. */
export function WaitingPanel({ items, open, onToggle, onOpenFirm, onStartDrag, hidden }: Props) {
  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, hidden && { opacity: 0 }]}>
      <Pressable
        style={[styles.tab, { right: open ? WIDTH : 0 }]}
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityLabel={`Bekleyenler: ${items.length}`}
        accessibilityState={{ expanded: open }}
      >
        <Text style={styles.tabCount}>{items.length}</Text>
        <Text style={styles.tabText}>Bekleyen</Text>
      </Pressable>
      {open ? (
        <View style={styles.panel}>
          <Text style={styles.title}>Bekleyenler</Text>
          {items.length ? <Text style={styles.hint}>Basılı tutup bir güne sürükleyin.</Text> : null}
          <FlatList
            data={items}
            keyExtractor={(i) => i.firm.id}
            scrollEnabled={!hidden}
            ListEmptyComponent={<Text style={styles.hint}>Bekleyen firma yok.</Text>}
            renderItem={({ item: { firm, reason } }) => (
              <Pressable
                style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.primarySoft }]}
                onPress={() => onOpenFirm(firm.id)}
                onLongPress={(e) => onStartDrag(firm, e.nativeEvent.pageX, e.nativeEvent.pageY)}
                delayLongPress={350}
                accessibilityRole="button"
                accessibilityHint="Bir güne yazmak için basılı tutup sürükleyin"
              >
                <Text style={styles.name} numberOfLines={2}>
                  {firm.ad}
                </Text>
                <Text style={styles.meta}>
                  {[firm.sonGidis ? `son gidiş ${formatTrDate(firm.sonGidis)}` : "hiç gidilmedi", reason === "siklik" && firm.siklik ? trLower(siklikInfo(firm.siklik).ad) : ""]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
              </Pressable>
            )}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tab: {
    position: "absolute",
    top: "38%",
    width: 40,
    height: 116,
    alignItems: "center",
    justifyContent: "flex-start",
    paddingTop: spacing.sm,
    borderTopLeftRadius: 14,
    borderBottomLeftRadius: 14,
    backgroundColor: colors.primary,
    elevation: 6,
  },
  tabCount: { color: colors.onPrimary, fontSize: 16, fontWeight: "800" },
  tabText: { position: "absolute", bottom: 32, width: 80, textAlign: "center", color: colors.onPrimary, fontSize: 13, fontWeight: "700", transform: [{ rotate: "-90deg" }] },
  panel: {
    position: "absolute",
    top: 0,
    bottom: 0,
    right: 0,
    width: WIDTH,
    paddingTop: spacing.md,
    backgroundColor: colors.surface,
    borderLeftWidth: 1,
    borderLeftColor: colors.border,
    elevation: 10,
  },
  title: { fontSize: 16, fontWeight: "800", color: colors.text, paddingHorizontal: spacing.md },
  hint: { fontSize: 13, color: colors.textMuted, paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
  row: { minHeight: 56, justifyContent: "center", paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  name: { fontSize: 15, fontWeight: "700", color: colors.text },
  meta: { fontSize: 12, color: colors.textMuted, marginTop: 1 },
});
