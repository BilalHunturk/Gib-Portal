import { useFocusEffect } from "@react-navigation/native";
import * as Crypto from "expo-crypto";
import React, { useCallback, useMemo, useState } from "react";
import { Alert, FlatList, Pressable, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { searchBuyers } from "../../modules/buyers/buyerRepository";
import { EQUIPMENT, PlacementPlan } from "../../modules/plan/plan.types";
import { createPlan, deletePlan, initPlanTables, listPlans, savePlan } from "../../modules/plan/planDb";
import { deletePlanFiles } from "../../modules/plan/planPdf";
import { initTreatmentTables, listForms } from "../../modules/treatment/treatmentDb";
import { Button, colors, spacing } from "../../ui";
import { ScreenHeader, styles } from "../treatment/common";
import { TextPromptModal } from "./TextPromptModal";

type Props = { onBack: () => void; onOpenPlan: (planId: string) => void };

function equipmentSummary(plan: PlacementPlan): string {
  const all = plan.sections.flatMap((s) => s.drawing.equipment);
  const parts = EQUIPMENT.map((e) => ({ ad: e.kisaAd, n: all.filter((x) => x.type === e.type).length })).filter((x) => x.n);
  return parts.length ? parts.map((x) => `${x.n} ${x.ad}`).join(" · ") : "Henüz ekipman yok";
}

/** Daha önce form yazılan veya fatura kesilen müşterilerin adları. */
async function knownCustomers(): Promise<string[]> {
  await initTreatmentTables();
  const [forms, buyers] = await Promise.all([listForms(), searchBuyers("", 200)]);
  const names = [...forms.map((f) => f.musteriAdi), ...buyers.map((b) => b.displayName)];
  return Array.from(new Set(names.map((n) => n?.trim()).filter((n): n is string => Boolean(n))));
}

export function PlanListScreen({ onBack, onOpenPlan }: Props) {
  const insets = useSafeAreaInsets();
  const [plans, setPlans] = useState<PlacementPlan[]>([]);
  const [customers, setCustomers] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    await initPlanTables();
    setPlans(await listPlans());
    setCustomers(await knownCustomers().catch(() => []));
  }, []);

  useFocusEffect(
    useCallback(() => {
      load().catch((err) => Alert.alert("Hata", String(err?.message ?? err)));
    }, [load])
  );

  const visible = useMemo(() => {
    const q = query.trim().toLocaleLowerCase("tr");
    return plans.filter((p) => p.musteriAdi.toLocaleLowerCase("tr").includes(q));
  }, [plans, query]);

  async function create(musteriAdi: string) {
    setCreating(false);
    try {
      const plan = createPlan(Crypto.randomUUID(), musteriAdi, new Date());
      await savePlan(plan);
      onOpenPlan(plan.id);
    } catch (err: any) {
      Alert.alert("Plan oluşturulamadı", err?.message ?? String(err));
    }
  }

  function confirmDelete(plan: PlacementPlan) {
    Alert.alert("Planı sil", `"${plan.musteriAdi}" planı, risk tablosu${plan.pdfs?.length ? ` ve ${plan.pdfs.length} PDF'i` : ""} kalıcı olarak silinecek. Bu işlem geri alınamaz.`, [
      { text: "Vazgeç", style: "cancel" },
      {
        text: "Sil",
        style: "destructive",
        onPress: () => {
          deletePlan(plan.id)
            .then(() => deletePlanFiles(plan.id))
            .then(load)
            .catch((err) => Alert.alert("Silinemedi", String(err?.message ?? err)));
        },
      },
    ]);
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top + spacing.md }]}>
      <ScreenHeader title="Risk Analizi ve Kroki" subtitle={`${plans.length} plan`} onBack={onBack} />

      <FlatList
        data={visible}
        keyExtractor={(p) => p.id}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <TextInput
            style={styles.input}
            placeholder="Müşteri ara"
            placeholderTextColor={colors.textSubtle}
            value={query}
            onChangeText={setQuery}
            autoCorrect={false}
          />
        }
        renderItem={({ item }) => (
          <Pressable style={[styles.card, { gap: spacing.xs }]} onPress={() => onOpenPlan(item.id)}>
            <View style={[styles.row, { justifyContent: "space-between" }]}>
              <Text style={styles.muted}>{new Date(item.updatedAt).toLocaleDateString("tr-TR")}</Text>
              <Pressable onPress={() => confirmDelete(item)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Planı sil">
                <Text style={{ color: colors.danger, fontWeight: "700" }}>Sil</Text>
              </Pressable>
            </View>
            <Text style={{ fontSize: 16, fontWeight: "800", color: colors.text }} numberOfLines={2}>
              {item.musteriAdi}
            </Text>
            <Text style={styles.muted}>{equipmentSummary(item)}</Text>
          </Pressable>
        )}
        ListEmptyComponent={
          <Text style={[styles.muted, { textAlign: "center", marginTop: spacing.xl }]}>
            {plans.length ? "Aramaya uyan plan yok." : "Henüz plan yok. İlk planı çizin."}
          </Text>
        }
      />

      <View style={[styles.bottomBar, { bottom: insets.bottom + spacing.lg }]}>
        <Button title="+ Yeni plan" onPress={() => setCreating(true)} flex />
      </View>

      <TextPromptModal
        visible={creating}
        title="Hangi müşteri için?"
        placeholder="Müşteri adı"
        confirmTitle="Çizime başla"
        suggestions={customers}
        filterSuggestions
        onClose={() => setCreating(false)}
        onSubmit={create}
      />
    </View>
  );
}
