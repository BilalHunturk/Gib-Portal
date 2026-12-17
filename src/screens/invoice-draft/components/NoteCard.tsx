import React from "react";
import { Pressable, Text, View } from "react-native";

import { BankInfo, bankInfoLines } from "../../../models/bankInfo";
import { Field, colors } from "../../../ui";
import type { InvoiceDraftFormController } from "../hooks/useInvoiceDraftForm";
import { styles } from "../styles";

type Props = {
  form: InvoiceDraftFormController;
  bankInfo: BankInfo;
  onEditBankInfo: () => void;
};

export function NoteCard({ form, bankInfo, onEditBankInfo }: Props) {
  const bankLines = bankInfoLines(bankInfo);

  return (
    <View style={styles.card}>
      <Field
        label="Not"
        optional
        hint={
          bankLines.length
            ? "Tutarın yazıyla gösterimi ve aşağıdaki banka bilgileri nota otomatik eklenir."
            : "Tutarın yazıyla gösterimi nota otomatik eklenir."
        }
        placeholder="Fatura açıklaması, ödeme koşulu vb."
        value={form.note}
        onChangeText={form.setNote}
        multiline
      />

      <View style={styles.bankBox}>
        <View style={styles.bankBoxHeader}>
          <Text style={styles.bankBoxTitle}>Banka bilgileri</Text>
          <Pressable onPress={onEditBankInfo} hitSlop={10} accessibilityRole="button">
            <Text style={styles.bankBoxAction}>{bankLines.length ? "Düzenle" : "Ekle"}</Text>
          </Pressable>
        </View>
        {bankLines.length ? (
          bankLines.map((line) => (
            <Text key={line} style={styles.bankBoxLine}>
              {line}
            </Text>
          ))
        ) : (
          <Text style={{ color: colors.textMuted }}>
            IBAN, hesap sahibi ve banka adı eklenirse her faturanın notunda yer alır.
          </Text>
        )}
      </View>
    </View>
  );
}
