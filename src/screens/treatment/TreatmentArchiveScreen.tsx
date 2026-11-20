import { useFocusEffect } from "@react-navigation/native";
import * as Crypto from "expo-crypto";
import React, { useCallback, useMemo, useState } from "react";
import { Alert, FlatList, Pressable, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { formatTrDate } from "../../modules/treatment/formHtml";
import { ensureFormPdf } from "../../modules/treatment/formPdf";
import { cancelAndReplace } from "../../modules/treatment/formRules";
import { matchesFormQuery, sortForms } from "../../modules/treatment/formSearch";
import { getFirmProfile, getForm, initTreatmentTables, listForms, saveForm } from "../../modules/treatment/treatmentDb";
import type { TreatmentForm } from "../../modules/treatment/treatment.types";
import { Badge, Button, colors, spacing } from "../../ui";
import { openPdfFile, sharePdfFile } from "../../utils/pdfActions";
import { ScreenHeader, styles } from "./common";

type Props = {
  onBack: () => void;
  onNewForm: () => void;
  onEditDraft: (formId: string) => void;
  onOpenSigned: (formId: string) => void;
  onCutInvoice: (formId: string) => void;
  onOpenProfile: () => void;
};

function statusBadge(form: TreatmentForm) {
  if (form.status === "draft") return <Badge label="Taslak" tone="warning" />;
  if (form.status === "cancelled") return <Badge label="İptal edildi" tone="danger" />;
  return <Badge label={form.invoiceEttn ? "İmzalı · Faturalı" : "İmzalı"} tone="success" />;
}

export function TreatmentArchiveScreen({ onBack, onNewForm, onEditDraft, onOpenSigned, onCutInvoice, onOpenProfile }: Props) {
  const insets = useSafeAreaInsets();
  const [forms, setForms] = useState<TreatmentForm[]>([]);
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    await initTreatmentTables();
    setForms(await listForms());
  }, []);

  // Başka ekrandan dönünce (imza, fatura) liste tazelensin.
  useFocusEffect(
    useCallback(() => {
      load().catch((err) => Alert.alert("Hata", String(err?.message ?? err)));
    }, [load])
  );

  const visible = useMemo(() => sortForms(forms.filter((f) => matchesFormQuery(f, query))), [forms, query]);

  async function withPdf(listed: TreatmentForm, action: (path: string) => Promise<void>) {
    setBusyId(listed.id);
    try {
      // Liste görselsiz gelir; PDF ve kayıt için formun tamamı okunur.
      const form = await getForm(listed.id);
      if (!form) throw new Error("Form bulunamadı");
      const profile = await getFirmProfile();
      if (!profile && !form.firmSnapshot) throw new Error("Firma bilgileri bulunamadı");
      const path = await ensureFormPdf(form, (form.firmSnapshot ?? profile)!);
      if (path !== form.pdfPath) {
        await saveForm({ ...form, pdfPath: path });
        await load();
      }
      await action(path);
    } catch (err: any) {
      Alert.alert("PDF hazırlanamadı", err?.message ?? String(err));
    } finally {
      setBusyId(null);
    }
  }

  function confirmCorrection(listed: TreatmentForm) {
    const invoiceNote = listed.invoiceEttn
      ? ` Kesilmiş fatura (${listed.invoiceBelgeNo || "bağlı fatura"}) yeni forma taşınır; yeniden fatura kesmeyin.`
      : "";
    Alert.alert(
      "Formu düzelt",
      `${listed.formNo} iptal edilmiş olarak arşivde kalacak ve bilgileriyle yeni bir taslak açılacak. Yeni form müşteriye tekrar imzalatılmalı.${invoiceNote}`,
      [
        { text: "Vazgeç", style: "cancel" },
        {
          text: "Düzelt",
          onPress: async () => {
            try {
              const form = await getForm(listed.id);
              if (!form) throw new Error("Form bulunamadı");
              const { cancelled, replacement } = cancelAndReplace(form, Crypto.randomUUID(), new Date());
              await saveForm(replacement);
              await saveForm(cancelled);
              onEditDraft(replacement.id);
            } catch (err: any) {
              Alert.alert("Düzeltilemedi", err?.message ?? String(err));
            }
          },
        },
      ]
    );
  }

  function renderItem({ item }: { item: TreatmentForm }) {
    const busy = busyId === item.id;
    return (
      <Pressable
        style={[styles.card, { gap: spacing.sm }]}
        onPress={() => (item.status === "draft" ? onEditDraft(item.id) : onOpenSigned(item.id))}
      >
        <View style={[styles.row, { justifyContent: "space-between" }]}>
          <Text style={styles.muted}>
            {item.formNo ?? "Taslak"} · {formatTrDate(item.tarih)}
          </Text>
          {statusBadge(item)}
        </View>
        <Text style={{ fontSize: 16, fontWeight: "800", color: colors.text }} numberOfLines={2}>
          {item.musteriAdi || "Müşteri seçilmedi"}
        </Text>
        {item.uygulamaAdresi ? <Text style={styles.muted} numberOfLines={1}>{item.uygulamaAdresi}</Text> : null}
        {item.status === "cancelled" && item.replacedById ? (
          <Text style={styles.muted}>Yerine yeni form yazıldı.</Text>
        ) : null}

        {item.status === "signed" ? (
          <View style={styles.row}>
            <Button title="PDF" size="sm" variant="ghost" onPress={() => withPdf(item, openPdfFile)} loading={busy} disabled={busy} flex />
            <Button
              title="Paylaş"
              size="sm"
              variant="ghost"
              onPress={() => withPdf(item, (p) => sharePdfFile(p, "Formu paylaş"))}
              disabled={busy}
              flex
            />
            {item.invoiceEttn ? null : (
              <Button title="Fatura kes" size="sm" variant="successOutline" onPress={() => onCutInvoice(item.id)} disabled={busy} flex />
            )}
            <Button title="Düzelt" size="sm" variant="danger" onPress={() => confirmCorrection(item)} disabled={busy} />
          </View>
        ) : null}
      </Pressable>
    );
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top + spacing.md }]}>
      <ScreenHeader
        title="İlaçlama Formları"
        subtitle={`${forms.length} form`}
        onBack={onBack}
        right={
          <Pressable onPress={onOpenProfile} hitSlop={12}>
            <Text style={{ color: colors.primary, fontWeight: "700" }}>Firma ayarları</Text>
          </Pressable>
        }
      />

      <FlatList
        data={visible}
        keyExtractor={(f) => f.id}
        renderItem={renderItem}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <TextInput
            style={styles.input}
            placeholder="Müşteri, VKN, form no veya tarih ara"
            placeholderTextColor={colors.textSubtle}
            value={query}
            onChangeText={setQuery}
            autoCorrect={false}
          />
        }
        ListEmptyComponent={
          <Text style={[styles.muted, { textAlign: "center", marginTop: spacing.xl }]}>
            {forms.length ? "Aramaya uyan form yok." : "Henüz form yok. İlk ilaçlama formunu oluşturun."}
          </Text>
        }
      />

      <View style={[styles.bottomBar, { bottom: insets.bottom + spacing.lg }]}>
        <Button title="+ Yeni ilaçlama formu" onPress={onNewForm} flex />
      </View>
    </View>
  );
}
