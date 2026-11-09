import { Pressable, Text, View } from "react-native";

import { EnvBadge } from "../../../ui";
import { styles } from "../styles";

type InvoiceListHeaderProps = {
  /** Ör. "1–9 Kasım 2026 · 23 belge" */
  summary: string;
  onLogout: () => void;
  disabled?: boolean;
};

export function InvoiceListHeader({ summary, onLogout, disabled }: InvoiceListHeaderProps) {
  return (
    <View style={styles.header}>
      <View style={styles.headerText}>
        <Text style={styles.title}>Faturalar</Text>
        <Text style={styles.subtitle}>{summary}</Text>
        <EnvBadge />
      </View>

      <Pressable
        onPress={onLogout}
        disabled={disabled}
        hitSlop={12}
        accessibilityRole="button"
        style={disabled && styles.disabledButton}
      >
        <Text style={styles.logoutText}>Çıkış</Text>
      </Pressable>
    </View>
  );
}
