import React, { useCallback, useEffect, useRef, useState } from "react";
import { BackHandler, Platform, ScrollView, ToastAndroid, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect } from "@react-navigation/native";

import {
  GibDocument,
  CANCEL_REQUESTED_STATUS,
  DELETED_STATUS,
  isApprovedStatus,
  isCancelRequestedStatus,
  isCancelledOrDeletedStatus,
} from "../models/gibDocument";
import { BankInfo, EMPTY_BANK_INFO } from "../models/bankInfo";
import { loadBankInfo } from "../modules/bankInfo/bankInfoStore";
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
  TechnicalDetails,
  TotalsCard,
  UnitPickerModal,
} from "./invoice-draft/components";
import { useCreatedDraftPdf } from "./invoice-draft/hooks/useCreatedDraftPdf";
import { useInvoiceDraftCreation } from "./invoice-draft/hooks/useInvoiceDraftCreation";
import { useOpenDraftEdit } from "./invoice-draft/hooks/useOpenDraftEdit";
import { DraftEditTarget, formFromDetail } from "./invoice-draft/domain/draftEdit";
import { useInvoiceDraftForm } from "./invoice-draft/hooks/useInvoiceDraftForm";
import { draftKey } from "./invoice-draft/domain/draftKey";
import { styles } from "./invoice-draft/styles";
import { useConfirmLeave } from "./useConfirmLeave";
import { useKeyboardInset } from "../ui";

type Props = {
  gib: GibService;
  onBack: () => void;
  /** İlaçlama formundan gelindiyse alıcı, kalem ve not hazır gelir. */
  prefill?: InvoicePrefill;
  /** Geçmiş bir faturadan "Tekrar Kes" ile gelindiyse alıcı ve kalemler hazır gelir. */
  repeatBuyer?: SavedBuyer;
  /** Doluysa yeni fatura yazılmaz, bu taslak düzenlenir. */
  edit?: DraftEditTarget;
  /** Oluşan taslağı düzenlemeye açar. */
  onEditDraft?: (target: DraftEditTarget) => void;
  /** Taslak GİB'de oluşunca veya değişince (kayıt, onay, silme) listeye bildirilir. */
  onDraftChanged?: (doc: GibDocument) => void;
  /** Belgesi bulunamayan bir taslak oluşmuş olabilir; liste GİB'den yenilenmeli. */
  onListOutdated?: () => void;
  /** Bu ekrana gelinen iş için taslak oluşunca bir kez çağrılır; aynı ekranda yazılan başka işler için çağrılmaz. */
  onDraftCreated?: (doc: GibDocument) => void;
  /** Nota eklenen banka bilgilerini düzenleme ekranını açar. */
  onEditBankInfo: () => void;
};

export function InvoiceDraftScreen({
  gib,
  onBack,
  prefill,
  repeatBuyer,
  edit,
  onEditDraft,
  onDraftChanged,
  onListOutdated,
  onDraftCreated,
  onEditBankInfo,
}: Props) {
  const form = useInvoiceDraftForm();
  const insets = useSafeAreaInsets();
  const keyboardInset = useKeyboardInset();
  const keyboardOpen = keyboardInset > 0;

  // Banka bilgileri ekranından dönülünce güncel hali okunur.
  const [bankInfo, setBankInfo] = useState<BankInfo>(EMPTY_BANK_INFO);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      loadBankInfo()
        .then((info) => active && setBankInfo(info))
        .catch((err) => console.warn("banka bilgileri okunamadı", err));
      return () => {
        active = false;
      };
    }, [])
  );
  const prefillApplied = useRef(false);

  // Hazır gelen bilgilerden sonra kullanıcının yazdığı bir şey varsa çıkarken sorulur.
  const contentKey = draftKey(form.getFormSnapshot());
  const [baseline, setBaseline] = useState<string | null>(null);
  /** Form uygulama tarafından doldurulunca/boşaltılınca artar; o hal başlangıç sayılır. */
  const [filled, setFilled] = useState(0);
  useEffect(() => {
    if (filled) setBaseline(contentKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filled]);

  useEffect(() => {
    if (!prefillApplied.current) {
      if (edit) {
        prefillApplied.current = true;
        form.applySnapshot(formFromDetail(edit.detail));
      } else if (prefill) {
        prefillApplied.current = true;
        form.applyPrefill(prefill);
      } else if (repeatBuyer) {
        prefillApplied.current = true;
        form.applySavedBuyer(repeatBuyer, { includeTemplate: true });
      }
      setFilled((n) => n || 1);
    }
    // Yalnızca ilk açılışta uygulanır.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [edit, prefill, repeatBuyer]);

  const {
    loading,
    stageText,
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
    buildInput: () => ({ ...form.buildCurrentInvoiceInput(), bankInfo }),
    totals: form.totals,
    edit,
    onListOutdated,
  });

  // Gönderim sürerken geri tuşu ekranı kapatmasın: sonuç görülmeden yeniden kesiliyordu.
  useEffect(() => {
    if (!loading) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (Platform.OS === "android") {
        ToastAndroid.show("Fatura GİB'e gönderiliyor, lütfen bekleyin.", ToastAndroid.SHORT);
      }
      return true;
    });
    return () => sub.remove();
  }, [loading]);

  useConfirmLeave(
    !isDraftReady && baseline !== null && contentKey !== baseline,
    "Çıkarsanız bu ekrana yazdığınız bilgiler silinir."
  );

  const { openingEttn, openEdit } = useOpenDraftEdit(gib, onEditDraft);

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

  useEffect(() => {
    if (createdDocument) onDraftChanged?.(createdDocument);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [createdDocument]);

  const reportedEttn = useRef<string | null>(null);
  // "Yeni fatura yaz" başka bir iştir, gelinen ilaçlama formuna bağlanmaz. Yalnız silinen
  // taslağın yerine aynı alıcıya yazılan fatura aynı iş sayılır.
  const job = useRef<{ buyer: string | null } | "other">({ buyer: null });
  const buyerOf = (doc: GibDocument) => `${doc.aliciVknTckn}|${doc.alici}`;
  useEffect(() => {
    if (!edit && createdDocument?.ettn && reportedEttn.current !== createdDocument.ettn) {
      reportedEttn.current = createdDocument.ettn;
      if (job.current !== "other" && job.current.buyer && job.current.buyer !== buyerOf(createdDocument)) {
        job.current = "other";
      }
      if (job.current !== "other") onDraftCreated?.(createdDocument);
    }
    // Taslak her oluştuğunda bir kez bildirilir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [createdDocument?.ettn]);

  function resetFormAfterSuccess() {
    const replacesDeleted = createdDocument?.onayDurumu === DELETED_STATUS;
    if (job.current !== "other") job.current = replacesDeleted ? { buyer: buyerOf(createdDocument!) } : "other";
    form.resetFormAfterSuccess();
    resetCreatedDraftState();
    resetPdfState();
    setFilled((n) => n + 1);
  }

  return (
    <View
      // Üst boşluk kaydırılan içeriğe değil kapsayıcıya verilir: içerik
      // kaydırılınca saat/şarj çubuğunun altına girmez (diğer ekranlarla aynı).
      // Klavye açıkken alttan onun yüksekliği kadar boşluk bırakılır; ScrollView
      // küçülünce odaklı alanı (ör. Not) kendiliğinden görünür hale kaydırır.
      style={[styles.flex, { paddingTop: insets.top, paddingBottom: keyboardInset }]}
    >
      <ScrollView
        // Alt bar inset kadar yükseldiği için son kart onun arkasında kalmasın.
        contentContainerStyle={[
          styles.container,
          // Klavye açıkken alt bar gizli; o boşluğa gerek yok.
          {
            paddingBottom: keyboardOpen
              ? 24
              : styles.container.paddingBottom + insets.bottom,
          },
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="none"
      >
        <DraftHeader
          loading={loading}
          onBack={onBack}
          editing={edit ? `${edit.detail.belgeNumarasi} · ${edit.detail.faturaTarihi}` : undefined}
        />

        <BuyerCard
          form={form}
          loading={loading}
          lookupTaxpayer={(vknTckn) => gib.lookupTaxpayer(vknTckn)}
        />
        <AddressCard form={form} />
        <LineItemsCard form={form} loading={loading} />
        <TotalsCard totals={form.totals} />
        <NoteCard form={form} bankInfo={bankInfo} onEditBankInfo={onEditBankInfo} />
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
          isUpdated={Boolean(edit)}
          onApprove={() => setApprovalVisible(true)}
          onEdit={onEditDraft && createdDocument ? () => void openEdit(createdDocument) : undefined}
          isEditOpening={Boolean(openingEttn)}
          onCancel={() => setCancelVisible(true)}
          onReset={edit ? undefined : resetFormAfterSuccess}
        />
      </ScrollView>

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

      {/* Klavye açıkken alt bar klavyenin üstüne çıkıp yazılan alanı
          kapatmasın diye gizlenir. */}
      {keyboardOpen ? null : (
        <DraftBottomBar
          totals={form.totals}
          isDraftReady={isDraftReady}
          loading={loading}
          stageText={stageText}
          isEditing={Boolean(edit)}
          isPdfBusy={isPdfBusy}
          activePdfAction={activePdfAction}
          onCreateDraft={createDraft}
          onOpenPdf={openCreatedPdf}
          onSharePdf={shareCreatedPdf}
        />
      )}
    </View>
  );
}
