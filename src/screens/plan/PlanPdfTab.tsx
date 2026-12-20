import * as Crypto from "expo-crypto";
import React, { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { PlacementPlan, PlanPdf, PlanPdfKind } from "../../modules/plan/plan.types";
import { contentKey, nextReviewDate, toIsoDate, validYetkili } from "../../modules/plan/planDocument";
import { canPrintPlan } from "../../modules/plan/planHtml";
import { createPlanPdf, planPdfUri, prepareBelge } from "../../modules/plan/planPdf";
import { missingItems, updateRisk } from "../../modules/plan/planRisk";
import { SignaturePad } from "../../modules/treatment/SignaturePad";
import { formatTrDate } from "../../modules/treatment/formHtml";
import { getFirmProfile, initTreatmentTables } from "../../modules/treatment/treatmentDb";
import type { FirmProfile } from "../../modules/treatment/treatment.types";
import { Button, Field, colors, spacing, useKeyboardInset } from "../../ui";
import { openPdfFile, sharePdfFile } from "../../utils/pdfActions";
import { Section, styles as common } from "../treatment/common";
import { DateField } from "./DateField";

type Props = {
  plan: PlacementPlan;
  /** Değişikliği kaydeder ve diske yazılınca güncel planı döner. */
  onSave: (change: (plan: PlacementPlan) => PlacementPlan) => Promise<PlacementPlan>;
  onGoToRisk: () => void;
};

const KIND_LABEL: Record<PlanPdfKind, string> = { tam: "Risk analizi ve kroki", kroki: "Yalnızca kroki" };

/** Belge bilgileri, işletme imzası, PDF üretimi ve eski PDF'ler. */
export function PlanPdfTab({ plan, onSave, onGoToRisk }: Props) {
  const keyboard = useKeyboardInset();
  const [firm, setFirm] = useState<FirmProfile | null>(null);
  const [busy, setBusy] = useState<PlanPdfKind | null>(null);
  const [padOpen, setPadOpen] = useState(false);
  const [yetkiliAdi, setYetkiliAdi] = useState(plan.yetkili?.ad ?? "");

  useEffect(() => {
    initTreatmentTables()
      .then(getFirmProfile)
      .then(setFirm, (err) => Alert.alert("Firma bilgisi okunamadı", String(err?.message ?? err)));
  }, []);

  function save(change: (plan: PlacementPlan) => PlacementPlan) {
    onSave(change).catch(() => undefined); // Hata üstteki satırda gösterilir.
  }

  async function run(action: () => Promise<void>, title: string) {
    try {
      await action();
    } catch (err: any) {
      Alert.alert(title, err?.message ?? String(err));
    }
  }

  const open = (pdf: PlanPdf) => run(() => openPdfFile(planPdfUri(plan.id, pdf)), "PDF açılamadı");
  const share = (pdf: PlanPdf) => run(() => sharePdfFile(planPdfUri(plan.id, pdf), "Belgeyi paylaş"), "Paylaşılamadı");

  function request(kind: PlanPdfKind) {
    if (!canPrintPlan(plan)) {
      Alert.alert("Kroki boş", "Önce Kroki sekmesinde yeri çizin.");
      return;
    }
    const missing = kind === "tam" ? missingItems(plan) : [];
    if (missing.length) {
      const shown = missing.slice(0, 8).map((m) => `• ${m}`);
      if (missing.length > 8) shown.push(`• ve ${missing.length - 8} eksik daha`);
      Alert.alert("Risk tablosunda eksik var", shown.join("\n"), [
        { text: "Kapat", style: "cancel" },
        { text: "Yalnızca kroki", onPress: () => create("kroki") },
        { text: "Eksikleri tamamla", onPress: onGoToRisk },
      ]);
      return;
    }
    create(kind);
  }

  async function create(kind: PlanPdfKind) {
    if (busy || !firm) return;
    setBusy(kind);
    try {
      const now = new Date();
      // Numara PDF'ten önce kaydedilir; üretim yarıda kalırsa yenisi harcanmaz.
      const { belge } = await prepareBelge(plan, now);
      const saved = await onSave((p) => ({ ...p, belge }));
      const pdf = await createPlanPdf(saved, firm, kind, Crypto.randomUUID(), now);
      await onSave((p) => ({ ...p, pdfs: [...(p.pdfs ?? []).filter((x) => x.id !== pdf.id), pdf] }));
      Alert.alert("PDF hazır", `${KIND_LABEL[kind]} · ${belge?.no}`, [
        { text: "Kapat", style: "cancel" },
        { text: "Aç", onPress: () => open(pdf) },
        { text: "Paylaş", onPress: () => share(pdf) },
      ]);
    } catch (err: any) {
      Alert.alert("PDF oluşturulamadı", `${err?.message ?? err}\nPlanınız kayıtlı, yeniden deneyebilirsiniz.`);
    } finally {
      setBusy(null);
    }
  }

  if (!firm) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  const today = toIsoDate(new Date());
  const signed = validYetkili(plan);
  const pdfs = [...(plan.pdfs ?? [])].reverse();
  const preparer = plan.hazirlayan ?? firm.ekipSorumlusu;
  const ownSignature = (preparer.trim() || firm.ekipSorumlusu) === firm.ekipSorumlusu;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: spacing.xl + keyboard }]}
        keyboardShouldPersistTaps="handled"
      >
        <Section title="PDF oluştur">
          <Button title="Risk analizi ve kroki" onPress={() => request("tam")} loading={busy === "tam"} disabled={busy !== null} />
          <Button
            title="Yalnızca kroki"
            variant="secondary"
            onPress={() => request("kroki")}
            loading={busy === "kroki"}
            disabled={busy !== null}
          />
        </Section>

        {pdfs.length ? (
          <Section title="Oluşturulan PDF'ler">
            {pdfs.map((pdf) => (
              <View key={pdf.id} style={styles.pdf}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.pdfTitle}>{KIND_LABEL[pdf.kind]}</Text>
                  <Text style={common.muted}>{formatTrDate(pdf.tarih)}{pdf.imzali ? " · imzalı" : ""}</Text>
                </View>
                <Pressable onPress={() => open(pdf)} hitSlop={10} accessibilityRole="button">
                  <Text style={styles.link}>Aç</Text>
                </Pressable>
                <Pressable onPress={() => share(pdf)} hitSlop={10} accessibilityRole="button">
                  <Text style={styles.link}>Paylaş</Text>
                </Pressable>
              </View>
            ))}
          </Section>
        ) : null}

        <Section title="Belge bilgileri">
          <Text style={common.muted}>
            {plan.belge
              ? `${plan.belge.no} · ${formatTrDate(plan.belge.tarih)}${plan.belge.yenileme ? ` · yenileme ${formatTrDate(plan.belge.yenileme)}` : ""}`
              : "Belge numarası ilk PDF'te verilir."}
          </Text>
          <Field
            label="Hazırlayan"
            value={preparer}
            onChangeText={(hazirlayan) => save((p) => ({ ...p, hazirlayan }))}
            hint={
              ownSignature
                ? firm.ekipSorumlusuImzaPng
                  ? "Firma ayarlarındaki imza basılır."
                  : "Firma ayarlarında kayıtlı imza yok; imza yeri boş kalır."
                : "Kayıtlı imza ekip sorumlusuna ait olduğu için imza yeri boş kalır."
            }
          />
          <DateField
            label="Sonraki gözden geçirme"
            value={nextReviewDate(plan, today)}
            onChange={(sonrakiGozden) => save((p) => updateRisk(p, { sonrakiGozden }))}
          />
        </Section>

        <Section title="İşletme yetkilisi (isteğe bağlı)">
          <Field label="Adı soyadı" value={yetkiliAdi} onChangeText={setYetkiliAdi} />
          {signed ? (
            <>
              <Image source={{ uri: signed.imzaPng }} style={[common.imagePreview, styles.signature]} />
              <Text style={common.muted}>{signed.ad} imzaladı. Belge değişirse yeniden imza gerekir.</Text>
            </>
          ) : plan.yetkili ? (
            <Text style={styles.warning}>İmzadan sonra belge değişti. Eski imza yeni PDF'e basılmaz.</Text>
          ) : (
            <Text style={common.muted}>İmza alınmazsa PDF'te yeri boş kalır, elle imzalanabilir.</Text>
          )}
          <Button
            title={plan.yetkili ? "Yeniden imzalat" : "İmza al"}
            variant="secondary"
            onPress={() => setPadOpen(true)}
            disabled={!yetkiliAdi.trim()}
          />
        </Section>
      </ScrollView>

      <SignaturePad
        visible={padOpen}
        title="İşletme yetkilisinin imzası"
        onClose={() => setPadOpen(false)}
        onSave={(imzaPng) => {
          setPadOpen(false);
          const ad = yetkiliAdi.trim();
          save((p) => ({ ...p, yetkili: { ad, imzaPng, key: contentKey(p) } }));
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: "center", justifyContent: "center" },
  content: { padding: spacing.lg, paddingTop: spacing.sm, gap: spacing.md },
  pdf: { flexDirection: "row", alignItems: "center", gap: spacing.lg },
  pdfTitle: { fontWeight: "700", color: colors.text },
  link: { color: colors.primary, fontWeight: "700", paddingVertical: spacing.sm },
  signature: { width: "100%", height: 110 },
  warning: { color: colors.danger, fontWeight: "600" },
});
