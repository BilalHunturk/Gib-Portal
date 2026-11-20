import customParseFormat from "dayjs/plugin/customParseFormat";
import dayjs from "dayjs";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, FlatList, Pressable, RefreshControl, Text, TextInput, View } from "react-native";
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
import {
  approvableDocuments,
  selectedDocuments,
  toggleSelection,
} from "./invoice-list/domain/invoiceSelection";
import { useInvoiceList } from "./invoice-list/hooks/useInvoiceList";
import { useInvoiceListPdfActions } from "./invoice-list/hooks/useInvoiceListPdfActions";
import { styles } from "./invoice-list/styles";

dayjs.extend(customParseFormat);

type Props = {
  gib: GibService;
  onLogout: () => void;
  onCreateDraft?: () => void;
  onOpenTreatments?: () => void;
};

export function InvoiceListScreen({ gib, onLogout, onCreateDraft, onOpenTreatments }: Props) {
  const insets = useSafeAreaInsets();
  const list = useInvoiceList({ gib });
  const pdfActions = useInvoiceListPdfActions({ gib, loading: list.loading });

  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  // Onay modalına gidecek belgeler: tek kart için 1, toplu onayda seçilenler.
  const [approvalTargets, setApprovalTargets] = useState<GibDocument[] | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());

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

  const visibleApprovable = useMemo(
    () => approvableDocuments(visibleDocuments),
    [visibleDocuments]
  );
  // Seçim, listede hâlâ onaylanabilir duran belgelerle sınırlı tutulur.
  const selection = useMemo(
    () => selectedDocuments(list.documents, selectedIds),
    [list.documents, selectedIds]
  );
  const allVisibleSelected =
    visibleApprovable.length > 0 && visibleApprovable.every((doc) => selectedIds.has(doc.ettn));

  function toggleSelectAllVisible() {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const doc of visibleApprovable) {
        if (allVisibleSelected) {
          next.delete(doc.ettn);
        } else {
          next.add(doc.ettn);
        }
      }
      return next;
    });
  }

  // Kart geri çağrıları sabit kalır; seçim değişince yalnızca o kart yeniden çizilir.
  const handlers = useRef({ pdfActions });
  handlers.current = { pdfActions };
  const openPdf = useCallback((doc: GibDocument) => handlers.current.pdfActions.openDocumentPdf(doc), []);
  const sharePdf = useCallback((doc: GibDocument) => handlers.current.pdfActions.shareDocumentPdf(doc), []);
  const approveOne = useCallback((doc: GibDocument) => setApprovalTargets([doc]), []);
  const toggleOne = useCallback(
    (doc: GibDocument) => setSelectedIds((prev) => toggleSelection(prev, doc.ettn)),
    []
  );

  function handleApproved(updated: GibDocument[]) {
    list.replaceDocuments(updated);
    setSelectedIds(new Set());
  }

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
          {visibleApprovable.length > 1 ? (
            <Pressable
              style={styles.selectAll}
              onPress={toggleSelectAllVisible}
              disabled={list.loading}
              accessibilityRole="button"
            >
              <Text style={styles.selectAllText}>
                {allVisibleSelected
                  ? "Seçimi kaldır"
                  : `Tüm taslakları seç (${visibleApprovable.length})`}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );

  return (
    <View style={[styles.container, { paddingTop: insets.top + spacing.md }]}>
      <InvoiceListHeader
        summary={summary}
        onLogout={handleLogout}
        onOpenTreatments={onOpenTreatments}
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
        renderItem={({ item }) => {
          const state = pdfActions.getActionState(item);
          return (
            <InvoiceCard
              document={item}
              loading={list.loading}
              isOpening={state.isOpening}
              isSharing={state.isSharing}
              isBusy={state.isBusy}
              onOpenPdf={openPdf}
              onSharePdf={sharePdf}
              onApprove={approveOne}
              selected={selectedIds.has(item.ettn)}
              onToggleSelect={toggleOne}
            />
          );
        }}
      />

      {selection.length > 0 ? (
        <View style={[styles.fabWrap, styles.bulkBar, { bottom: insets.bottom + spacing.lg }]}>
          <Button
            title="Vazgeç"
            variant="secondary"
            onPress={() => setSelectedIds(new Set())}
            disabled={list.loading}
          />
          <Button
            title={`Seçilenleri onayla (${selection.length})`}
            variant="success"
            onPress={() => setApprovalTargets(selection)}
            disabled={list.loading || pdfActions.isBusy}
            flex
            style={styles.fab}
          />
        </View>
      ) : onCreateDraft ? (
        <View style={[styles.fabWrap, { bottom: insets.bottom + spacing.lg }]}>
          <Button
            title="+ Yeni fatura"
            onPress={onCreateDraft}
            disabled={pdfActions.isBusy}
            style={styles.fab}
          />
        </View>
      ) : null}

      {approvalTargets ? (
        <SmsApprovalModal
          visible
          gib={gib}
          documents={approvalTargets}
          onClose={() => setApprovalTargets(null)}
          onApproved={handleApproved}
        />
      ) : null}
    </View>
  );
}
