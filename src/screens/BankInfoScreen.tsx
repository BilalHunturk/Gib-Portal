import React, { useState } from "react";
import { Alert, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  BankInfo,
  EMPTY_BANK_INFO,
  bankInfoLines,
  formatIban,
  hasBankInfo,
  validateIban,
} from "../models/bankInfo";
import { loadBankInfo, saveBankInfo } from "../modules/bankInfo/bankInfoStore";
import { Button, Field, colors, spacing, useKeyboardInset } from "../ui";
import { ScreenHeader, styles } from "./treatment/common";
import { useEditedCopy } from "./useEditedCopy";

type Props = { onBack: () => void };

/** `hasSaved`: "Sil" yalnızca kayıtlı bir bilgi varken gösterilir. */
type Form = BankInfo & { hasSaved: boolean };
const EMPTY_FORM: Form = { ...EMPTY_BANK_INFO, hasSaved: false };

async function readForm(): Promise<Form> {
  const saved = await loadBankInfo();
  return { ...saved, iban: formatIban(saved.iban), hasSaved: hasBankInfo(saved) };
}

/** Her faturanın notuna eklenecek banka bilgilerinin girildiği ekran. */
export function BankInfoScreen({ onBack }: Props) {
  const insets = useSafeAreaInsets();
  const keyboardInset = useKeyboardInset();
  const { value, setValue: setInfo, ready: loaded, toSave } = useEditedCopy<Form>(EMPTY_FORM, readForm);
  const { hasSaved, ...info } = value;
  const [saving, setSaving] = useState(false);
  const [ibanError, setIbanError] = useState("");

  const set = (key: keyof BankInfo) => (value: string) => {
    setInfo((prev) => ({ ...prev, [key]: value }));
    if (key === "iban") setIbanError("");
  };

  async function handleSave() {
    const error = validateIban(info.iban);
    if (error) {
      setIbanError(error);
      return;
    }
    setSaving(true);
    try {
      const { hasSaved: _, ...next } = await toSave();
      await saveBankInfo(next);
      onBack();
    } catch (err: any) {
      Alert.alert("Kaydedilemedi", String(err?.message ?? err));
    } finally {
      setSaving(false);
    }
  }

  function handleClear() {
    Alert.alert(
      "Banka bilgileri silinsin mi?",
      "Bundan sonraki faturaların notuna banka bilgisi eklenmez.",
      [
        { text: "Vazgeç", style: "cancel" },
        {
          text: "Sil",
          style: "destructive",
          onPress: async () => {
            try {
              await saveBankInfo(EMPTY_BANK_INFO);
              onBack();
            } catch (err: any) {
              Alert.alert("Silinemedi", String(err?.message ?? err));
            }
          },
        },
      ]
    );
  }

  const preview = bankInfoLines(info);

  return (
    <View
      style={[
        styles.screen,
        { paddingTop: insets.top + spacing.md, paddingBottom: keyboardInset },
      ]}
    >
      <ScreenHeader
        title="Banka Bilgileri"
        subtitle="Her faturanın notuna eklenir"
        onBack={onBack}
      />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: (keyboardInset ? 24 : 120) + insets.bottom }]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.card}>
          <Field
            label="IBAN"
            value={info.iban}
            onChangeText={set("iban")}
            onBlur={() => setInfo((prev) => ({ ...prev, iban: formatIban(prev.iban) }))}
            placeholder="TR00 0000 0000 0000 0000 0000 00"
            autoCapitalize="characters"
            autoCorrect={false}
            error={ibanError}
            editable={loaded}
          />
          <Field
            label="Hesap sahibinin adı"
            value={info.hesapSahibi}
            onChangeText={set("hesapSahibi")}
            placeholder="Ör. Ad SOYAD"
            autoCapitalize="words"
            editable={loaded}
          />
          <Field
            label="Banka adı"
            value={info.banka}
            onChangeText={set("banka")}
            placeholder="Ör. Ziraat Bankası"
            autoCapitalize="words"
            editable={loaded}
          />
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Faturada görünüşü</Text>
          <Text style={{ color: colors.textMuted }}>
            Tutarın yazıyla gösteriminin hemen altına, sırasıyla:
          </Text>
          <View style={{ gap: 2 }}>
            <Text style={{ color: colors.textMuted }}>Yalnız;…türklirası</Text>
            {preview.length ? (
              preview.map((line) => (
                <Text key={line} style={{ color: colors.text, fontWeight: "700" }}>
                  {line}
                </Text>
              ))
            ) : (
              <Text style={{ color: colors.textMuted, fontStyle: "italic" }}>
                (banka bilgisi eklenmez)
              </Text>
            )}
          </View>
        </View>

        <Button title="Kaydet" onPress={handleSave} loading={saving} disabled={!loaded} />
        {hasSaved ? (
          <Button title="Banka bilgilerini sil" variant="danger" onPress={handleClear} disabled={saving} />
        ) : null}
      </ScrollView>
    </View>
  );
}
