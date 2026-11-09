import { Pressable, Text, View } from "react-native";

import { GibDocument, isApprovedStatus } from "../../../models/gibDocument";
import { styles } from "../styles";

type InvoiceCardProps = {
  document: GibDocument;
  loading: boolean;
  actionState: {
    isOpening: boolean;
    isSharing: boolean;
    isBusy: boolean;
  };
  onOpenPdf: () => void;
  onSharePdf: () => void;
  onApprove: () => void;
};

export function InvoiceCard({
  document,
  loading,
  actionState,
  onOpenPdf,
  onSharePdf,
  onApprove,
}: InvoiceCardProps) {
  const actionsDisabled = loading || actionState.isBusy;
  const canApprove = Boolean(document.ettn) && !isApprovedStatus(document.onayDurumu);

  return (
    <View style={styles.item}>
      <Text style={styles.itemTitle}>
        {document.belgeNo || document.ettn || "Belge"}
      </Text>

      <Text style={styles.itemText}>
        {document.alici || "Alıcı bilgisi yok"}
      </Text>
      <Text style={styles.itemText}>
        {document.tarih || "-"} | {document.tutar || "-"} |{" "}
        {document.onayDurumu || "-"}
      </Text>

      <View style={styles.documentButtonRow}>
        <Pressable
          style={[styles.viewPdfButton, actionsDisabled && styles.disabledButton]}
          onPress={onOpenPdf}
          disabled={actionsDisabled}
        >
          <Text style={styles.viewPdfButtonText}>
            {actionState.isOpening ? "Yükleniyor..." : "PDF Görüntüle"}
          </Text>
        </Pressable>

        <Pressable
          style={[styles.sharePdfButton, actionsDisabled && styles.disabledButton]}
          onPress={onSharePdf}
          disabled={actionsDisabled}
        >
          <Text style={styles.sharePdfButtonText}>
            {actionState.isSharing ? "Yükleniyor..." : "PDF Paylaş"}
          </Text>
        </Pressable>
      </View>

      {canApprove ? (
        <Pressable
          style={[styles.approveButton, actionsDisabled && styles.disabledButton]}
          onPress={onApprove}
          disabled={actionsDisabled}
        >
          <Text style={styles.approveButtonText}>SMS ile Onayla</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
