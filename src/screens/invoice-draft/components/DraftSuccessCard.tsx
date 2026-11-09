import React from "react";
import { Pressable, Text, View } from "react-native";

import { styles } from "../styles";

type Props = {
  message: string;
  isPdfBusy: boolean;
  /** Taslak eşleşti ve henüz onaylanmadıysa SMS onayı sunulur. */
  canApprove: boolean;
  isApproved: boolean;
  onApprove: () => void;
  onReset: () => void;
};

export function DraftSuccessCard({
  message,
  isPdfBusy,
  canApprove,
  isApproved,
  onApprove,
  onReset,
}: Props) {
  if (!message) {
    return null;
  }

  return (
    <View style={styles.successCard}>
      <View style={styles.successHeaderRow}>
        <View style={styles.successIcon}>
          <Text style={styles.successIconText}>✓</Text>
        </View>
        <View style={styles.successTextBlock}>
          <Text style={styles.successTitle}>
            {isApproved ? "Fatura onaylandı" : "Taslak oluşturuldu"}
          </Text>
          <Text style={styles.successText}>{message}</Text>
        </View>
      </View>

      {canApprove ? (
        <Pressable
          style={[styles.approveInlineButton, isPdfBusy && styles.disabledButton]}
          onPress={onApprove}
          disabled={isPdfBusy}
        >
          <Text style={styles.approveInlineButtonText}>SMS ile Onayla</Text>
        </Pressable>
      ) : null}

      <Pressable style={styles.newInvoiceInlineButton} onPress={onReset} disabled={isPdfBusy}>
        <Text style={styles.newInvoiceInlineButtonText}>Yeni fatura yaz</Text>
      </Pressable>
    </View>
  );
}
