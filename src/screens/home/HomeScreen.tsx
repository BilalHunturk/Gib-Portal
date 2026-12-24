import { useFocusEffect } from "@react-navigation/native";
import dayjs from "dayjs";
import React, { useCallback, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { Visit } from "../../modules/agenda/agenda.types";
import { loadVisits } from "../../modules/agenda/agendaDb";
import { dayVisits, leftovers } from "../../modules/agenda/agendaRules";
import { requestBackup } from "../../modules/backup/driveBackup";
import { HomeSummary, UNINVOICED_DAYS, homeSummary } from "../../modules/home/homeSummary";
import { formatTreatmentDateRange } from "../../modules/treatment/formHtml";
import { isProfileComplete } from "../../modules/treatment/formRules";
import { getFirmProfile, initTreatmentTables, listForms } from "../../modules/treatment/treatmentDb";
import type { TreatmentForm } from "../../modules/treatment/treatment.types";
import { MenuButton } from "../../navigation/MenuButton";
import { Button, EnvBadge, colors, spacing, touchTarget } from "../../ui";
import { NewDocumentKind, NewDocumentPrompt } from "../documents/NewDocumentPrompt";
import type { FormFilter } from "../treatment/TreatmentArchiveScreen";
import { statusBadge } from "../treatment/TreatmentArchiveScreen";
import { Section, styles as common } from "../treatment/common";

type Props = {
  onNewForm: () => void;
  onNewInvoice: () => void;
  onOpenForm: (form: TreatmentForm) => void;
  onOpenForms: (filter: FormFilter) => void;
  onOpenPlan: (planId: string) => void;
  onOpenOffer: (offerId: string) => void;
  onOpenProfile: () => void;
  onOpenAgenda: () => void;
};

type Loaded = HomeSummary & { firmaAdi: string; complete: boolean; visits: Visit[]; missed: number };

/** Açılış ekranı: yeni iş düğmeleri, bekleyen işler ve son ilaçlamalar. */
export function HomeScreen({ onNewForm, onNewInvoice, onOpenForm, onOpenForms, onOpenPlan, onOpenOffer, onOpenProfile, onOpenAgenda }: Props) {
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<Loaded | null>(null);
  const [creating, setCreating] = useState<NewDocumentKind | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      (async () => {
        await initTreatmentTables();
        const [forms, profile, visits] = await Promise.all([listForms(), getFirmProfile(), loadVisits()]);
        if (!active) return;
        const today = dayjs().format("YYYY-MM-DD");
        setData({
          ...homeSummary(forms, today),
          visits: dayVisits(visits, today),
          missed: leftovers(visits, today).length,
          firmaAdi: profile.firmaAdi.trim(),
          complete: isProfileComplete(profile),
        });
      })().catch((err) => Alert.alert("Kayıtlar okunamadı", String(err?.message ?? err)));
      requestBackup(); // form, teklif ya da ayardan dönüşte de buradan geçilir
      return () => {
        active = false;
      };
    }, [])
  );

  return (
    <View style={[common.screen, { paddingTop: insets.top + spacing.sm }]}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <View style={styles.titleRow}>
            <Text style={styles.title}>İlaçlama Defteri</Text>
            <EnvBadge style={{ alignSelf: "center" }} />
          </View>
          {data?.firmaAdi ? (
            <Text style={common.muted} numberOfLines={1}>
              {data.firmaAdi}
            </Text>
          ) : null}
        </View>
        <MenuButton />
      </View>

      <ScrollView contentContainerStyle={[common.content, { paddingBottom: spacing.xl }]}>
        {data && !data.complete ? (
          <Section title="Firma bilgileriniz eksik">
            <Text style={common.muted}>İlaçlama formunu imzalatmak için firma adı, adres, mesul müdür ve izin bilgileri gerekir.</Text>
            <Button title="Tamamla" size="sm" onPress={onOpenProfile} />
          </Section>
        ) : null}

        <Button title="+ İlaçlama formu" onPress={onNewForm} />
        <View style={common.row}>
          <Quick title="+ Risk analizi" onPress={() => setCreating("plan")} />
          <Quick title="+ Teklif" onPress={() => setCreating("offer")} />
          <Quick title="+ Fatura" onPress={onNewInvoice} />
        </View>

        <Section title="Bugün gidilecekler">
          {data && !data.visits.length ? <Text style={common.muted}>Bugüne yazılmış firma yok.</Text> : null}
          {data?.visits.map((v) => (
            <Pressable key={v.id} style={styles.line} onPress={onOpenAgenda} accessibilityRole="button">
              <Text style={[styles.lineTitle, { flex: 1 }, v.durum === "yapildi" && styles.lineDone]} numberOfLines={1}>
                {v.durum === "yapildi" ? `✓ ${v.ad}` : v.ad}
              </Text>
              {v.saat ? <Text style={common.muted}>{v.saat}</Text> : null}
            </Pressable>
          ))}
          {data?.missed ? <Waiting label="Önceki günlerden kalan" count={data.missed} onPress={onOpenAgenda} /> : null}
          <Button title="Ajandayı aç" variant="secondary" size="sm" onPress={onOpenAgenda} />
        </Section>

        <Section title="Bekleyen işler">
          {data && !data.unsigned && !data.uninvoiced ? <Text style={common.muted}>Bekleyen iş yok.</Text> : null}
          {data?.unsigned ? (
            <Waiting label="İmzalanmamış form" count={data.unsigned} onPress={() => onOpenForms("unsigned")} />
          ) : null}
          {data?.uninvoiced ? (
            <Waiting
              label="Faturası kesilmemiş form"
              hint={`Son ${UNINVOICED_DAYS} gün`}
              count={data.uninvoiced}
              onPress={() => onOpenForms("uninvoiced")}
            />
          ) : null}
        </Section>

        <Section title="Son ilaçlamalar">
          {data && !data.recent.length ? <Text style={common.muted}>Henüz form yok. İlk ilaçlama formunu oluşturun.</Text> : null}
          {data?.recent.map((form) => (
            <Pressable key={form.id} style={styles.line} onPress={() => onOpenForm(form)} accessibilityRole="button">
              <View style={{ flex: 1 }}>
                <Text style={styles.lineTitle} numberOfLines={1}>
                  {form.musteriAdi || "Müşteri seçilmedi"}
                </Text>
                <Text style={common.muted}>{formatTreatmentDateRange(form.tarih, form.bitisTarihi)}</Text>
              </View>
              <View style={{ alignSelf: "center" }}>{statusBadge(form)}</View>
            </Pressable>
          ))}
        </Section>
      </ScrollView>

      <NewDocumentPrompt kind={creating} onClose={() => setCreating(null)} onOpenPlan={onOpenPlan} onOpenOffer={onOpenOffer} />
    </View>
  );
}

/** Dar ekranda üçü yan yana sığsın diye iç boşluğu küçük düğme. */
function Quick({ title, onPress }: { title: string; onPress: () => void }) {
  return <Button title={title} variant="secondary" size="sm" onPress={onPress} flex style={styles.quick} />;
}

function Waiting({ label, hint, count, onPress }: { label: string; hint?: string; count: number; onPress: () => void }) {
  return (
    <Pressable style={styles.line} onPress={onPress} accessibilityRole="button">
      <View style={{ flex: 1 }}>
        <Text style={styles.lineTitle}>{label}</Text>
        {hint ? <Text style={common.muted}>{hint}</Text> : null}
      </View>
      <View style={styles.count}>
        <Text style={styles.countText}>{count}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: spacing.lg, paddingBottom: spacing.xs, gap: spacing.sm },
  titleRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: spacing.sm },
  title: { fontSize: 26, fontWeight: "800", color: colors.text },
  quick: { paddingHorizontal: spacing.xs, minHeight: touchTarget },
  line: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: touchTarget },
  lineTitle: { fontSize: 15, fontWeight: "700", color: colors.text },
  lineDone: { textDecorationLine: "line-through", color: colors.textMuted },
  count: { minWidth: 32, height: 32, borderRadius: 16, paddingHorizontal: spacing.sm, alignItems: "center", justifyContent: "center", backgroundColor: colors.warningSoft },
  countText: { color: colors.warning, fontWeight: "800", fontSize: 15 },
});
