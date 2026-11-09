import customParseFormat from "dayjs/plugin/customParseFormat";
import dayjs from "dayjs";
import React, { useEffect, useMemo, useState } from "react";
import { Alert, FlatList, RefreshControl, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GibDocument } from "../models/gibDocument";
import { SmsApprovalModal } from "../modules/approval/SmsApprovalModal";
import { GibService } from "../services/gib";
import { Button, SegmentedControl, colors, spacing } from "../ui";
import {
  DateRangeFilter,
  EmptyInvoiceList,
  FailedChunksNotice,
  InvoiceCard,
  InvoiceListHeader,
} from "./invoice-list/components";
import {
  StatusFilter,
  countByStatus,
  filterDocuments,
  formatDateRange,
} from "./invoice-list/domain/invoiceListFilter";
import { useInvoiceList } from "./invoice-list/hooks/useInvoiceList";
import { useInvoiceListPdfActions } from "./invoice-list/hooks/useInvoiceListPdfActions";
import { styles } from "./invoice-list/styles";

dayjs.extend(customParseFormat);

type Props = {
  gib: GibService;
  onLogout: () => void;
  onCreateDraft?: () => void;
};

export function InvoiceListScreen({ gib, onLogout, onCreateDraft }: Props) {
  const insets = useSafeAreaInsets();
  const list = useInvoiceList({ gib });
  const pdfActions = useInvoiceListPdfActions({ gib, loading: list.loading });

  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [approvalTarget, setApprovalTarget] = useState<GibDocument | null>(null);

  useEffect(() => {
    pdfActions.clearPdfCache();
    // Belge listesi yenilendiğinde eski PDF cache'i temizlensin.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list.documents]);

  const visibleDocuments = useMemo(
    () => filterDocuments(list.documents, { query, status }),
    [list.documents, query, status]
  );
  const counts = useMemo(() => countByStatus(list.documents, query), [list.documents, query]);

  const summary = `${formatDateRange(list.startDate, list.endDate)}${
    list.loading ? "" : ` · ${list.documents.length} belge`
  }`;

  async function handleLogout() {
    try {
      await gib.logout();
    } catch (err: any) {
      Alert.alert("Çıkış Uyarısı", err?.message ?? "GİB oturumu kapatılırken hata oluştu.");
    } finally {
      onLogout();
    }
  }

  const listHeader = (
    <View style={{ gap: spacing.md }}>
      <DateRangeFilter
        startDate={list.startDate}
        endDate={list.endDate}
        loading={list.loading}
        progress={list.progress}
        onStartDateChange={list.setStartDate}
        onEndDateChange={list.setEndDate}
        onRefresh={list.loadDocuments}
        onSelectMonth={list.selectMonth}
      />

      {list.error ? <Text style={styles.error}>{list.error}</Text> : null}

      <FailedChunksNotice
        failedChunks={list.failedChunks}
        loading={list.loading}
        onRetry={list.retryFailedChunks}
      />

      {list.documents.length > 0 ? (
        <View style={styles.toolbar}>
          <TextInput
            style={styles.searchInput}
            placeholder="Alıcı, belge no veya VKN/TCKN ara"
            placeholderTextColor={colors.textSubtle}
            value={query}
            onChangeText={setQuery}
            autoCorrect={false}
            clearButtonMode="while-editing"
            accessibilityLabel="Faturalarda ara"
          />
          <SegmentedControl<StatusFilter>
            compact
            options={[
              { value: "all", label: `Tümü (${counts.all})` },
              { value: "draft", label: `Taslak (${counts.draft})` },
              { value: "approved", label: `Onaylı (${counts.approved})` },
            ]}
            value={status}
            onChange={setStatus}
          />
        </View>
      ) : null}
    </View>
  );

  return (
    <View style={[styles.container, { paddingTop: insets.top + spacing.md }]}>
      <InvoiceListHeader
        summary={summary}
        onLogout={handleLogout}
        disabled={list.loading || pdfActions.isBusy}
      />

      <FlatList
        data={visibleDocuments}
        keyExtractor={(item, index) => item.ettn || item.belgeNo || String(index)}
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={listHeader}
        ListEmptyComponent={
          <EmptyInvoiceList
            loading={list.loading}
            error={list.error}
            hasAnyDocument={list.documents.length > 0}
          />
        }
        refreshControl={
          <RefreshControl refreshing={list.loading} onRefresh={list.loadDocuments} />
        }
        renderItem={({ item }) => (
          <InvoiceCard
            document={item}
            loading={list.loading}
            actionState={pdfActions.getActionState(item)}
            onOpenPdf={() => pdfActions.openDocumentPdf(item)}
            onSharePdf={() => pdfActions.shareDocumentPdf(item)}
            onApprove={() => setApprovalTarget(item)}
          />
        )}
      />

      {onCreateDraft ? (
        <View style={[styles.fabWrap, { bottom: insets.bottom + spacing.lg }]}>
          <Button
            title="+ Yeni fatura"
            onPress={onCreateDraft}
            disabled={pdfActions.isBusy}
            style={styles.fab}
          />
        </View>
      ) : null}

      {approvalTarget ? (
        <SmsApprovalModal
          visible
          gib={gib}
          documents={[approvalTarget]}
          onClose={() => setApprovalTarget(null)}
          onApproved={list.replaceDocuments}
        />
      ) : null}
    </View>
  );
}
