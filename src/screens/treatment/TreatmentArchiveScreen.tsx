import { useFocusEffect } from "@react-navigation/native";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, FlatList, Pressable, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { FormBackupState } from "../../modules/backup/backupPlan";
import { backupStates, initDriveBackup, requestBackup, subscribeBackupStatus } from "../../modules/backup/driveBackup";
import { formatTreatmentDateRange } from "../../modules/treatment/formHtml";
import { deleteFormPdf, ensureFormPdf } from "../../modules/treatment/formPdf";
import { matchesFormQuery, sortForms } from "../../modules/treatment/formSearch";
import { deleteForm, getFirmProfile, getForm, initTreatmentTables, listForms, saveForm } from "../../modules/treatment/treatmentDb";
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
  onOpenBackup: () => void;
  /** Formun bilgileriyle yeni taslak: "copy" yeni tarihli iş, "correction" düzeltme. */
  onCopy: (formId: string, mode: "copy" | "correction") => void;
};

function statusBadge(form: TreatmentForm) {
  if (form.status === "draft") return <Badge label="Taslak" tone="warning" />;
  if (form.status === "cancelled") return <Badge label="İptal edildi" tone="danger" />;
  if (form.invoiceEttn && form.invoiceCancelling) return <Badge label="İmzalı · Faturası iptalde" tone="warning" />;
  return <Badge label={form.invoiceEttn ? "İmzalı · Faturalı" : "İmzalı"} tone="success" />;
}

export function TreatmentArchiveScreen({ onBack, onNewForm, onEditDraft, onOpenSigned, onCutInvoice, onOpenProfile, onOpenBackup, onCopy }: Props) {
  const insets = useSafeAreaInsets();
  const [forms, setForms] = useState<TreatmentForm[]>([]);
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [backup, setBackup] = useState<Map<string, FormBackupState>>(() => new Map());

  const load = useCallback(async () => {
    await initTreatmentTables();
    const list = await listForms();
    setForms(list);
    await initDriveBackup().catch(() => undefined);
    setBackup(await backupStates(list).catch(() => new Map()));
  }, []);

  // Başka ekrandan dönünce (imza, fatura) liste tazelensin.
  useFocusEffect(
    useCallback(() => {
      load().catch((err) => Alert.alert("Hata", String(err?.message ?? err)));
      // Bekleyen formlar (imza sonrası internet yoksa) burada da yüklenir.
      requestBackup();
    }, [load])
  );

  // Arka plandaki yükleme bitince rozetler tazelensin.
  useEffect(() => {
    let wasRunning = false;
    return subscribeBackupStatus((s) => {
      if (wasRunning && !s.running) {
        backupStates(forms).then(setBackup).catch(() => undefined);
      }
      wasRunning = s.running;
    });
  }, [forms]);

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

  function confirmDelete(listed: TreatmentForm) {
    const title = listed.formNo ? `${listed.formNo} · ${listed.musteriAdi || "Müşteri yok"}` : listed.musteriAdi || "Taslak form";
    const invoiceNote = listed.invoiceEttn
      ? `\n\nBu forma bağlı fatura (${listed.invoiceBelgeNo || "kesilmiş fatura"}) GİB'de kalır; yalnızca form silinir.`
      : "";
    Alert.alert(
      "Formu sil",
      `"${title}" formu ve PDF dosyası telefondan kalıcı olarak silinecek. Bu işlem geri alınamaz.${invoiceNote}\n\nSilmek istediğinize emin misiniz?`,
      [
        { text: "Vazgeç", style: "cancel" },
        {
          text: "Sil",
          style: "destructive",
          onPress: async () => {
            setBusyId(listed.id);
            try {
              await deleteFormPdf(listed).catch((err) => console.warn("PDF silinemedi", err));
              await deleteForm(listed.id);
              await load();
            } catch (err: any) {
              Alert.alert("Silinemedi", err?.message ?? String(err));
            } finally {
              setBusyId(null);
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
            {item.formNo ?? "Taslak"} · {formatTreatmentDateRange(item.tarih, item.bitisTarihi)}
          </Text>
          <View style={[styles.row, { alignItems: "center" }]}>
            {statusBadge(item)}
            <Pressable
              onPress={() => confirmDelete(item)}
              disabled={busy}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Formu sil"
            >
              <Text style={{ color: colors.danger, fontWeight: "700" }}>Sil</Text>
            </Pressable>
          </View>
        </View>
        <Text style={{ fontSize: 16, fontWeight: "800", color: colors.text }} numberOfLines={2}>
          {item.musteriAdi || "Müşteri seçilmedi"}
        </Text>
        {item.uygulamaAdresi ? <Text style={styles.muted} numberOfLines={1}>{item.uygulamaAdresi}</Text> : null}
        {backup.get(item.id) === "done" ? (
          <Text style={{ color: colors.success, fontSize: 12, fontWeight: "700" }}>✓ Drive'da yedekli</Text>
        ) : backup.get(item.id) === "pending" ? (
          <Text style={{ color: colors.warning, fontSize: 12, fontWeight: "700" }}>Drive'a yüklenmeyi bekliyor</Text>
        ) : null}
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
            {item.invoiceEttn && !item.invoiceCancelling ? null : (
              <Button title="Fatura kes" size="sm" variant="successOutline" onPress={() => onCutInvoice(item.id)} disabled={busy} flex />
            )}
          </View>
        ) : null}
        {item.status !== "draft" ? (
          <View style={styles.row}>
            <Button
              title="Yeni tarihle kopyala"
              size="sm"
              variant="secondary"
              onPress={() => onCopy(item.id, "copy")}
              disabled={busy}
              flex
            />
            {item.status === "signed" ? (
              <Button title="Düzelt" size="sm" variant="danger" onPress={() => onCopy(item.id, "correction")} disabled={busy} />
            ) : null}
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
          <View style={{ alignItems: "flex-end", gap: spacing.xs }}>
            <Pressable onPress={onOpenProfile} hitSlop={8}>
              <Text style={{ color: colors.primary, fontWeight: "700" }}>Firma ayarları</Text>
            </Pressable>
            <Pressable onPress={onOpenBackup} hitSlop={8}>
              <Text style={{ color: colors.primary, fontWeight: "700" }}>Drive yedeği</Text>
            </Pressable>
          </View>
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
