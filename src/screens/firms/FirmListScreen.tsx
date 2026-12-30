import { useFocusEffect } from "@react-navigation/native";
import dayjs from "dayjs";
import * as Crypto from "expo-crypto";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { FirmRecord } from "../../modules/firms/firm.types";
import { mergeManualFirms } from "../../modules/agenda/agendaDb";
import { addManualFirm, initFirmTables, listFirms, retryDetails } from "../../modules/firms/firmDb";
import { showDemoFirms } from "../../modules/firms/demoImport";
import { ImportState, countMissingWeeks, startImport, stopImport, useImportState } from "../../modules/firms/firmImporter";
import { isRecent, matchesFirm } from "../../modules/firms/firmRules";
import { formatTrDate } from "../../modules/treatment/formHtml";
import { useGib } from "../../session/GibSession";
import { Button, FloatingButton, SegmentedControl, colors, spacing, typography } from "../../ui";
import { ScreenHeader, styles } from "../treatment/common";
import { EditSheet } from "./EditSheet";
import { ImportNotice, Notice } from "./ImportNotice";

type Props = { onOpenFirm: (firmId: string) => void };
type Filter = "all" | "recent" | "old";

/** Aktarım sürerken liste bu kadar adımda bir tazelenir. */
const RELOAD_EVERY = 10;

/** Bildirimi gösterilmiş aktarım durumu. Sekmeye her dönüşte aynı bildirim çıkmasın. */
let noticedFor: ImportState | null = null;

function progressText({ asama, biten, toplam }: ImportState): string {
  if (!toplam) return "Hazırlanıyor…";
  return asama === "adres" ? `Adresler alınıyor: ${biten} / ${toplam} firma` : `Faturalar taranıyor: ${biten} / ${toplam} hafta`;
}

function stopReason({ sonuc, mesaj }: ImportState): string | null {
  if (sonuc === "oturum") return "GİB oturumu kapandı. Devam ederken yeniden giriş yapmanız istenir.";
  if (sonuc === "gib-hatasi") return `GİB art arda cevap vermedi, aktarım durdu. Biraz sonra devam edin.${mesaj ? `\n(${mesaj})` : ""}`;
  if (sonuc === "hata") return `Aktarım durdu: ${mesaj ?? "bilinmeyen hata"}`;
  return null;
}

export function FirmListScreen({ onOpenFirm }: Props) {
  const { gib, requireGib } = useGib();
  const insets = useSafeAreaInsets();
  const importState = useImportState();
  const [records, setRecords] = useState<FirmRecord[] | null>(null);
  const [missingWeeks, setMissingWeeks] = useState(0);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  const load = useCallback(() => {
    (async () => {
      await initFirmTables();
      await mergeManualFirms();
      const [firms, missing] = await Promise.all([listFirms(), countMissingWeeks()]);
      setRecords(firms);
      setMissingWeeks(missing);
    })().catch((err) => Alert.alert("Firmalar okunamadı", String(err?.message ?? err)));
  }, []);

  useFocusEffect(load);
  const step = Math.floor(importState.biten / RELOAD_EVERY);
  const progress = `${importState.calisiyor} ${importState.asama} ${step}`;
  const loadedAt = useRef(progress);
  useEffect(() => {
    if (loadedAt.current === progress) return; // ilk okumayı odaklanma yapar
    loadedAt.current = progress;
    load();
  }, [load, progress]);

  const all = useMemo(() => records ?? [], [records]);
  const today = dayjs().format("YYYY-MM-DD");
  const recentCount = useMemo(() => all.filter((r) => isRecent(r.firm, today)).length, [all, today]);
  const visible = useMemo(
    () =>
      all.filter(
        (r) => (filter === "all" || isRecent(r.firm, today) === (filter === "recent")) && matchesFirm(r, query)
      ),
    [all, filter, query, today]
  );
  const waiting = all.filter((r) => r.firm.ayrintiDurumu === "bekliyor").length;
  const failed = all.filter((r) => r.firm.ayrintiDurumu === "alinamadi").length;

  /** Faturalardan firma alınmış mı; elle eklenenler sayılmaz. */
  const imported = all.some((r) => r.firm.faturaSayisi > 0);

  async function addFirm(values: Record<string, string>) {
    setAdding(false);
    try {
      const { id, existed } = await addManualFirm(
        { ad: values.ad, telefon: values.telefon, adres: values.adres, ilce: values.ilce, sehir: values.sehir },
        Crypto.randomUUID()
      );
      if (existed) Alert.alert("Bu firma zaten var", "Kayıtlı firma açılıyor; telefon ve adresi oradan düzeltebilirsiniz.");
      onOpenFirm(id);
    } catch (err: any) {
      Alert.alert("Firma eklenemedi", err?.message ?? String(err));
    }
  }

  const start = (retryFailed = false) => requireGib(() => void runImport(retryFailed));

  async function runImport(retryFailed: boolean) {
    try {
      if (gib.isDemo) return await showDemoFirms(gib);
      if (retryFailed) await retryDetails();
      await startImport(gib);
    } catch (err: any) {
      Alert.alert("Aktarım başlatılamadı", err?.message ?? String(err));
    }
  }

  const remaining = [missingWeeks ? `${missingWeeks} haftanın faturası` : "", waiting ? `${waiting} firmanın adresi` : ""].filter(Boolean);

  /** Yarım kalan ya da duran aktarım bir kez bildirilir; sonrası başlıktaki düğmede. */
  function currentNotice(): Notice | null {
    const resume = { title: "Devam et", onPress: () => start() };
    const reason = stopReason(importState);
    if (reason) return { text: reason, danger: true, action: resume };
    if (imported && remaining.length) return { text: `Henüz alınmadı: ${remaining.join(", ")}.`, action: resume };
    if (failed) return { text: `${failed} firmanın adresi alınamadı.`, action: { title: "Yeniden dene", onPress: () => start(true) } };
    if (importState.sonuc === "bitti") return { text: "Firmalar güncel." };
    return null;
  }

  // Kayıtlar aktarımdan sonra yeniden okununca bakılır; sayılar o zaman doğrudur.
  useEffect(() => {
    if (!records || importState.calisiyor || noticedFor === importState) return;
    noticedFor = importState;
    setNotice(currentNotice());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [records]);

  return (
    <View style={[styles.screen, { paddingTop: insets.top + spacing.xs }]}>
      <ScreenHeader
        title="Firmalar"
        right={
          all.length && !importState.calisiyor ? (
            <Button title={imported ? "Yenile" : "GİB'den getir"} variant="ghost" size="sm" onPress={() => start(failed > 0)} />
          ) : null
        }
      />
      {importState.calisiyor ? (
        <View style={local.progress}>
          <View style={{ flex: 1 }}>
            <Text style={local.progressText}>{progressText(importState)}</Text>
            <Text style={typography.hint}>Uygulama açık kalsın; başka ekranlarda çalışabilirsiniz.</Text>
          </View>
          <Button title="Durdur" variant="ghost" size="sm" onPress={stopImport} />
        </View>
      ) : null}

      <FlatList
        data={visible}
        keyExtractor={(r) => r.firm.id}
        contentContainerStyle={[styles.content, { paddingTop: spacing.xs }]}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          records ? (
            <View style={{ gap: spacing.sm }}>
              {!all.length && !importState.calisiyor ? (
                <View style={styles.card}>
                  <Text style={styles.muted}>
                    Son 5 yılda fatura kestiğiniz firmalar GİB'den alınır. Birkaç dakika sürer; GİB'de hiçbir şey değişmez.
                  </Text>
                  <Button title="Faturalardan firmaları getir" onPress={() => start()} />
                </View>
              ) : null}
              {all.length ? (
                <>
                  <TextInput
                    style={styles.input}
                    placeholder="Ad, VKN, ilçe veya telefon ara"
                    placeholderTextColor={colors.textSubtle}
                    value={query}
                    onChangeText={setQuery}
                    autoCorrect={false}
                  />
                  <SegmentedControl<Filter>
                    options={[
                      { value: "all", label: `Tümü ${all.length}` },
                      { value: "recent", label: `Son 1 yıl ${recentCount}` },
                      { value: "old", label: `Daha eski ${all.length - recentCount}` },
                    ]}
                    value={filter}
                    onChange={setFilter}
                    compact
                  />
                </>
              ) : null}
            </View>
          ) : null
        }
        renderItem={({ item }) => <FirmRow record={item} onOpen={onOpenFirm} />}
        ListEmptyComponent={
          all.length ? (
            <Text style={[styles.muted, { textAlign: "center", marginTop: spacing.xl }]}>Aramaya uyan firma yok.</Text>
          ) : null
        }
      />
      <FloatingButton title="+ Firma ekle" onPress={() => setAdding(true)} />
      {adding ? (
        <EditSheet
          title="Yeni firma"
          required="ad"
          fields={[
            { key: "ad", label: "Ad", value: "" },
            { key: "telefon", label: "Telefon", value: "", keyboardType: "phone-pad" },
            { key: "adres", label: "Adres", value: "", multiline: true },
            { key: "ilce", label: "Mahalle / ilçe", value: "" },
            { key: "sehir", label: "Şehir", value: "" },
          ]}
          onClose={() => setAdding(false)}
          onSave={addFirm}
        />
      ) : null}
      {notice ? <ImportNotice notice={notice} onClose={() => setNotice(null)} /> : null}
    </View>
  );
}

const FirmRow = React.memo(function FirmRow({
  record: { firm, addresses },
  onOpen,
}: {
  record: FirmRecord;
  onOpen: (firmId: string) => void;
}) {
  const place =
    addresses[0]?.ilce ||
    addresses[0]?.sehir ||
    (firm.ayrintiDurumu === "tamam" && addresses.length === 0 ? "adres yok" : "");
  const info = firm.faturaSayisi
    ? [place, `son fatura ${formatTrDate(firm.sonFatura)}`, `${firm.faturaSayisi} fatura`]
    : [place, "elle eklendi"];
  return (
    <Pressable style={[styles.card, { gap: spacing.xs }]} onPress={() => onOpen(firm.id)} accessibilityRole="button">
      <Text style={{ fontSize: 16, fontWeight: "800", color: colors.text }} numberOfLines={2}>
        {firm.ad || "Adsız alıcı"}
      </Text>
      <Text style={styles.muted}>{info.filter(Boolean).join(" · ")}</Text>
    </Pressable>
  );
});

const local = StyleSheet.create({
  progress: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  progressText: { fontWeight: "700", color: colors.text },
});
