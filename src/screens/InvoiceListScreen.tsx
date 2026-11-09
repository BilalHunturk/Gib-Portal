import customParseFormat from "dayjs/plugin/customParseFormat";
import dayjs from "dayjs";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  RefreshControl,
  Text,
  View,
} from "react-native";

import { GibDocument } from "../models/gibDocument";
import { SmsApprovalModal } from "../modules/approval/SmsApprovalModal";
import { GibService } from "../services/gib";
import {
  DateRangeFilter,
  EmptyInvoiceList,
  FailedChunksNotice,
  InvoiceCard,
  InvoiceListHeader,
} from "./invoice-list/components";
import { useInvoiceList } from "./invoice-list/hooks/useInvoiceList";
import { useInvoiceListPdfActions } from "./invoice-list/hooks/useInvoiceListPdfActions";
import { styles } from "./invoice-list/styles";

dayjs.extend(customParseFormat);

type Props = {
  gib: GibService;
  onLogout: () => void;
  onCreateDraft?: () => void;
};

export function InvoiceListScreen({
  gib,
  onLogout,
  onCreateDraft,
}: Props) {
  const list = useInvoiceList({ gib });
  const pdfActions = useInvoiceListPdfActions({
    gib,
    loading: list.loading,
  });

  useEffect(() => {
    pdfActions.clearPdfCache();
    // Belge listesi yenilendiğinde eski PDF cache'i temizlensin.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list.documents]);

  const [approvalTarget, setApprovalTarget] = useState<GibDocument | null>(null);

  async function handleLogout() {
    try {
      await gib.logout();
    } catch (err: any) {
      Alert.alert(
        "Çıkış Uyarısı",
        err?.message ?? "GİB oturumu kapatılırken hata oluştu."
      );
    } finally {
      onLogout();
    }
  }

  return (
    <View style={styles.container}>
      <InvoiceListHeader
        onLogout={handleLogout}
        onCreateDraft={onCreateDraft}
        disabled={list.loading || pdfActions.isBusy}
      />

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

      {list.loading ? <ActivityIndicator style={{ marginTop: 20 }} /> : null}

      {list.error ? <Text style={styles.error}>{list.error}</Text> : null}

      <FailedChunksNotice
        failedChunks={list.failedChunks}
        loading={list.loading}
        onRetry={list.retryFailedChunks}
      />

      <EmptyInvoiceList
        loading={list.loading}
        error={list.error}
        documentCount={list.documents.length}
      />

      <FlatList
        data={list.documents}
        keyExtractor={(item, index) => item.ettn || item.belgeNo || String(index)}
        contentContainerStyle={{ paddingBottom: 24 }}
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
