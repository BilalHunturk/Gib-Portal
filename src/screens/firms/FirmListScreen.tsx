import { useFocusEffect } from "@react-navigation/native";
import dayjs from "dayjs";
import * as Crypto from "expo-crypto";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, FlatList, Pressable, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { FirmRecord } from "../../modules/firms/firm.types";
import { mergeManualFirms } from "../../modules/agenda/agendaDb";
import { addManualFirm, initFirmTables, listFirms, retryDetails } from "../../modules/firms/firmDb";
import { ImportState, countMissingWeeks, startImport, stopImport, useImportState } from "../../modules/firms/firmImporter";
import { isRecent, matchesFirm } from "../../modules/firms/firmRules";
import { formatTrDate } from "../../modules/treatment/formHtml";
import { useGib } from "../../session/GibSession";
import { Button, FloatingButton, SegmentedControl, colors, spacing } from "../../ui";
import { ScreenHeader, styles } from "../treatment/common";
import { EditSheet } from "./EditSheet";

type Props = { onOpenFirm: (firmId: string) => void };
type Filter = "all" | "recent" | "old";

/** Aktarım sürerken liste bu kadar adımda bir tazelenir. */
const RELOAD_EVERY = 10;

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
  useEffect(load, [load, step, importState.asama, importState.calisiyor]);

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

  /** Faturalardan hiç firma alınmadıysa ilk aktarım anlatılır; elle eklenenler sayılmaz. */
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
      if (retryFailed) await retryDetails();
      await startImport(gib);
    } catch (err: any) {
      Alert.alert("Aktarım başlatılamadı", err?.message ?? String(err));
    }
  }

  function importPanel() {
    if (importState.calisiyor) {
      return (
        <View style={styles.card}>
          <Text style={{ color: colors.text, fontWeight: "700" }}>{progressText(importState)}</Text>
          <Text style={styles.muted}>Uygulama açık kalsın. Bu sırada başka ekranlarda çalışabilirsiniz.</Text>
          <Button title="Durdur" variant="ghost" size="sm" onPress={stopImport} />
        </View>
      );
    }
    const reason = stopReason(importState);
    const remaining = [
      missingWeeks ? `${missingWeeks} haftanın faturası` : "",
      waiting ? `${waiting} firmanın adresi` : "",
    ].filter(Boolean);

    if (!imported) {
      return (
        <View style={styles.card}>
          {reason ? <Text style={{ color: colors.danger }}>{reason}</Text> : null}
          <Text style={styles.muted}>
            Son 5 yılda fatura kestiğiniz firmalar GİB'den alınır. Birkaç dakika sürer; GİB'de hiçbir şey değişmez.
          </Text>
          <Button title="Faturalardan firmaları getir" onPress={() => start()} />
        </View>
      );
    }
    return (
      <>
        {reason || remaining.length ? (
          <View style={styles.card}>
            {reason ? <Text style={{ color: colors.danger }}>{reason}</Text> : null}
            {remaining.length ? <Text style={styles.muted}>{`Henüz alınmadı: ${remaining.join(", ")}.`}</Text> : null}
            <Button title="Devam et" size="sm" onPress={() => start()} />
          </View>
        ) : null}
        {failed ? (
          <View style={styles.card}>
            <Text style={styles.muted}>{`${failed} firmanın adresi alınamadı.`}</Text>
            <Button title="Yeniden dene" variant="secondary" size="sm" onPress={() => start(true)} />
          </View>
        ) : null}
      </>
    );
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top + spacing.md }]}>
      <ScreenHeader
        title="Firmalar"
        subtitle={all.length ? `${all.length} firma` : undefined}
        right={
          imported && !importState.calisiyor && !missingWeeks && !waiting ? (
            <Button title="Yenile" variant="ghost" size="sm" onPress={() => start()} />
          ) : null
        }
      />

      <FlatList
        data={visible}
        keyExtractor={(r) => r.firm.id}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          records ? (
            <View style={{ gap: spacing.md }}>
              {importPanel()}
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
