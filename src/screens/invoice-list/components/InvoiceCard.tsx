import { memo } from "react";
import { Pressable, Text, View } from "react-native";

import {
  GibDocument,
  isApprovedStatus,
  isCancelledOrDeletedStatus,
  isPendingDraftStatus,
} from "../../../models/gibDocument";
import { Badge, Button } from "../../../ui";
import { styles } from "../styles";

type InvoiceCardProps = {
  document: GibDocument;
  loading: boolean;
  isOpening: boolean;
  isSharing: boolean;
  isRepeating?: boolean;
  isEditOpening?: boolean;
  /** Geri çağrılar belgeyi alır; ekran bunları sabit tutar ki kartlar boşuna yeniden çizilmesin. */
  onOpenPdf: (doc: GibDocument) => void;
  onSharePdf: (doc: GibDocument) => void;
  onApprove: (doc: GibDocument) => void;
  onCancel?: (doc: GibDocument) => void;
  onRepeat?: (doc: GibDocument) => void;
  /** Yalnızca onaylanmamış taslakta gösterilir. */
  onEdit?: (doc: GibDocument) => void;
  /** Toplu onay için seçili mi (yalnızca onaylanabilir belgelerde gösterilir). */
  selected?: boolean;
  onToggleSelect?: (doc: GibDocument) => void;
};

function statusBadge(status: string) {
  if (isApprovedStatus(status)) {
    return <Badge label="Onaylandı" tone="success" />;
  }
  if (isCancelledOrDeletedStatus(status)) {
    return <Badge label={status} tone="danger" />;
  }
  return <Badge label={status || "Taslak"} tone="warning" />;
}

export const InvoiceCard = memo(function InvoiceCard({
  document,
  loading,
  isOpening,
  isSharing,
  isRepeating = false,
  isEditOpening = false,
  onOpenPdf,
  onSharePdf,
  onApprove,
  onCancel,
  onRepeat,
  onEdit,
  selected = false,
  onToggleSelect,
}: InvoiceCardProps) {
  // Yalnız bu kartın işi sürerken kilitlenir. Liste yenilenirken PDF ve seçim
  // çalışır; faturayı değiştiren işlemler güncel durumu bekler.
  const isBusy = isOpening || isSharing || isRepeating || isEditOpening;
  const changesDisabled = loading || isBusy;
  const isApproved = isApprovedStatus(document.onayDurumu);
  const isCancelled = isCancelledOrDeletedStatus(document.onayDurumu);
  const canApprove = Boolean(document.ettn) && isPendingDraftStatus(document.onayDurumu);
  const canCancel = Boolean(document.ettn) && !isCancelled && Boolean(onCancel);
  const canRepeat = Boolean(document.ettn) && Boolean(onRepeat);
  const canEdit = canApprove && Boolean(onEdit);
  const meta = [document.tarih?.replace(/-/g, "."), document.tutar && `${document.tutar} TL`]
    .filter(Boolean)
    .join(" · ");

  return (
    <Pressable
      style={[styles.item, selected && styles.itemSelected]}
      onPress={canApprove && onToggleSelect ? () => onToggleSelect(document) : undefined}
      disabled={!canApprove || !onToggleSelect}
    >
      <View style={styles.itemTop}>
        {canApprove && onToggleSelect ? (
          <Pressable
            onPress={() => onToggleSelect(document)}
            hitSlop={10}
            style={styles.selectRow}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: selected }}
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
          disabled={isBusy}
          flex
          accessibilityLabel="PDF görüntüle"
        />
        <Button
          size="sm"
          variant="ghost"
          title="Paylaş"
          onPress={() => onSharePdf(document)}
          loading={isSharing}
          disabled={isBusy}
          flex
          accessibilityLabel="PDF paylaş"
        />
        {canApprove ? (
          <Button
            size="sm"
            variant="successOutline"
            title="Onayla"
            onPress={() => onApprove(document)}
            disabled={changesDisabled}
            flex
            accessibilityLabel="SMS ile onayla"
          />
        ) : null}
      </View>

      {canEdit || canRepeat || canCancel ? (
        <View style={styles.itemActions}>
          {canEdit && onEdit ? (
            <Button
              size="sm"
              variant="secondary"
              title="Düzenle"
              onPress={() => onEdit(document)}
              loading={isEditOpening}
              disabled={changesDisabled}
              flex
              accessibilityLabel="Taslak faturayı düzenle"
            />
          ) : null}
          {canRepeat && onRepeat ? (
            <Button
              size="sm"
              variant="secondary"
              title="Tekrar Kes"
              onPress={() => onRepeat(document)}
              loading={isRepeating}
              disabled={isBusy}
              flex
              accessibilityLabel="Bu faturanın bilgileriyle yeni fatura oluştur"
            />
          ) : null}
          {canCancel && onCancel ? (
            <Button
              size="sm"
              variant="danger"
              title={isApproved ? "İptal Talebi" : "Taslağı Sil"}
              onPress={() => onCancel(document)}
              disabled={changesDisabled}
              flex
              accessibilityLabel={isApproved ? "İptal talebi oluştur" : "Taslak faturayı sil"}
            />
          ) : null}
        </View>
      ) : null}
    </Pressable>
  );
});
