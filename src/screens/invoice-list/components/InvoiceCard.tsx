import { memo } from "react";
import { Pressable, Text, View } from "react-native";

import { GibDocument, isApprovedStatus } from "../../../models/gibDocument";
import { Badge, Button } from "../../../ui";
import { styles } from "../styles";

type InvoiceCardProps = {
  document: GibDocument;
  loading: boolean;
  isOpening: boolean;
  isSharing: boolean;
  isBusy: boolean;
  /** Geri çağrılar belgeyi alır; ekran bunları sabit tutar ki kartlar boşuna yeniden çizilmesin. */
  onOpenPdf: (doc: GibDocument) => void;
  onSharePdf: (doc: GibDocument) => void;
  onApprove: (doc: GibDocument) => void;
  /** Toplu onay için seçili mi (yalnızca onaylanabilir belgelerde gösterilir). */
  selected?: boolean;
  onToggleSelect?: (doc: GibDocument) => void;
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

export const InvoiceCard = memo(function InvoiceCard({
  document,
  loading,
  isOpening,
  isSharing,
  isBusy,
  onOpenPdf,
  onSharePdf,
  onApprove,
  selected = false,
  onToggleSelect,
}: InvoiceCardProps) {
  const actionsDisabled = loading || isBusy;
  const canApprove = Boolean(document.ettn) && !isApprovedStatus(document.onayDurumu);
  const meta = [document.tarih?.replace(/-/g, "."), document.tutar && `${document.tutar} TL`]
    .filter(Boolean)
    .join(" · ");

  return (
    <Pressable
      style={[styles.item, selected && styles.itemSelected]}
      onPress={canApprove && onToggleSelect ? () => onToggleSelect(document) : undefined}
      disabled={!canApprove || !onToggleSelect || actionsDisabled}
    >
      <View style={styles.itemTop}>
        {canApprove && onToggleSelect ? (
          <Pressable
            onPress={() => onToggleSelect(document)}
            disabled={actionsDisabled}
            hitSlop={10}
            style={styles.selectRow}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: selected, disabled: actionsDisabled }}
            accessibilityLabel="Toplu onay için seç"
          >
            <View style={[styles.checkbox, selected && styles.checkboxChecked]}>
              {selected ? <Text style={styles.checkboxMark}>✓</Text> : null}
            </View>
            <Text style={styles.itemNumber}>{document.belgeNo || "Belge no yok"}</Text>
          </Pressable>
        ) : (
          <Text style={styles.itemNumber}>{document.belgeNo || "Belge no yok"}</Text>
        )}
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
          onPress={() => onOpenPdf(document)}
          loading={isOpening}
          disabled={actionsDisabled}
          flex
          accessibilityLabel="PDF görüntüle"
        />
        <Button
          size="sm"
          variant="ghost"
          title="Paylaş"
          onPress={() => onSharePdf(document)}
          loading={isSharing}
          disabled={actionsDisabled}
          flex
          accessibilityLabel="PDF paylaş"
        />
        {canApprove ? (
          <Button
            size="sm"
            variant="successOutline"
            title="Onayla"
            onPress={() => onApprove(document)}
            disabled={actionsDisabled}
            flex
            accessibilityLabel="SMS ile onayla"
          />
        ) : null}
      </View>
    </Pressable>
  );
});
