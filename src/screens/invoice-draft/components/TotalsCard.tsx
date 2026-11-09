import React from "react";
import { Text, View } from "react-native";

import { formatMoney } from "../domain/invoiceDraftCalculations";
import type { DraftTotals } from "../types";
import { styles } from "../styles";

type Props = {
  totals: DraftTotals;
};

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={styles.summaryRow}>
      <Text style={strong ? styles.totalText : styles.summaryText}>{label}</Text>
      <Text style={strong ? styles.totalText : styles.summaryText}>{value}</Text>
    </View>
  );
}

export function TotalsCard({ totals }: Props) {
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>Toplam</Text>

      <Row label="Mal / hizmet toplamı" value={`${formatMoney(totals.araToplam)} TL`} />
      {totals.toplamIskonto > 0 ? (
        <Row label="İskonto" value={`-${formatMoney(totals.toplamIskonto)} TL`} />
      ) : null}
      {totals.toplamArtirim > 0 ? (
        <Row label="Artırım" value={`+${formatMoney(totals.toplamArtirim)} TL`} />
      ) : null}
      <Row label="Matrah" value={`${formatMoney(totals.matrah)} TL`} />
      <Row label="KDV" value={`${formatMoney(totals.kdvTutari)} TL`} />
      <View style={styles.totalDivider} />
      <Row strong label="Ödenecek tutar" value={`${formatMoney(totals.genelToplam)} TL`} />
    </View>
  );
}
