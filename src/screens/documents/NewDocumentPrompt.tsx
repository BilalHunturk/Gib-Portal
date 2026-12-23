import React, { useEffect, useState } from "react";
import { Alert } from "react-native";

import { knownCustomers } from "../../modules/customers/knownCustomers";
import { startOffer } from "../../modules/offer/newOffer";
import { startPlan } from "../../modules/plan/newPlan";
import { TextPromptModal } from "../plan/TextPromptModal";

export type NewDocumentKind = "plan" | "offer";

type Props = {
  /** null iken kapalı. */
  kind: NewDocumentKind | null;
  onClose: () => void;
  onOpenPlan?: (planId: string) => void;
  onOpenOffer?: (offerId: string) => void;
};

/** Müşteriyi sorup yeni risk analizi ya da teklif açar. */
export function NewDocumentPrompt({ kind, onClose, onOpenPlan, onOpenOffer }: Props) {
  const [customers, setCustomers] = useState<string[]>([]);

  useEffect(() => {
    if (kind) knownCustomers().then(setCustomers, () => setCustomers([]));
  }, [kind]);

  async function create(musteriAdi: string) {
    onClose();
    try {
      if (kind === "plan") onOpenPlan?.((await startPlan(musteriAdi)).id);
      else onOpenOffer?.((await startOffer(musteriAdi)).id);
    } catch (err: any) {
      Alert.alert(kind === "plan" ? "Risk analizi oluşturulamadı" : "Teklif oluşturulamadı", err?.message ?? String(err));
    }
  }

  return (
    <TextPromptModal
      visible={kind !== null}
      title="Hangi müşteri için?"
      placeholder="Müşteri adı"
      confirmTitle={kind === "plan" ? "Çizime başla" : "Teklifi hazırla"}
      suggestions={customers}
      filterSuggestions
      onClose={onClose}
      onSubmit={create}
    />
  );
}
