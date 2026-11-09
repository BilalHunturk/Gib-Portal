import React from "react";
import { Text, View } from "react-native";

import { Disclosure, Field } from "../../../ui";
import type { InvoiceDraftFormController } from "../hooks/useInvoiceDraftForm";
import { styles } from "../styles";

type Props = {
  form: InvoiceDraftFormController;
};

export function AddressCard({ form }: Props) {
  const errors = form.fieldErrors;
  const detailSummary = [form.binaNo && `No ${form.binaNo}`, form.kapiNo && `Kapı ${form.kapiNo}`, form.postaKodu]
    .filter(Boolean)
    .join(" · ");

  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>Adres</Text>

      <Field
        label="Cadde / sokak ve numara"
        value={form.adres}
        onChangeText={form.setAdres}
        error={errors.adres}
        multiline
      />

      <View style={styles.lineInputRow}>
        <Field
          label="Mahalle / ilçe"
          value={form.mahalleSemtIlce}
          onChangeText={form.setMahalleSemtIlce}
          error={errors.mahalleSemtIlce}
          containerStyle={styles.lineInput}
        />
        <Field
          label="Şehir"
          value={form.sehir}
          onChangeText={form.setSehir}
          error={errors.sehir}
          containerStyle={styles.lineInput}
        />
      </View>

      <Disclosure
        title="Detaylı adres"
        summary={detailSummary || "Bina, kapı no, posta kodu, ülke"}
        open={form.showDetailedAddress}
        onToggle={() => form.setShowDetailedAddress((value) => !value)}
      >
        <Field label="Bina adı" optional value={form.binaAdi} onChangeText={form.setBinaAdi} />

        <View style={styles.lineInputRow}>
          <Field
            label="Bina no"
            optional
            value={form.binaNo}
            onChangeText={form.setBinaNo}
            containerStyle={styles.lineInput}
          />
          <Field
            label="Kapı no"
            optional
            value={form.kapiNo}
            onChangeText={form.setKapiNo}
            containerStyle={styles.lineInput}
          />
        </View>

        <Field
          label="Kasaba / köy"
          optional
          value={form.kasabaKoy}
          onChangeText={form.setKasabaKoy}
        />

        <View style={styles.lineInputRow}>
          <Field
            label="Posta kodu"
            optional
            value={form.postaKodu}
            onChangeText={form.setPostaKodu}
            keyboardType="number-pad"
            containerStyle={styles.lineInput}
          />
          <Field
            label="Ülke"
            value={form.ulke}
            onChangeText={form.setUlke}
            containerStyle={styles.lineInput}
          />
        </View>
      </Disclosure>
    </View>
  );
}
