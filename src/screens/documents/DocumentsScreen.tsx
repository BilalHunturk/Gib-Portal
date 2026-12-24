import React, { useEffect, useState } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SegmentedControl, spacing } from "../../ui";
import { OfferListScreen } from "../offer/OfferListScreen";
import { PlanListScreen } from "../plan/PlanListScreen";
import { FormFilter, TreatmentArchiveScreen } from "../treatment/TreatmentArchiveScreen";
import { ScreenHeader, styles } from "../treatment/common";

export type DocumentSection = "forms" | "plans" | "offers";
/** Ana sayfadan gelen istek; `key` aynı yere ikinci kez gelindiğinde de uygulanmasını sağlar. */
export type DocumentsTarget = { section: DocumentSection; filter?: FormFilter; key: number };

type Props = {
  target?: DocumentsTarget;
  onOpenPlan: (planId: string) => void;
  onOpenOffer: (offerId: string) => void;
} & Omit<React.ComponentProps<typeof TreatmentArchiveScreen>, "filter" | "onFilterChange">;

/** Belgeler sekmesi: ilaçlama formları, risk analizleri ve teklifler. */
export function DocumentsScreen({ target, onOpenPlan, onOpenOffer, ...forms }: Props) {
  const insets = useSafeAreaInsets();
  const [section, setSection] = useState<DocumentSection>(target?.section ?? "forms");
  const [filter, setFilter] = useState<FormFilter>(target?.filter ?? "all");

  useEffect(() => {
    if (!target) return;
    setSection(target.section);
    setFilter(target.filter ?? "all");
  }, [target]);

  return (
    <View style={[styles.screen, { paddingTop: insets.top + spacing.md }]}>
      <ScreenHeader title="Belgeler" />
      <View style={{ paddingHorizontal: spacing.lg }}>
        <SegmentedControl<DocumentSection>
          options={[
            { value: "forms", label: "Ek-1 Formlar" },
            { value: "plans", label: "Risk analizi" },
            { value: "offers", label: "Teklifler" },
          ]}
          value={section}
          onChange={setSection}
        />
      </View>
      {section === "forms" ? <TreatmentArchiveScreen {...forms} filter={filter} onFilterChange={setFilter} /> : null}
      {section === "plans" ? <PlanListScreen onOpenPlan={onOpenPlan} /> : null}
      {section === "offers" ? <OfferListScreen onOpenOffer={onOpenOffer} /> : null}
    </View>
  );
}
