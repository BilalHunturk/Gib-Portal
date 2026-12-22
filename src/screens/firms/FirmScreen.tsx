import { useFocusEffect } from "@react-navigation/native";
import * as Crypto from "expo-crypto";
import React, { useCallback, useEffect, useState } from "react";
import { Alert, Linking, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { SavedBuyer } from "../../modules/buyers/buyer.types";
import type { FirmAddress, FirmField } from "../../modules/firms/firm.types";
import { firmToBuyer } from "../../modules/firms/firmBuyer";
import { getFirm, initFirmTables, retryDetails, saveAddress, updateFirm } from "../../modules/firms/firmDb";
import { startImport, useImportState } from "../../modules/firms/firmImporter";
import { formatTrDate } from "../../modules/treatment/formHtml";
import type { GibService } from "../../services/gib";
import { Button, colors, spacing } from "../../ui";
import { ScreenHeader, Section, styles } from "../treatment/common";
import { EditSheet } from "./EditSheet";
import { mapLink, telLink } from "./firmLinks";

type Props = {
  gib: GibService;
  firmId: string;
  onBack: () => void;
  onCreateInvoice: (buyer: SavedBuyer) => void;
  onCreateForm: (buyer: SavedBuyer) => void;
  onCreateOffer: (musteriAdi: string, yer: string) => void;
};

type Loaded = NonNullable<Awaited<ReturnType<typeof getFirm>>>;
type Editing = { kind: "firm" } | { kind: "address"; address: FirmAddress | null } | null;

const addressText = (a: FirmAddress) => [a.adres, a.ilce, a.sehir].filter(Boolean).join(", ");
/** Faturalar uzun olabilir; ilk açılışta bu kadarı görünür. */
const FIRST_INVOICES = 12;

export function FirmScreen({ gib, firmId, onBack, onCreateInvoice, onCreateForm, onCreateOffer }: Props) {
  const insets = useSafeAreaInsets();
  const importing = useImportState().calisiyor;
  const [data, setData] = useState<Loaded | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Editing>(null);
  const [showAll, setShowAll] = useState(false);

  const load = useCallback(() => {
    initFirmTables()
      .then(() => getFirm(firmId))
      .then(setData)
      .catch((err) => Alert.alert("Firma okunamadı", String(err?.message ?? err)));
  }, [firmId]);

  useFocusEffect(load);
  useEffect(load, [load, importing]);

  if (!data) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top + spacing.md }]}>
        <ScreenHeader title="Firma" onBack={onBack} />
      </View>
    );
  }

  const { firm, addresses, invoices } = data;
  const selected = addresses.find((a) => a.id === selectedId) ?? addresses[0];

  /** Seçili adresle fatura ya da form açmak için alıcı. */
  const buyer = () => firmToBuyer({ firm, addresses: selected ? [selected] : [] });

  async function save(action: () => Promise<void>) {
    setEditing(null);
    try {
      await action();
      load();
    } catch (err: any) {
      Alert.alert("Kaydedilemedi", err?.message ?? String(err));
    }
  }

  function saveFirm(values: Record<string, string>) {
    // Yalnız değişen alan elle yazılmış sayılır; diğerleri faturadan güncellenmeye devam eder.
    const changes: Partial<Record<FirmField, string>> = {};
    for (const key of ["ad", "telefon", "eposta"] as const) {
      if (values[key] !== firm[key]) changes[key] = values[key];
    }
    return save(async () => {
      if (Object.keys(changes).length) await updateFirm(firm.id, changes);
    });
  }

  function saveAddressValues(values: Record<string, string>, address: FirmAddress | null) {
    return save(() =>
      saveAddress({
        id: address?.id ?? Crypto.randomUUID(),
        firmId: firm.id,
        adres: values.adres,
        ilce: values.ilce,
        sehir: values.sehir,
        kaynak: "elle",
        ana: address?.ana ?? false,
      })
    );
  }

  function open(url: string, failure: string) {
    Linking.openURL(url).catch(() => Alert.alert(failure));
  }

  async function retryAddress() {
    try {
      await retryDetails(firm.id);
      await startImport(gib);
    } catch (err: any) {
      Alert.alert("Adres alınamadı", err?.message ?? String(err));
    }
  }

  const invoiceRows = showAll ? invoices : invoices.slice(0, FIRST_INVOICES);

  return (
    <View style={[styles.screen, { paddingTop: insets.top + spacing.md }]}>
      <ScreenHeader
        title={firm.ad || "Adsız alıcı"}
        subtitle={[firm.vknTckn, firm.vergiDairesi && `${firm.vergiDairesi} VD`].filter(Boolean).join(" · ")}
        onBack={onBack}
      />

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.row}>
          <Button title="Fatura kes" onPress={() => onCreateInvoice(buyer())} flex />
          <Button title="İlaçlama formu" variant="secondary" onPress={() => onCreateForm(buyer())} flex />
        </View>
        <Button title="Teklif hazırla" variant="secondary" onPress={() => onCreateOffer(firm.ad, selected ? addressText(selected) : "")} />

        <Section title="İletişim">
          <Text style={styles.muted}>{firm.telefon || "Telefon yazılmamış"}</Text>
          {firm.eposta ? <Text style={styles.muted}>{firm.eposta}</Text> : null}
          <View style={styles.row}>
            {firm.telefon ? (
              <Button title="Ara" size="sm" onPress={() => open(telLink(firm.telefon), "Arama açılamadı")} flex />
            ) : null}
            <Button title="Düzenle" variant="ghost" size="sm" onPress={() => setEditing({ kind: "firm" })} flex />
          </View>
        </Section>

        <Section title={addresses.length > 1 ? "Adresler" : "Adres"}>
          {addresses.length > 1 ? (
            <Text style={styles.muted}>Fatura ve form seçili adresle açılır.</Text>
          ) : null}
          {addresses.map((a) => {
            const active = addresses.length > 1 && a.id === selected?.id;
            return (
              <View key={a.id} style={[styles.row, { alignItems: "flex-start" }]}>
                <Pressable
                  style={[styles.chip, { flex: 1, borderRadius: 12 }, active && styles.chipSelected]}
                  onPress={() => setSelectedId(a.id)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                >
                  <Text style={{ color: colors.text }}>{addressText(a)}</Text>
                </Pressable>
                <Button
                  title="Düzenle"
                  variant="ghost"
                  size="sm"
                  accessibilityLabel="Adresi düzenle"
                  onPress={() => setEditing({ kind: "address", address: a })}
                />
              </View>
            );
          })}
          {firm.ayrintiDurumu === "tamam" && addresses.length === 0 ? (
            <Text style={styles.muted}>Faturada adres yazmıyor. Adresi elle ekleyebilirsiniz.</Text>
          ) : null}
          {firm.ayrintiDurumu === "bekliyor" ? <Text style={styles.muted}>Son faturadaki adres henüz alınmadı.</Text> : null}
          {firm.ayrintiDurumu === "alinamadi" ? (
            <View style={styles.row}>
              <Text style={[styles.muted, { flex: 1 }]}>Adres alınamadı.</Text>
              <Button title="Yeniden dene" variant="secondary" size="sm" loading={importing} onPress={retryAddress} />
            </View>
          ) : null}
          <View style={styles.row}>
            {selected ? (
              <Button
                title="Haritada aç"
                variant="secondary"
                size="sm"
                onPress={() => open(mapLink(addressText(selected)), "Harita açılamadı")}
                flex
              />
            ) : null}
            <Button
              title="Adres ekle"
              variant="ghost"
              size="sm"
              onPress={() => setEditing({ kind: "address", address: null })}
              flex
            />
          </View>
        </Section>

        <Section title={`Faturalar (${firm.faturaSayisi})`}>
          {invoices.length === 0 ? (
            <Text style={styles.muted}>Fatura tarihleri bu telefonda yok; Firmalar ekranından yenileyin.</Text>
          ) : null}
          {invoiceRows.map((i) => (
            <View key={i.ettn} style={[styles.row, { justifyContent: "space-between" }]}>
              <Text style={{ color: colors.text }}>{formatTrDate(i.tarih)}</Text>
              <Text style={styles.muted}>{i.tutar ? `${i.tutar} TL` : i.belgeNo}</Text>
            </View>
          ))}
          {invoiceRows.length < invoices.length ? (
            <Button title={`Tümünü göster (${invoices.length})`} variant="ghost" size="sm" onPress={() => setShowAll(true)} />
          ) : null}
        </Section>
      </ScrollView>

      {editing?.kind === "firm" ? (
        <EditSheet
          title="Firma bilgileri"
          required="ad"
          fields={[
            { key: "ad", label: "Ad", value: firm.ad },
            { key: "telefon", label: "Telefon", value: firm.telefon, keyboardType: "phone-pad" },
            { key: "eposta", label: "E-posta", value: firm.eposta, keyboardType: "email-address" },
          ]}
          onClose={() => setEditing(null)}
          onSave={saveFirm}
        />
      ) : null}
      {editing?.kind === "address" ? (
        <EditSheet
          title={editing.address ? "Adresi düzenle" : "Adres ekle"}
          required="adres"
          fields={[
            { key: "adres", label: "Adres", value: editing.address?.adres ?? "", multiline: true },
            { key: "ilce", label: "Mahalle / ilçe", value: editing.address?.ilce ?? "" },
            { key: "sehir", label: "Şehir", value: editing.address?.sehir ?? addresses[0]?.sehir ?? "" },
          ]}
          onClose={() => setEditing(null)}
          onSave={(values) => saveAddressValues(values, editing.address)}
        />
      ) : null}
    </View>
  );
}
