import React from "react";
import { View } from "react-native";

import { Field } from "../../../ui";
import type { InvoiceDraftFormController } from "../hooks/useInvoiceDraftForm";
import { styles } from "../styles";

type Props = {
  form: InvoiceDraftFormController;
};

export function NoteCard({ form }: Props) {
  return (
    <View style={styles.card}>
      <Field
        label="Not"
        optional
        hint="Tutarın yazıyla gösterimi nota otomatik eklenir."
        placeholder="Fatura açıklaması, ödeme koşulu vb."
        value={form.note}
        onChangeText={form.setNote}
        multiline
      />
    </View>
  );
}
