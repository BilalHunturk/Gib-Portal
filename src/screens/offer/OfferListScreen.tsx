import { useFocusEffect } from "@react-navigation/native";
import React, { useCallback, useMemo, useState } from "react";
import { Alert, FlatList, Pressable, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { requestBackup } from "../../modules/backup/driveBackup";
import { knownCustomers } from "../../modules/customers/knownCustomers";
import { startOffer } from "../../modules/offer/newOffer";
import type { Offer } from "../../modules/offer/offer.types";
import { deleteOffer, initOfferTables, listOffers } from "../../modules/offer/offerDb";
import { priceOf } from "../../modules/offer/offerRules";
import { formatTrDate } from "../../modules/treatment/formHtml";
import { Button, colors, spacing } from "../../ui";
import { formatTrMoney } from "../../utils/money";
import { TextPromptModal } from "../plan/TextPromptModal";
import { ScreenHeader, styles } from "../treatment/common";
import { trLower } from "../../utils/trText";

type Props = { onBack: () => void; onOpenOffer: (offerId: string) => void; onOpenText: () => void };

export function OfferListScreen({ onBack, onOpenOffer, onOpenText }: Props) {
  const insets = useSafeAreaInsets();
  const [offers, setOffers] = useState<Offer[]>([]);
  const [customers, setCustomers] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    await initOfferTables();
    setOffers(await listOffers());
    requestBackup(); // düzenlemeden dönüşte de buradan geçilir
    setCustomers(await knownCustomers().catch(() => []));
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

  async function create(musteriAdi: string) {
    setCreating(false);
    try {
      onOpenOffer((await startOffer(musteriAdi)).id);
    } catch (err: any) {
      Alert.alert("Teklif oluşturulamadı", err?.message ?? String(err));
    }
  }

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
    <View style={[styles.screen, { paddingTop: insets.top + spacing.md }]}>
      <ScreenHeader
        title="Teklifler"
        subtitle={`${offers.length} teklif`}
        onBack={onBack}
        right={<Button title="Teklif metni" variant="ghost" size="sm" onPress={onOpenText} />}
      />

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

      <View style={[styles.bottomBar, { bottom: insets.bottom + spacing.lg }]}>
        <Button title="+ Yeni teklif" onPress={() => setCreating(true)} flex />
      </View>

      <TextPromptModal
        visible={creating}
        title="Hangi müşteri için?"
        placeholder="Müşteri adı"
        confirmTitle="Teklifi hazırla"
        suggestions={customers}
        filterSuggestions
        onClose={() => setCreating(false)}
        onSubmit={create}
      />
    </View>
  );
}
