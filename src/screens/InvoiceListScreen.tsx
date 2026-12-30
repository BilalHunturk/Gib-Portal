import customParseFormat from "dayjs/plugin/customParseFormat";
import dayjs from "dayjs";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, FlatList, Pressable, RefreshControl, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  CANCEL_REQUESTED_STATUS,
  DELETED_STATUS,
  GibDocument,
  markCancelRequested,
} from "../models/gibDocument";
import { listCancelRequestEttns } from "../modules/cancel/cancelRequestStore";
import { SmsApprovalModal } from "../modules/approval/SmsApprovalModal";
import { syncFormInvoices } from "../modules/treatment/invoiceLink";
import { CancelInvoiceModal } from "../modules/cancel/CancelInvoiceModal";
import type { SavedBuyer } from "../modules/buyers/buyer.types";
import { upsertSavedBuyer } from "../modules/buyers/buyerRepository";
import { mapGibInvoiceDetailToSavedBuyer } from "../modules/buyers/gibInvoiceMapper";
import { stopImport } from "../modules/firms/firmImporter";
import { clearInvoiceListCache } from "../modules/invoiceCache/invoiceListCache";
import { CancelActionResult, GibService } from "../services/gib";
import { Button, SegmentedControl, SideMenu, SideMenuItem, colors, spacing } from "../ui";
import {
  BusyBar,
  DateRangeFilter,
  EmptyInvoiceList,
  FailedChunksNotice,
  InvoiceCard,
  InvoiceListHeader,
  ListStatusNotice,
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
import type { DraftEditTarget } from "./invoice-draft/domain/draftEdit";
import { useOpenDraftEdit } from "./invoice-draft/hooks/useOpenDraftEdit";
import { useInvoiceList } from "./invoice-list/hooks/useInvoiceList";
import { useInvoiceListPdfActions } from "./invoice-list/hooks/useInvoiceListPdfActions";
import { styles } from "./invoice-list/styles";

dayjs.extend(customParseFormat);

type Props = {
  gib: GibService;
  onLogout: () => void;
  onCreateDraft?: () => void;
  onRepeatInvoice?: (buyer: SavedBuyer) => void;
  onEditDraft?: (target: DraftEditTarget) => void;
  /** Fatura ekranında oluşan veya değişen taslak; listeye işlenir. */
  changedDocument?: GibDocument | null;
  /** Artınca liste GİB'den yenilenir. */
  listVersion?: number;
  /** Yan menüde "Faturalar"ın altına gelen bölümler. */
  menuSections: SideMenuItem[];
  /** Yan menüde ayrı grupta duran ayar ekranları. */
  menuSettings: SideMenuItem[];
};

export function InvoiceListScreen({
  gib,
  onLogout,
  onCreateDraft,
  onRepeatInvoice,
  onEditDraft,
  changedDocument,
  listVersion = 0,
  menuSections,
  menuSettings,
}: Props) {
  const insets = useSafeAreaInsets();
  const list = useInvoiceList({ gib });
  const pdfActions = useInvoiceListPdfActions({ gib });

  const [menuOpen, setMenuOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  // Onay modalına gidecek belgeler: tek kart için 1, toplu onayda seçilenler.
  const [approvalTargets, setApprovalTargets] = useState<GibDocument[] | null>(null);
  const [cancelTarget, setCancelTarget] = useState<GibDocument | null>(null);
  const [repeatingEttn, setRepeatingEttn] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    pdfActions.clearPdfCache();
    // Belge listesi yenilendiğinde eski PDF cache'i temizlensin.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list.documents]);

  useEffect(() => {
    if (changedDocument) list.replaceDocuments([changedDocument]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [changedDocument]);

  useEffect(() => {
    if (listVersion > 0) list.loadDocuments();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listVersion]);

  const { openingEttn, openEdit, cancelOpen } = useOpenDraftEdit(gib, onEditDraft);
  const repeatRequest = useRef(0);
  const [loggingOut, setLoggingOut] = useState(false);

  /** Tek seferde bir iş: yeni dokunuş öncekinden vazgeçer. */
  function cancelPending() {
    pdfActions.cancel();
    cancelOpen();
    repeatRequest.current += 1;
    setRepeatingEttn(null);
  }

  // Bu telefondan iptal talebi gönderilen faturalar (GİB hâlâ "Onaylandı" gösterebilir).
  const [cancelRequested, setCancelRequested] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    listCancelRequestEttns()
      .then(setCancelRequested)
      .catch((err) => console.warn("iptal talepleri okunamadı", err));
  }, [list.documents]);
  const documents = useMemo(
    () => markCancelRequested(list.documents, cancelRequested),
    [list.documents, cancelRequested]
  );
  // Portaldan silinen veya iptal edilen faturanın formu da yeniden faturalanabilsin.
  useEffect(() => {
    syncFormInvoices(documents).catch((err) => console.warn("form fatura bağı güncellenemedi", err));
  }, [documents]);

  const visibleDocuments = useMemo(
    () => filterDocuments(documents, { query, status }),
    [documents, query, status]
  );
  const counts = useMemo(() => countByStatus(documents, query), [documents, query]);

  const visibleApprovable = useMemo(
    () => approvableDocuments(visibleDocuments),
    [visibleDocuments]
  );
  // Seçim, listede hâlâ onaylanabilir duran belgelerle sınırlı tutulur.
  const selection = useMemo(
    () => selectedDocuments(documents, selectedIds),
    [documents, selectedIds]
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
  const handlers = useRef({ pdfActions, gib, onRepeatInvoice, openEdit, cancelPending });
  handlers.current = { pdfActions, gib, onRepeatInvoice, openEdit, cancelPending };
  const openPdf = useCallback((doc: GibDocument) => {
    handlers.current.cancelPending();
    void handlers.current.pdfActions.openDocumentPdf(doc);
  }, []);
  const sharePdf = useCallback((doc: GibDocument) => {
    handlers.current.cancelPending();
    void handlers.current.pdfActions.shareDocumentPdf(doc);
  }, []);
  const approveOne = useCallback((doc: GibDocument) => setApprovalTargets([doc]), []);
  const cancelOne = useCallback((doc: GibDocument) => setCancelTarget(doc), []);
  const editOne = useCallback((doc: GibDocument) => {
    handlers.current.cancelPending();
    void handlers.current.openEdit(doc);
  }, []);
  const repeatOne = useCallback(async (doc: GibDocument) => {
    if (!handlers.current.onRepeatInvoice || !doc.ettn) return;
    handlers.current.cancelPending();
    const id = ++repeatRequest.current;
    const isCurrent = () => id === repeatRequest.current;
    setRepeatingEttn(doc.ettn);
    try {
      const detail = await handlers.current.gib.getInvoiceDetails(doc.ettn);
      if (!isCurrent()) return;
      if (!detail) {
        Alert.alert("Bilgi Alınamadı", "GİB'den bu faturanın detayları alınamadı.");
        return;
      }
      const buyer = mapGibInvoiceDetailToSavedBuyer(detail);
      // Yerel hafızaya da kaydet ki sonraki faturalarda isim yazınca doğrudan çıksın.
      upsertSavedBuyer(buyer).catch((err) => console.warn("repeat buyer cache failed", err));
      handlers.current.onRepeatInvoice(buyer);
    } catch (err: any) {
      if (isCurrent()) Alert.alert("Bilgi Alınamadı", err?.message ?? "Fatura detayları alınamadı.");
    } finally {
      if (isCurrent()) setRepeatingEttn(null);
    }
  }, []);
  const toggleOne = useCallback(
    (doc: GibDocument) => setSelectedIds((prev) => toggleSelection(prev, doc.ettn)),
    []
  );

  function handleApproved(updated: GibDocument[]) {
    list.replaceDocuments(updated);
    setSelectedIds(new Set());
  }

  function handleCancelled(doc: GibDocument, result: CancelActionResult) {
    const nextStatus =
      result.mode === "cancellation_requested" ? CANCEL_REQUESTED_STATUS : DELETED_STATUS;
    list.replaceDocuments([{ ...doc, onayDurumu: nextStatus }]);
    if (result.mode === "cancellation_requested") {
      setCancelRequested((prev) => new Set(prev).add(doc.ettn));
    }
    setSelectedIds((prev) => {
      if (!prev.has(doc.ettn)) return prev;
      const next = new Set(prev);
      next.delete(doc.ettn);
      return next;
    });
  }

  const summary = `${formatDateRange(list.startDate, list.endDate)}${
    list.loading ? "" : ` · ${list.documents.length} belge`
  }`;

  async function handleLogout() {
    stopImport();
    cancelPending();
    setLoggingOut(true);
    await clearInvoiceListCache().catch((err) => console.warn("saklanan liste silinemedi", err));
    try {
      await gib.logout();
    } catch (err: any) {
      Alert.alert("Çıkış Uyarısı", err?.message ?? "GİB oturumu kapatılırken hata oluştu.");
    } finally {
      onLogout();
    }
  }

  const busyText = loggingOut
    ? "Çıkış yapılıyor…"
    : pdfActions.isBusy
      ? "PDF hazırlanıyor…"
      : openingEttn || repeatingEttn
        ? "Fatura bilgileri GİB'den alınıyor…"
        : null;
  const busyBar = busyText ? <BusyBar text={busyText} onCancel={loggingOut ? undefined : cancelPending} /> : null;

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

      <ListStatusNotice loading={list.loading} cachedAt={list.cachedAt} />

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
      <InvoiceListHeader summary={summary} onOpenMenu={() => setMenuOpen(true)} />

      <FlatList
        data={visibleDocuments}
        keyExtractor={(item, index) => item.ettn || item.belgeNo || String(index)}
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
        // Kartlar büyük: ekranın çevresindekiler çizili tutulur, hepsi değil.
        initialNumToRender={5}
        maxToRenderPerBatch={5}
        windowSize={7}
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
              isRepeating={repeatingEttn === item.ettn}
              isEditOpening={openingEttn === item.ettn}
              onOpenPdf={openPdf}
              onSharePdf={sharePdf}
              onApprove={approveOne}
              onCancel={cancelOne}
              onRepeat={onRepeatInvoice ? repeatOne : undefined}
              onEdit={onEditDraft ? editOne : undefined}
              selected={selectedIds.has(item.ettn)}
              onToggleSelect={toggleOne}
            />
          );
        }}
      />

      {selection.length > 0 ? (
        <View style={[styles.fabWrap, { bottom: insets.bottom + spacing.lg }]}>
          {busyBar}
          <View style={styles.bulkBar}>
            <Button title="Vazgeç" variant="secondary" onPress={() => setSelectedIds(new Set())} />
            <Button
              title={`Seçilenleri onayla (${selection.length})`}
              variant="success"
              onPress={() => setApprovalTargets(selection)}
              disabled={list.loading || loggingOut}
              flex
              style={styles.fab}
            />
          </View>
        </View>
      ) : onCreateDraft ? (
        <View style={[styles.fabWrap, { bottom: insets.bottom + spacing.lg }]}>
          {busyBar}
          <Button
            title="+ Yeni fatura"
            onPress={() => {
              cancelPending();
              onCreateDraft();
            }}
            disabled={loggingOut}
            style={styles.fab}
          />
        </View>
      ) : null}

      <SideMenu
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        groups={[
          [{ label: "Faturalar", current: true, onPress: () => {} }, ...menuSections],
          menuSettings,
        ]}
        footer={{
          label: "Çıkış",
          onPress: handleLogout,
          disabled: loggingOut,
        }}
      />

      {approvalTargets ? (
        <SmsApprovalModal
          visible
          gib={gib}
          documents={approvalTargets}
          onClose={() => setApprovalTargets(null)}
          onApproved={handleApproved}
        />
      ) : null}

      {cancelTarget ? (
        <CancelInvoiceModal
          visible
          gib={gib}
          document={cancelTarget}
          onClose={() => setCancelTarget(null)}
          onCompleted={handleCancelled}
        />
      ) : null}
    </View>
  );
}
