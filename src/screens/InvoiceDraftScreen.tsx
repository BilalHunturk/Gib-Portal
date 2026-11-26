import React, { useEffect, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from "react-native";

import {
  GibDocument,
  CANCEL_REQUESTED_STATUS,
  DELETED_STATUS,
  isApprovedStatus,
  isCancelRequestedStatus,
  isCancelledOrDeletedStatus,
} from "../models/gibDocument";
import type { InvoicePrefill } from "../modules/treatment/invoicePrefill";
import type { SavedBuyer } from "../modules/buyers/buyer.types";
import { SmsApprovalModal } from "../modules/approval/SmsApprovalModal";
import { CancelInvoiceModal } from "../modules/cancel/CancelInvoiceModal";
import { GibService } from "../services/gib";
import {
  AddressCard,
  AdvancedFieldsCard,
  BuyerCard,
  DraftBottomBar,
  DraftHeader,
  DraftSuccessCard,
  LineItemsCard,
  NoteCard,
  TaxPickerModal,
  TechnicalDetails,
  TotalsCard,
  UnitPickerModal,
} from "./invoice-draft/components";
import { useCreatedDraftPdf } from "./invoice-draft/hooks/useCreatedDraftPdf";
import { useInvoiceDraftCreation } from "./invoice-draft/hooks/useInvoiceDraftCreation";
import { useInvoiceDraftForm } from "./invoice-draft/hooks/useInvoiceDraftForm";
import { styles } from "./invoice-draft/styles";

type Props = {
  gib: GibService;
  onBack: () => void;
  /** İlaçlama formundan gelindiyse alıcı, kalem ve not hazır gelir. */
  prefill?: InvoicePrefill;
  /** Geçmiş bir faturadan "Tekrar Kes" ile gelindiyse alıcı ve kalemler hazır gelir. */
  repeatBuyer?: SavedBuyer;
  /** Taslak GİB'de oluşunca bir kez çağrılır (ilk kalemin birim fiyatıyla). */
  onDraftCreated?: (doc: GibDocument, birimFiyat: string) => void;
};

export function InvoiceDraftScreen({ gib, onBack, prefill, repeatBuyer, onDraftCreated }: Props) {
  const form = useInvoiceDraftForm();
  const prefillApplied = useRef(false);

  useEffect(() => {
    if (!prefillApplied.current) {
      if (prefill) {
        prefillApplied.current = true;
        form.applyPrefill(prefill);
      } else if (repeatBuyer) {
        prefillApplied.current = true;
        form.applySavedBuyer(repeatBuyer, { includeTemplate: true });
      }
    }
    // Yalnızca ilk açılışta uygulanır.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefill, repeatBuyer]);

  const {
    loading,
    resultText,
    createdDocument,
    setCreatedDocument,
    createdMessage,
    isDraftReady,
    createDraft,
    resetCreatedDraftState,
  } = useInvoiceDraftCreation({
    gib,
    validateForm: form.validateForm,
    buildInput: form.buildCurrentInvoiceInput,
    totals: form.totals,
  });

  const {
    activePdfAction,
    isPdfBusy,
    openCreatedPdf,
    shareCreatedPdf,
    resetPdfState,
  } = useCreatedDraftPdf({
    gib,
    loading,
    createdDocument,
  });

  const [approvalVisible, setApprovalVisible] = useState(false);
  const [cancelVisible, setCancelVisible] = useState(false);
  const isApproved = Boolean(createdDocument && isApprovedStatus(createdDocument.onayDurumu));
  const isCancelled = Boolean(
    createdDocument && isCancelledOrDeletedStatus(createdDocument.onayDurumu)
  );

  const reportedEttn = useRef<string | null>(null);
  useEffect(() => {
    if (createdDocument?.ettn && reportedEttn.current !== createdDocument.ettn) {
      reportedEttn.current = createdDocument.ettn;
      onDraftCreated?.(createdDocument, form.lines[0]?.birimFiyat ?? "");
    }
    // Taslak her oluştuğunda bir kez bildirilir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [createdDocument?.ettn]);

  function resetFormAfterSuccess() {
    form.resetFormAfterSuccess();
    resetCreatedDraftState();
    resetPdfState();
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="none"
      >
        <DraftHeader loading={loading} onBack={onBack} />

        <BuyerCard
          form={form}
          loading={loading}
          lookupTaxpayer={(vknTckn) => gib.lookupTaxpayer(vknTckn)}
        />
        <AddressCard form={form} />
        <LineItemsCard form={form} loading={loading} />
        <TotalsCard totals={form.totals} />
        <NoteCard form={form} />
        <AdvancedFieldsCard form={form} />
        {__DEV__ ? <TechnicalDetails resultText={resultText} /> : null}
        <DraftSuccessCard
          message={createdMessage}
          isPdfBusy={isPdfBusy}
          canApprove={Boolean(createdDocument) && !isApproved && !isCancelled}
          isApproved={isApproved}
          canCancel={Boolean(createdDocument?.ettn) && !isCancelled}
          isCancelled={isCancelled}
          cancelRequested={Boolean(createdDocument && isCancelRequestedStatus(createdDocument.onayDurumu))}
          onApprove={() => setApprovalVisible(true)}
          onCancel={() => setCancelVisible(true)}
          onReset={resetFormAfterSuccess}
        />
      </ScrollView>

      <TaxPickerModal
        visible={Boolean(form.taxPickerLineId)}
        onClose={() => form.setTaxPickerLineId(null)}
        onSelect={form.selectTaxType}
      />

      <UnitPickerModal
        visible={Boolean(form.unitPickerLineId)}
        onClose={() => form.setUnitPickerLineId(null)}
        onSelect={form.selectUnit}
      />

      {createdDocument ? (
        <SmsApprovalModal
          visible={approvalVisible}
          gib={gib}
          documents={[createdDocument]}
          onClose={() => setApprovalVisible(false)}
          onApproved={([updated]) => setCreatedDocument(updated)}
        />
      ) : null}

      {createdDocument ? (
        <CancelInvoiceModal
          visible={cancelVisible}
          gib={gib}
          document={createdDocument}
          onClose={() => setCancelVisible(false)}
          onCompleted={(doc, result) => {
            const nextStatus =
              result.mode === "cancellation_requested" ? CANCEL_REQUESTED_STATUS : DELETED_STATUS;
            setCreatedDocument({ ...doc, onayDurumu: nextStatus });
          }}
        />
      ) : null}

      <DraftBottomBar
        totals={form.totals}
        isDraftReady={isDraftReady}
        loading={loading}
        isPdfBusy={isPdfBusy}
        activePdfAction={activePdfAction}
        onCreateDraft={createDraft}
        onOpenPdf={openCreatedPdf}
        onSharePdf={shareCreatedPdf}
      />
    </KeyboardAvoidingView>
  );
}
