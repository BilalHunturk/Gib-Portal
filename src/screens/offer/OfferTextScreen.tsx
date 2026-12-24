import React from "react";
import { Alert, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { OfferText } from "../../modules/offer/offer.types";
import { getOfferText, initOfferTables, saveOfferText } from "../../modules/offer/offerDb";
import { DEFAULT_OFFER_TEXT } from "../../modules/offer/offerRules";
import { Button, Field, spacing, useKeyboardInset } from "../../ui";
import { ScreenHeader, styles } from "../treatment/common";
import { useEditedCopy } from "../useEditedCopy";

const readText = () => initOfferTables().then(getOfferText);

/** Her teklifte aynı kalan metin; bir kez yazılır. */
export function OfferTextScreen({ onBack }: { onBack: () => void }) {
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardInset();
  const { value: text, setValue: setText, ready, toSave } = useEditedCopy<OfferText>(DEFAULT_OFFER_TEXT, readText);

  const set = (key: keyof OfferText) => (value: string) => setText((t) => ({ ...t, [key]: value }));

  async function save() {
    try {
      await saveOfferText(await toSave());
      onBack();
    } catch (err: any) {
      Alert.alert("Kaydedilemedi", err?.message ?? String(err));
    }
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top + spacing.md }]}>
      <ScreenHeader title="Teklif metni" subtitle="Bütün yeni tekliflerde kullanılır" onBack={onBack} />
      {ready ? (
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: spacing.xl + insets.bottom + keyboard }]}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.card}>
            <Field label="Giriş" value={text.giris} onChangeText={set("giris")} multiline />
            <Field label="Fiyata dahil olanlar" hint="Her satır bir madde olur." value={text.dahil} onChangeText={set("dahil")} multiline />
            <Field label="Şartlar" hint="Her satır bir madde olur. Geçerlilik tarihi sona kendiliğinden eklenir." value={text.sartlar} onChangeText={set("sartlar")} multiline />
          </View>
          <Text style={styles.muted}>Önceki teklifler kendi metinleriyle kalır.</Text>
          <Button title="Kaydet" onPress={save} />
          <Button title="Hazır metne dön" variant="ghost" onPress={() => setText(DEFAULT_OFFER_TEXT)} />
        </ScrollView>
      ) : null}
    </View>
  );
}
