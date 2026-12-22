import React from "react";
import { Pressable, Text, View } from "react-native";

import { styles } from "../styles";

type Props = {
  message: string;
  isPdfBusy: boolean;
  /** Taslak eşleşti ve henüz onaylanmadıysa SMS onayı sunulur. */
  canApprove: boolean;
  isApproved: boolean;
  /** Eşleşen belge henüz silinmedi/iptal edilmediyse iptal/silme sunulur. */
  canCancel?: boolean;
  isCancelled?: boolean;
  /** İptal onaylı faturaya talep olarak mı gitti (silinen taslaktan ayırmak için)? */
  cancelRequested?: boolean;
  /** Taslak GİB'de güncellendi (yeni oluşturulmadı). */
  isUpdated?: boolean;
  onApprove: () => void;
  /** Onaylanmamış taslağı yeniden düzenlemeye açar. */
  onEdit?: () => void;
  isEditOpening?: boolean;
  onCancel?: () => void;
  /** Yeni faturaya geçiş; düzenlemede sunulmaz. */
  onReset?: () => void;
};

export function DraftSuccessCard({
  message,
  isPdfBusy,
  canApprove,
  isApproved,
  canCancel = false,
  isCancelled = false,
  cancelRequested = false,
  isUpdated = false,
  onApprove,
  onEdit,
  isEditOpening = false,
  onCancel,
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
            {isCancelled
              ? cancelRequested
                ? "İptal talebi iletildi"
                : "Taslak silindi"
              : isApproved
                ? "Fatura onaylandı"
                : isUpdated
                  ? "Taslak güncellendi"
                  : "Taslak oluşturuldu"}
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

      {canApprove && onEdit ? (
        <Pressable
          style={[styles.newInvoiceInlineButton, (isPdfBusy || isEditOpening) && styles.disabledButton]}
          onPress={onEdit}
          disabled={isPdfBusy || isEditOpening}
        >
          <Text style={styles.newInvoiceInlineButtonText}>{isEditOpening ? "Açılıyor..." : "Taslağı Düzenle"}</Text>
        </Pressable>
      ) : null}

      {canCancel && onCancel ? (
        <Pressable
          style={[styles.newInvoiceInlineButton, { borderColor: "#f5b5ae" }, isPdfBusy && styles.disabledButton]}
          onPress={onCancel}
          disabled={isPdfBusy}
        >
          <Text style={[styles.newInvoiceInlineButtonText, { color: "#b00020" }]}>
            {isApproved ? "İptal Talebi Oluştur" : "Taslağı Sil / İptal Et"}
          </Text>
        </Pressable>
      ) : null}

      {onReset ? (
        <Pressable style={styles.newInvoiceInlineButton} onPress={onReset} disabled={isPdfBusy}>
          <Text style={styles.newInvoiceInlineButtonText}>Yeni fatura yaz</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
