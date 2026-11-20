import React, { useEffect, useRef, useState } from "react";
import { FlatList, Pressable, Text, TextInput, View } from "react-native";

import { searchBuyers } from "../../../modules/buyers/buyerRepository";
import type { TaxpayerInfo } from "../../../services/gib/gibTaxpayerService";
import { Field, SegmentedControl } from "../../../ui";
import type { BuyerType } from "../types";
import type { InvoiceDraftFormController } from "../hooks/useInvoiceDraftForm";
import { useBuyerMemory } from "../hooks/useBuyerMemory";
import { styles } from "../styles";

/** e-Arşivde TCKN'si bilinmeyen nihai tüketiciler için kullanılan değer. */
const UNKNOWN_TCKN = "11111111111";

type LookupState = "idle" | "searching" | "saved" | "gib" | "notFound";

const LOOKUP_MESSAGES: Record<LookupState, string> = {
  idle: "",
  searching: "Bilgiler GİB'den getiriliyor…",
  saved: "Kayıtlı alıcı bilgileri dolduruldu.",
  gib: "Bilgiler GİB'den dolduruldu. Adresi kontrol edin.",
  notFound: "Bu numarayla bilgi bulunamadı; elle doldurun.",
};

type Props = {
  form: InvoiceDraftFormController;
  loading: boolean;
  /** VKN/TCKN ile GİB'den unvan/ad-soyad ve vergi dairesi getirir. */
  lookupTaxpayer?: (vknTckn: string) => Promise<TaxpayerInfo | null>;
};

export function BuyerCard({ form, loading, lookupTaxpayer }: Props) {
  const {
    recentBuyers,
    searchQuery,
    setSearchQuery,
    searchBuyerList,
    selectBuyer,
  } = useBuyerMemory();

  const [showSearch, setShowSearch] = useState(false);
  const [lookupState, setLookupState] = useState<LookupState>("idle");
  const lastLookup = useRef("");
  const searchRef = useRef<TextInput | null>(null);
  const errors = form.fieldErrors;
  const isCorporate = form.buyerType === "corporate";

  // Numara tamamlanınca önce kayıtlı alıcılara, yoksa GİB'e bakıp alanları doldurur.
  // Kullanıcının elle yazdığı alanların üzerine yazılmaz.
  useEffect(() => {
    const number = form.vknTckn;
    const expectedLength = isCorporate ? 10 : 11;

    if (number.length !== expectedLength || number === UNKNOWN_TCKN) {
      lastLookup.current = "";
      setLookupState("idle");
      return;
    }
    if (lastLookup.current === number) {
      return;
    }
    lastLookup.current = number;

    const stillCurrent = () => lastLookup.current === number;

    (async () => {
      const saved = (await searchBuyers(number, 5).catch(() => [])).find(
        (buyer) => buyer.vknTckn === number
      );
      if (!stillCurrent()) return;
      if (saved) {
        applyBuyerToForm(saved);
        setLookupState("saved");
        return;
      }

      if (!lookupTaxpayer) {
        setLookupState("idle");
        return;
      }

      setLookupState("searching");
      const info = await lookupTaxpayer(number);
      if (!stillCurrent()) return;

      if (!info) {
        setLookupState("notFound");
        return;
      }

      const personName = [info.adi, info.soyadi].filter(Boolean).join(" ");
      if (isCorporate) {
        if (!form.aliciUnvan.trim()) form.setAliciUnvan(info.unvan || personName);
      } else {
        if (!form.aliciAdi.trim()) form.setAliciAdi(info.adi);
        if (!form.aliciSoyadi.trim()) form.setAliciSoyadi(info.soyadi);
      }
      if (!form.vergiDairesi.trim() && info.vergiDairesi) {
        form.setVergiDairesi(info.vergiDairesi);
      }
      setLookupState("gib");
    })();
    // Yalnızca numara veya alıcı tipi değişince sorgulanır.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.vknTckn, isCorporate]);

  useEffect(() => {
    if (showSearch) {
      setTimeout(() => searchRef.current?.focus(), 80);
    }
  }, [showSearch]);

  function applyBuyerToForm(buyer: any) {
    form.setBuyerType(buyer.type === "corporate" ? "corporate" : "person");
    form.setVknTckn(buyer.vknTckn || "");
    form.setAliciUnvan(buyer.aliciUnvan || "");
    form.setAliciAdi(buyer.aliciAdi || "");
    form.setAliciSoyadi(buyer.aliciSoyadi || "");
    form.setVergiDairesi(buyer.vergiDairesi || "");
    form.setAdres(buyer.adres || "");
    form.setMahalleSemtIlce(buyer.mahalleSemtIlce || "");
    form.setSehir(buyer.sehir || "");
    form.setUlke(buyer.ulke || "");
    form.setTel(buyer.tel || "");
    form.setEposta(buyer.eposta || "");
    form.setWebsitesi(buyer.websitesi || "");
  }

  function changeBuyerType(type: BuyerType) {
    if (type === form.buyerType) {
      return;
    }

    form.setBuyerType(type);

    // Diğer tipe ait numara uzunluğu uymaz; kullanıcı yeniden girsin.
    const expectedLength = type === "corporate" ? 10 : 11;
    if (form.vknTckn.trim().length !== expectedLength) {
      form.setVknTckn("");
    }

    if (type === "corporate") {
      form.setAliciAdi("");
      form.setAliciSoyadi("");
    } else {
      form.setAliciUnvan("");
    }
  }

  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>Alıcı</Text>

      <SegmentedControl<BuyerType>
        options={[
          { value: "person", label: "Şahıs" },
          { value: "corporate", label: "Kurumsal" },
        ]}
        value={form.buyerType}
        onChange={changeBuyerType}
        disabled={loading}
      />

      {recentBuyers.length > 0 || showSearch ? (
        <View style={styles.recentBuyers}>
          <View style={styles.cardHeaderRow}>
            <Text style={styles.sectionLabel}>Son kullanılan alıcılar</Text>
            <Pressable
              style={styles.addSmallButton}
              onPress={() => setShowSearch((value) => !value)}
              hitSlop={8}
            >
              <Text style={styles.addSmallButtonText}>{showSearch ? "Kapat" : "Ara"}</Text>
            </Pressable>
          </View>

          {showSearch ? (
            <TextInput
              ref={searchRef}
              style={[styles.input, styles.compactSearchInput]}
              placeholder="VKN/TCKN veya unvan ara"
              value={searchQuery}
              onChangeText={(text) => {
                setSearchQuery(text);
                searchBuyerList(text);
              }}
            />
          ) : null}

          <FlatList
            horizontal
            data={recentBuyers}
            keyExtractor={(item) => item.id}
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => (
              <Pressable
                style={styles.buyerChip}
                onPress={() => selectBuyer(item, applyBuyerToForm)}
                disabled={loading}
              >
                <Text style={styles.buyerChipText}>{item.displayName}</Text>
              </Pressable>
            )}
          />
        </View>
      ) : null}

      <Field
        label={isCorporate ? "VKN" : "TCKN"}
        value={form.vknTckn}
        onChangeText={(text) => form.setVknTckn(text.replace(/\D/g, ""))}
        keyboardType="number-pad"
        maxLength={isCorporate ? 10 : 11}
        placeholder={isCorporate ? "10 haneli vergi kimlik no" : "11 haneli TC kimlik no"}
        error={errors.vknTckn}
        editable={!loading}
      />

      {lookupState !== "idle" ? (
        <Text style={styles.lookupHint} accessibilityLiveRegion="polite">
          {LOOKUP_MESSAGES[lookupState]}
        </Text>
      ) : null}

      {!isCorporate && form.vknTckn !== UNKNOWN_TCKN ? (
        <Pressable
          onPress={() => form.setVknTckn(UNKNOWN_TCKN)}
          disabled={loading}
          hitSlop={8}
        >
          <Text style={styles.inlineLink}>TCKN bilinmiyor (nihai tüketici)</Text>
        </Pressable>
      ) : null}

      {isCorporate ? (
        <Field
          label="Unvan"
          value={form.aliciUnvan}
          onChangeText={form.setAliciUnvan}
          error={errors.aliciUnvan}
          editable={!loading}
          autoCapitalize="characters"
        />
      ) : (
        <View style={styles.lineInputRow}>
          <Field
            label="Ad"
            value={form.aliciAdi}
            onChangeText={form.setAliciAdi}
            error={errors.aliciAdi}
            containerStyle={styles.lineInput}
            editable={!loading}
          />
          <Field
            label="Soyad"
            value={form.aliciSoyadi}
            onChangeText={form.setAliciSoyadi}
            error={errors.aliciSoyadi}
            containerStyle={styles.lineInput}
            editable={!loading}
          />
        </View>
      )}

      <Field
        label="Vergi dairesi"
        value={form.vergiDairesi}
        onChangeText={form.setVergiDairesi}
        error={errors.vergiDairesi}
        editable={!loading}
      />
    </View>
  );
}
