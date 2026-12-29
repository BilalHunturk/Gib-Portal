import React, { useEffect, useState } from "react";
import { Alert, Image, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { formatTreatmentDateRange } from "../../modules/treatment/formHtml";
import { renderTreatmentFormPdf } from "../../modules/treatment/formPdf";
import { SignaturePad } from "../../modules/treatment/SignaturePad";
import { signForm } from "../../modules/treatment/signForm";
import { markFormSigned } from "../../modules/agenda/agendaDb";
import { requestBackup } from "../../modules/backup/driveBackup";
import { carriedSignature, isReadOnly } from "../../modules/treatment/formRules";
import {
  allFormNumbers,
  getFirmProfile,
  getForm,
  initTreatmentTables,
  saveForm,
} from "../../modules/treatment/treatmentDb";
import type { TreatmentForm } from "../../modules/treatment/treatment.types";
import { Button, Field, spacing, useKeyboardInset } from "../../ui";
import { openPdfFile, sharePdfFile } from "../../utils/pdfActions";
import { ScreenHeader, Section, styles } from "./common";

type Props = {
  formId: string;
  /** Formu düzenlemeye geri dön (yalnızca imzalanmadan önce). */
  onEdit: () => void;
  onCutInvoice: (formId: string) => void;
  onDone: () => void;
};

export function TreatmentSignScreen({ formId, onEdit, onCutInvoice, onDone }: Props) {
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardInset();
  const [form, setForm] = useState<TreatmentForm | null>(null);
  const [yetkiliAdi, setYetkiliAdi] = useState("");
  const [imza, setImza] = useState("");
  const [padOpen, setPadOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      await initTreatmentTables();
      const f = await getForm(formId);
      setForm(f);
      if (f && f.status === "draft") {
        const carried = carriedSignature(f, f.replacesId ? await getForm(f.replacesId) : null);
        setYetkiliAdi(carried.yetkiliAdi);
        setImza(carried.imza);
      }
    })().catch((err) => setError(String(err?.message ?? err)));
  }, [formId]);

  /** Ajandadaki ziyaret "yapıldı" olur. Ajanda yazılamazsa imzalı form etkilenmez. */
  async function afterSigned(signed: TreatmentForm) {
    setForm(signed);
    await markFormSigned(signed).catch((err) => console.warn("ajanda işaretlenemedi", err));
    requestBackup();
  }

  async function sign() {
    if (!yetkiliAdi.trim()) {
      setError("Yetkilinin adını yazın.");
      return;
    }
    if (!imza) {
      setError("Müşteri imzası gerekli.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const signed = await signForm(formId, { yetkiliAdi, musteriImzaPng: imza }, {
        getForm,
        getFirmProfile,
        allFormNumbers,
        saveForm,
        renderPdf: renderTreatmentFormPdf,
        now: () => new Date(),
      });
      await afterSigned(signed);
    } catch (err: any) {
      // İmza kaydedildiyse PDF arşivden yeniden üretilebilir.
      const current = await getForm(formId).catch(() => null);
      if (current && current.status === "signed") {
        await afterSigned(current);
        Alert.alert("PDF üretilemedi", "Form imzalı olarak kaydedildi. PDF'i arşivden tekrar oluşturabilirsiniz.");
      } else {
        setError(err?.message ?? String(err));
      }
    } finally {
      setBusy(false);
    }
  }

  async function share() {
    if (!form?.pdfPath) return;
    try {
      await sharePdfFile(form.pdfPath, "Formu paylaş");
    } catch (err: any) {
      Alert.alert("Paylaşılamadı", err?.message ?? String(err));
    }
  }

  if (!form) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top + spacing.md }]}>
        <ScreenHeader title="İmza" onBack={onDone} />
        {error ? <Text style={[styles.muted, { padding: spacing.lg }]}>{error}</Text> : null}
      </View>
    );
  }

  const signed = isReadOnly(form);
  const cancelled = form.status === "cancelled";

  return (
    <View style={[styles.screen, { paddingTop: insets.top + spacing.md, paddingBottom: keyboard }]}>
      <ScreenHeader
        title={signed ? `Form ${form.formNo}` : "Müşteri İmzası"}
        subtitle={
          cancelled
            ? "İptal edildi — yerine yeni form yazıldı"
            : signed
              ? "İmzalandı ve kaydedildi"
              : form.replacesId
                ? "Kaydedince eski form iptal olur"
                : "Kaydettikten sonra form değiştirilemez"
        }
        onBack={signed ? onDone : onEdit}
      />

      <ScrollView contentContainerStyle={[styles.content, keyboard > 0 && { paddingBottom: spacing.xl }]} keyboardShouldPersistTaps="handled">
        <Section title="Özet">
          <Text style={{ fontWeight: "800", fontSize: 16 }}>{form.musteriAdi}</Text>
          <Text style={styles.muted}>{form.uygulamaAdresi}</Text>
          <Text style={styles.muted}>
            {formatTreatmentDateRange(form.tarih, form.bitisTarihi)} · {form.baslangicSaati}–{form.bitisSaati} · {form.hedefZararli}
          </Text>
          <Text style={styles.muted}>{form.biocides.map((b) => b.ticariAd).join(", ")}</Text>
        </Section>

        {signed ? (
          <Section title="Paylaş">
            <Button title="PDF'i aç" variant="ghost" onPress={() => form.pdfPath && openPdfFile(form.pdfPath)} disabled={!form.pdfPath} />
            <Button title="Formu paylaş (WhatsApp…)" onPress={share} disabled={!form.pdfPath} />
            {form.invoiceEttn ? (
              <Text style={styles.muted}>
                {form.invoiceCancelling ? "Faturası için iptal talebi gönderildi: " : "Fatura kesildi: "}
                {form.invoiceBelgeNo || form.invoiceEttn}
              </Text>
            ) : null}
            {cancelled || (form.invoiceEttn && !form.invoiceCancelling) ? null : (
              <Button title="Fatura kes" variant="success" onPress={() => onCutInvoice(form.id)} />
            )}
          </Section>
        ) : (
          <Section title="Uygulama yapılan yerin yetkilisi" error={error}>
            <Field label="Yetkilinin adı soyadı" value={yetkiliAdi} onChangeText={setYetkiliAdi} />
            {imza ? <Image source={{ uri: imza }} style={[styles.imagePreview, { width: "100%", height: 140 }]} /> : null}
            {imza && imza === form.musteriImzaPng ? (
              <Text style={styles.muted}>Önceki formdaki imza kullanılıyor. İsterseniz yeniden imzalatın.</Text>
            ) : null}
            <Button title={imza ? "Yeniden imzalat" : "İmza al"} variant="secondary" onPress={() => setPadOpen(true)} />
          </Section>
        )}
      </ScrollView>

      {keyboard ? null : (
        <View style={[styles.bottomBar, { bottom: insets.bottom + spacing.lg }]}>
          {signed ? (
            <Button title="Bitti" variant="ghost" size="lg" onPress={onDone} flex />
          ) : (
            <>
              <Button title="Düzenle" variant="ghost" size="lg" onPress={onEdit} />
              <Button title="İmzala ve kaydet" size="lg" onPress={sign} loading={busy} disabled={busy} flex />
            </>
          )}
        </View>
      )}

      <SignaturePad
        visible={padOpen}
        title="Müşteri imzası"
        onClose={() => setPadOpen(false)}
        onSave={(dataUrl) => {
          setImza(dataUrl);
          setError("");
          setPadOpen(false);
        }}
      />
    </View>
  );
}
