import { Pressable, Text, View } from "react-native";

import { EnvBadge, spacing } from "../../../ui";
import { styles } from "../styles";

type InvoiceListHeaderProps = {
  /** Ör. "1–9 Kasım 2026 · 23 belge" */
  summary: string;
  onLogout: () => void;
  /** Müşteri firmaları açar. */
  onOpenFirms?: () => void;
  /** İlaçlama formları arşivini açar. */
  onOpenTreatments?: () => void;
  /** Ekipman yerleşim planlarını açar. */
  onOpenPlans?: () => void;
  /** Fiyat tekliflerini açar. */
  onOpenOffers?: () => void;
  disabled?: boolean;
};

export function InvoiceListHeader({
  summary,
  onLogout,
  onOpenFirms,
  onOpenTreatments,
  onOpenPlans,
  onOpenOffers,
  disabled,
}: InvoiceListHeaderProps) {
  return (
    <View style={styles.header}>
      <View style={styles.headerText}>
        <Text style={styles.title}>Faturalar</Text>
        <Text style={styles.subtitle}>{summary}</Text>
        <EnvBadge />
      </View>

      <View style={{ alignItems: "flex-end", gap: spacing.md }}>
        <Pressable
          onPress={onLogout}
          disabled={disabled}
          hitSlop={12}
          accessibilityRole="button"
          style={disabled && styles.disabledButton}
        >
          <Text style={styles.logoutText}>Çıkış</Text>
        </Pressable>
        {onOpenFirms ? (
          <Pressable onPress={onOpenFirms} hitSlop={12} accessibilityRole="button">
            <Text style={styles.logoutText}>Firmalar</Text>
          </Pressable>
        ) : null}
        {onOpenTreatments ? (
          <Pressable onPress={onOpenTreatments} hitSlop={12} accessibilityRole="button">
            <Text style={styles.logoutText}>İlaçlama formları</Text>
          </Pressable>
        ) : null}
        {onOpenPlans ? (
          <Pressable onPress={onOpenPlans} hitSlop={12} accessibilityRole="button">
            <Text style={styles.logoutText}>Risk analizi ve kroki</Text>
          </Pressable>
        ) : null}
        {onOpenOffers ? (
          <Pressable onPress={onOpenOffers} hitSlop={12} accessibilityRole="button">
            <Text style={styles.logoutText}>Teklifler</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
