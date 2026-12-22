import { Pressable, Text, View } from "react-native";

import { EnvBadge } from "../../../ui";
import { styles } from "../styles";

type InvoiceListHeaderProps = {
  /** Ör. "1–9 Kasım 2026 · 23 belge" */
  summary: string;
  onOpenMenu: () => void;
};

export function InvoiceListHeader({ summary, onOpenMenu }: InvoiceListHeaderProps) {
  return (
    <View style={styles.header}>
      <Pressable
        onPress={onOpenMenu}
        accessibilityRole="button"
        accessibilityLabel="Menüyü aç"
        style={({ pressed }) => [styles.menuButton, pressed && styles.menuButtonPressed]}
      >
        <View style={styles.menuBar} />
        <View style={styles.menuBar} />
        <View style={styles.menuBar} />
      </Pressable>

      <View style={styles.headerText}>
        <View style={styles.titleRow}>
          <Text style={styles.title}>Faturalar</Text>
          <EnvBadge style={styles.envBadge} />
        </View>
        <Text style={styles.subtitle}>{summary}</Text>
      </View>
    </View>
  );
}
