import { useFocusEffect } from "@react-navigation/native";
import React, { useCallback, useMemo, useState } from "react";
import { Alert, FlatList, Pressable, Text, TextInput, View } from "react-native";

import { requestBackup } from "../../modules/backup/driveBackup";
import type { Offer } from "../../modules/offer/offer.types";
import { deleteOffer, initOfferTables, listOffers } from "../../modules/offer/offerDb";
import { priceOf } from "../../modules/offer/offerRules";
import { formatTrDate } from "../../modules/treatment/formHtml";
import { Button, colors, spacing } from "../../ui";
import { formatTrMoney } from "../../utils/money";
import { NewDocumentPrompt } from "../documents/NewDocumentPrompt";
import { styles } from "../treatment/common";
import { trLower } from "../../utils/trText";

type Props = { onOpenOffer: (offerId: string) => void };

/** Belgeler sekmesinin teklif bölümü. */
export function OfferListScreen({ onOpenOffer }: Props) {
  const [offers, setOffers] = useState<Offer[]>([]);
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    await initOfferTables();
    setOffers(await listOffers());
    requestBackup(); // düzenlemeden dönüşte de buradan geçilir
  }, []);

  useFocusEffect(
    useCallback(() => {
      load().catch((err) => Alert.alert("Hata", String(err?.message ?? err)));
    }, [load])
  );

  const visible = useMemo(() => {
    const q = trLower(query.trim());
    return offers.filter((o) => trLower(`${o.musteriAdi} ${o.no ?? ""}`).includes(q));
  }, [offers, query]);

  function confirmDelete(offer: Offer) {
    Alert.alert("Teklifi sil", `"${offer.musteriAdi}" teklifi kalıcı olarak silinecek. Bu işlem geri alınamaz.`, [
      { text: "Vazgeç", style: "cancel" },
      {
        text: "Sil",
        style: "destructive",
        onPress: () => {
          deleteOffer(offer.id)
            .then(load)
            .catch((err) => Alert.alert("Silinemedi", String(err?.message ?? err)));
        },
      },
    ]);
  }

  return (
    <View style={styles.screen}>
      <FlatList
        data={visible}
        keyExtractor={(o) => o.id}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <TextInput
            style={styles.input}
            placeholder="Müşteri veya teklif no ara"
            placeholderTextColor={colors.textSubtle}
            value={query}
            onChangeText={setQuery}
            autoCorrect={false}
          />
        }
        renderItem={({ item }) => {
          const total = priceOf(item).toplam;
          return (
            <Pressable style={[styles.card, { gap: spacing.xs }]} onPress={() => onOpenOffer(item.id)}>
              <View style={[styles.row, { justifyContent: "space-between" }]}>
                <Text style={styles.muted}>
                  {item.no ?? "Hazırlanıyor"} · {formatTrDate(item.tarih)}
                </Text>
                <Pressable onPress={() => confirmDelete(item)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Teklifi sil">
                  <Text style={{ color: colors.danger, fontWeight: "700" }}>Sil</Text>
                </Pressable>
              </View>
              <Text style={{ fontSize: 16, fontWeight: "800", color: colors.text }} numberOfLines={2}>
                {item.musteriAdi}
              </Text>
              <Text style={styles.muted}>{total ? `${formatTrMoney(total)} TL (KDV dahil)` : "Fiyat yazılmadı"}</Text>
            </Pressable>
          );
        }}
        ListEmptyComponent={
          <Text style={[styles.muted, { textAlign: "center", marginTop: spacing.xl }]}>
            {offers.length ? "Aramaya uyan teklif yok." : "Henüz teklif yok."}
          </Text>
        }
      />

      <View style={[styles.bottomBar, { bottom: spacing.lg }]}>
        <Button title="+ Yeni teklif" onPress={() => setCreating(true)} flex />
      </View>

      <NewDocumentPrompt kind={creating ? "offer" : null} onClose={() => setCreating(false)} onOpenOffer={onOpenOffer} />
    </View>
  );
}
