import React, { useEffect, useRef, useState } from "react";
import { Alert, FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import type { SavedBuyer } from "../../../modules/buyers/buyer.types";
import { searchBuyers } from "../../../modules/buyers/buyerRepository";
import { isForeignCurrency } from "../../../modules/buyers/repeatTemplate";
import type { TaxpayerInfo } from "../../../services/gib/gibTaxpayerService";
import { Field, SegmentedControl } from "../../../ui";
import type { BuyerType } from "../types";
import type { InvoiceDraftFormController } from "../hooks/useInvoiceDraftForm";
import { useBuyerMemory } from "../hooks/useBuyerMemory";
import { styles } from "../styles";
import { trLower } from "../../../utils/trText";
import { colors } from "../../../ui/theme";

/** e-Arşivde TCKN'si bilinmeyen nihai tüketiciler için kullanılan değer. */
const UNKNOWN_TCKN = "11111111111";

type LookupState = "idle" | "searching" | "saved" | "savedWithInvoice" | "gib" | "notFound";

const LOOKUP_MESSAGES: Record<LookupState, string> = {
  idle: "",
  searching: "Bilgiler GİB'den getiriliyor…",
  saved: "Kayıtlı alıcı bilgileri dolduruldu.",
  savedWithInvoice: "Kayıtlı alıcı ve önceki fatura kalemleri dolduruldu. Güncelleyip kesebilirsiniz.",
  gib: "Bilgiler GİB'den dolduruldu. Adresi kontrol edin.",
  notFound: "Bu numarayla bilgi bulunamadı; elle doldurun.",
};

function sameName(a: string, b: string): boolean {
  const norm = (s: string) => trLower(s).replace(/\s+/g, " ").trim();
  return Boolean(norm(a)) && norm(a) === norm(b);
}

function formatLastInvoiceSummary(buyer: SavedBuyer): string | null {
  const lines = buyer.lastInvoice?.lines;
  if (!lines || lines.length === 0) return null;
  const first = lines[0];
  const label = first.malHizmet || "Kalem";
  const currency = isForeignCurrency(buyer.lastInvoice?.paraBirimi) ? buyer.lastInvoice!.paraBirimi : "TL";
  const price = first.birimFiyat ? ` · ${first.birimFiyat} ${currency}` : "";
  const extra = lines.length > 1 ? ` (+${lines.length - 1} kalem)` : "";
  return `Son fatura: ${label}${price}${extra}`;
}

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
  const [nameSuggestions, setNameSuggestions] = useState<SavedBuyer[]>([]);
  const [suggestionsDismissed, setSuggestionsDismissed] = useState(false);
  const lastLookup = useRef("");
  const searchRef = useRef<TextInput | null>(null);
  const errors = form.fieldErrors;
  const isCorporate = form.buyerType === "corporate";

  // İsim/unvan yazıldıkça önceki kayıtlardan anlık öneri getirir.
  const activeNameQuery = isCorporate
    ? form.aliciUnvan
    : `${form.aliciAdi} ${form.aliciSoyadi}`.trim();

  useEffect(() => {
    const trimmed = activeNameQuery.trim();
    if (suggestionsDismissed || trimmed.length < 2) {
      setNameSuggestions([]);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const matches = await searchBuyers(trimmed, 5);
        if (!cancelled) {
          // Zaten birebir seçilmiş olan mevcut kaydı tekrar önerme.
          const filtered = matches.filter(
            (b) =>
              !(
                b.vknTckn === form.vknTckn &&
                trLower(b.displayName) ===
                  trLower(trimmed)
              )
          );
          setNameSuggestions(filtered);
        }
      } catch {
        if (!cancelled) setNameSuggestions([]);
      }
    }, 150);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [activeNameQuery, form.vknTckn, suggestionsDismissed]);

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
    const currentName = isCorporate
      ? form.aliciUnvan
      : `${form.aliciAdi} ${form.aliciSoyadi}`;

    (async () => {
      const saved = (await searchBuyers(number, 5).catch(() => [])).find(
        (buyer) => buyer.vknTckn === number
      );
      if (!stillCurrent()) return;
      if (saved) {
        // Form bu alıcıyla zaten doldurulduysa (Tekrar Kes, öneri, son kullanılanlar)
        // yeniden uygulama: kalemler için gereksiz soru sorulmasın.
        if (sameName(currentName, saved.displayName)) {
          setLookupState("idle");
          return;
        }
        applyBuyerToForm(saved);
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

  function applyBuyerToForm(buyer: SavedBuyer) {
    setSuggestionsDismissed(true);
    setNameSuggestions([]);
    lastLookup.current = buyer.vknTckn || "";

    const hasTemplate = Boolean(buyer.lastInvoice?.lines?.length);
    if (!hasTemplate) {
      form.applySavedBuyer(buyer, { includeTemplate: false });
      setLookupState("saved");
      return;
    }

    if (!form.hasCustomLines()) {
      form.applySavedBuyer(buyer, { includeTemplate: true });
      setLookupState("savedWithInvoice");
      return;
    }

    // Kullanıcı kalemleri zaten elle doldurduysa, üzerine yazmadan sor.
    form.applySavedBuyer(buyer, { includeTemplate: false });
    setLookupState("saved");
    Alert.alert(
      "Önceki Fatura Kalemleri",
      `${buyer.displayName} için önceki faturadaki mal/hizmet kalemleri ve not da doldurulsun mu?`,
      [
        { text: "Hayır, mevcut kalemler kalsın", style: "cancel" },
        {
          text: "Evet, Önceki Kalemleri Getir",
          onPress: () => {
            if (buyer.lastInvoice) {
              form.applySavedInvoiceTemplate(buyer.lastInvoice);
              setLookupState("savedWithInvoice");
            }
          },
        },
      ]
    );
  }

  function changeBuyerType(type: BuyerType) {
    if (type === form.buyerType) {
      return;
    }

    form.setBuyerType(type);
    setSuggestionsDismissed(false);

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
          onChangeText={(text) => {
            setSuggestionsDismissed(false);
            form.setAliciUnvan(text);
          }}
          placeholder="Örn. firma adı yazın, önceki kayıtlar gelsin"
          error={errors.aliciUnvan}
          editable={!loading}
          autoCapitalize="characters"
        />
      ) : (
        <View style={styles.lineInputRow}>
          <Field
            label="Ad"
            value={form.aliciAdi}
            onChangeText={(text) => {
              setSuggestionsDismissed(false);
              form.setAliciAdi(text);
            }}
            error={errors.aliciAdi}
            containerStyle={styles.lineInput}
            editable={!loading}
          />
          <Field
            label="Soyad"
            value={form.aliciSoyadi}
            onChangeText={(text) => {
              setSuggestionsDismissed(false);
              form.setAliciSoyadi(text);
            }}
            error={errors.aliciSoyadi}
            containerStyle={styles.lineInput}
            editable={!loading}
          />
        </View>
      )}

      {nameSuggestions.length > 0 ? (
        <View style={suggestionStyles.box}>
          <View style={suggestionStyles.header}>
            <Text style={suggestionStyles.headerText}>Önceki kayıtlar (seçip güncelleyin)</Text>
            <Pressable onPress={() => setSuggestionsDismissed(true)} hitSlop={8}>
              <Text style={suggestionStyles.dismissText}>Kapat</Text>
            </Pressable>
          </View>
          {nameSuggestions.map((buyer) => {
            const invoiceSummary = formatLastInvoiceSummary(buyer);
            return (
              <Pressable
                key={buyer.id}
                style={({ pressed }) => [
                  suggestionStyles.item,
                  pressed && suggestionStyles.itemPressed,
                ]}
                onPress={() => applyBuyerToForm(buyer)}
                disabled={loading}
              >
                <Text style={suggestionStyles.name} numberOfLines={1}>
                  {buyer.displayName}
                </Text>
                <Text style={suggestionStyles.meta} numberOfLines={1}>
                  {[buyer.vknTckn, buyer.vergiDairesi].filter(Boolean).join(" · ")}
                </Text>
                {invoiceSummary ? (
                  <Text style={suggestionStyles.invoiceHint} numberOfLines={1}>
                    {invoiceSummary}
                  </Text>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}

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

const suggestionStyles = StyleSheet.create({
  box: {
    borderWidth: 1,
    borderColor: "#c8d9f0",
    backgroundColor: "#f7faff",
    borderRadius: 12,
    overflow: "hidden",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: "#eaf2fd",
  },
  headerText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#1a4b8c",
  },
  dismissText: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.primary,
  },
  item: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: "#dde8f8",
    gap: 2,
  },
  itemPressed: {
    backgroundColor: "#e3eefc",
  },
  name: {
    fontSize: 14,
    fontWeight: "800",
    color: "#111827",
  },
  meta: {
    fontSize: 12,
    color: "#526071",
  },
  invoiceHint: {
    fontSize: 12,
    fontWeight: "600",
    color: "#176b2c",
  },
});
