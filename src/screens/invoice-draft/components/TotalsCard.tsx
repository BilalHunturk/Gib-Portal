import React from "react";
import { Text, View } from "react-native";

import { formatMoney } from "../domain/invoiceDraftCalculations";
import type { DraftTotals } from "../types";
import { styles } from "../styles";

type Props = {
  totals: DraftTotals;
};

export function TotalsCard({ totals }: Props) {
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>Fatura Toplamı</Text>

      <Text style={styles.summaryText}>
        Mal/Hizmet Toplamı: {formatMoney(totals.araToplam)} TL
      </Text>
      {totals.toplamIskonto > 0 ? (
        <Text style={styles.summaryText}>
          Toplam İskonto: -{formatMoney(totals.toplamIskonto)} TL
        </Text>
      ) : null}
      {totals.toplamArtirim > 0 ? (
        <Text style={styles.summaryText}>
          Toplam Artırım: +{formatMoney(totals.toplamArtirim)} TL
        </Text>
      ) : null}
      <Text style={styles.summaryText}>Matrah: {formatMoney(totals.matrah)} TL</Text>
      <Text style={styles.summaryText}>KDV Toplamı: {formatMoney(totals.kdvTutari)} TL</Text>
      <Text style={styles.totalText}>Ödenecek Tutar: {formatMoney(totals.genelToplam)} TL</Text>
    </View>
  );
}
