import { Text, View } from "react-native";

import { GibDocument, isApprovedStatus } from "../../../models/gibDocument";
import { Badge, Button } from "../../../ui";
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

function statusBadge(status: string) {
  if (isApprovedStatus(status)) {
    return <Badge label="Onaylandı" tone="success" />;
  }
  if (/iptal|silin/i.test(status)) {
    return <Badge label={status} tone="danger" />;
  }
  return <Badge label={status || "Taslak"} tone="warning" />;
}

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
  const meta = [document.tarih?.replace(/-/g, "."), document.tutar && `${document.tutar} TL`]
    .filter(Boolean)
    .join(" · ");

  return (
    <View style={styles.item}>
      <View style={styles.itemTop}>
        <Text style={styles.itemNumber}>{document.belgeNo || "Belge no yok"}</Text>
        {statusBadge(document.onayDurumu)}
      </View>

      <Text style={styles.itemTitle} numberOfLines={2}>
        {document.alici || "Alıcı bilgisi yok"}
      </Text>
      {meta ? <Text style={styles.itemMeta}>{meta}</Text> : null}

      <View style={styles.itemActions}>
        <Button
          size="sm"
          variant="ghost"
          title="PDF"
          onPress={onOpenPdf}
          loading={actionState.isOpening}
          disabled={actionsDisabled}
          flex
          accessibilityLabel="PDF görüntüle"
        />
        <Button
          size="sm"
          variant="ghost"
          title="Paylaş"
          onPress={onSharePdf}
          loading={actionState.isSharing}
          disabled={actionsDisabled}
          flex
          accessibilityLabel="PDF paylaş"
        />
        {canApprove ? (
          <Button
            size="sm"
            variant="successOutline"
            title="Onayla"
            onPress={onApprove}
            disabled={actionsDisabled}
            flex
            accessibilityLabel="SMS ile onayla"
          />
        ) : null}
      </View>
    </View>
  );
}
