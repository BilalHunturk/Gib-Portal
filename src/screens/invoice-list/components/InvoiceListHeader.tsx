import { Text, View } from "react-native";

import { MenuButton } from "../../../navigation/MenuButton";
import { EnvBadge } from "../../../ui";
import { styles } from "../styles";

type InvoiceListHeaderProps = {
  /** Ör. "1–9 Kasım 2026 · 23 belge" */
  summary: string;
};

export function InvoiceListHeader({ summary }: InvoiceListHeaderProps) {
  return (
    <View style={styles.header}>
      <View style={styles.headerText}>
        <View style={styles.titleRow}>
          <Text style={styles.title}>Faturalar</Text>
          <EnvBadge style={styles.envBadge} />
        </View>
        <Text style={styles.subtitle}>{summary}</Text>
      </View>
      <MenuButton />
    </View>
  );
}
