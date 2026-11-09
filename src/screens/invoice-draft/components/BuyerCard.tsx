import React, { useRef, useState, useEffect } from "react";
import { Pressable, Text, TextInput, View, FlatList } from "react-native";

import type { InvoiceDraftFormController } from "../hooks/useInvoiceDraftForm";
import { useBuyerMemory } from "../hooks/useBuyerMemory";
import { styles } from "../styles";

type Props = {
  form: InvoiceDraftFormController;
  loading: boolean;
};

export function BuyerCard({ form, loading }: Props) {
  const {
    recentBuyers,
    searchQuery,
    setSearchQuery,
    loading: buyersLoading,
    searchBuyerList,
    selectBuyer,
    refreshBuyers,
  } = useBuyerMemory();

  const [showCompactSearch, setShowCompactSearch] = useState(false);
  const compactSearchRef = useRef<TextInput | null>(null);

  useEffect(() => {
    if (showCompactSearch) {
      setTimeout(() => compactSearchRef.current?.focus(), 80);
    }
  }, [showCompactSearch]);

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
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>Alıcı Bilgileri</Text>

      <View style={styles.buyerTypeRow}>
        <Pressable
          style={[
            styles.buyerTypeButton,
            form.buyerType === "person" && styles.buyerTypeButtonActive,
          ]}
          onPress={() => {
            form.setBuyerType("person");
            form.setVknTckn("11111111111");
            form.setAliciUnvan("");
          }}
          disabled={loading}
        >
          <Text
            style={[
              styles.buyerTypeText,
              form.buyerType === "person" && styles.buyerTypeTextActive,
            ]}
          >
            Şahıs
          </Text>
        </Pressable>

        <Pressable
          style={[
            styles.buyerTypeButton,
            form.buyerType === "corporate" && styles.buyerTypeButtonActive,
          ]}
          onPress={() => {
            form.setBuyerType("corporate");
            form.setVknTckn("1111111111");
            form.setAliciAdi("");
            form.setAliciSoyadi("");
          }}
          disabled={loading}
        >
          <Text
            style={[
              styles.buyerTypeText,
              form.buyerType === "corporate" && styles.buyerTypeTextActive,
            ]}
          >
            Kurumsal
          </Text>
        </Pressable>
      </View>

      <View style={{ marginTop: 10 }}>
        <View style={styles.cardHeaderRow}>
          <Text style={styles.cardTitle}>Son Kullanılan Alıcılar</Text>
          <Pressable
            style={styles.addSmallButton}
            onPress={() => setShowCompactSearch((s) => !s)}
          >
            <Text style={styles.addSmallButtonText}>Ara</Text>
          </Pressable>
        </View>

        {showCompactSearch && (
          <TextInput
            ref={compactSearchRef}
            style={[styles.input, styles.compactSearchInput]}
            placeholder="VKN/TCKN veya unvan ara"
            value={searchQuery}
            onChangeText={(t) => {
              setSearchQuery(t);
              searchBuyerList(t);
            }}
          />
        )}

        <FlatList
          horizontal
          data={recentBuyers}
          keyExtractor={(item) => item.id}
          showsHorizontalScrollIndicator={false}
          renderItem={({ item }) => (
            <Pressable
              style={styles.buyerChip}
              onPress={() => {
                selectBuyer(item, applyBuyerToForm);
              }}
            >
              <Text style={styles.buyerChipText}>{item.displayName}</Text>
            </Pressable>
          )}
        />
      </View>

      <TextInput
        style={styles.input}
        placeholder={form.buyerType === "corporate" ? "VKN" : "TCKN"}
        value={form.vknTckn}
        onChangeText={form.setVknTckn}
        keyboardType="number-pad"
        maxLength={form.buyerType === "corporate" ? 10 : 11}
      />

      {form.buyerType === "corporate" ? (
        <TextInput
          style={styles.input}
          placeholder="Alıcı Unvan"
          value={form.aliciUnvan}
          onChangeText={form.setAliciUnvan}
        />
      ) : (
        <>
          <TextInput
            style={styles.input}
            placeholder="Alıcı Adı"
            value={form.aliciAdi}
            onChangeText={form.setAliciAdi}
          />

          <TextInput
            style={styles.input}
            placeholder="Alıcı Soyadı"
            value={form.aliciSoyadi}
            onChangeText={form.setAliciSoyadi}
          />
        </>
      )}

      <TextInput
        style={styles.input}
        placeholder="Vergi Dairesi"
        value={form.vergiDairesi}
        onChangeText={form.setVergiDairesi}
      />
    </View>
  );
}
