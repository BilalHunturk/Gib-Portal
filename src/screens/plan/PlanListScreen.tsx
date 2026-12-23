import { useFocusEffect } from "@react-navigation/native";
import dayjs from "dayjs";
import React, { useCallback, useMemo, useState } from "react";
import { Alert, FlatList, Pressable, Text, TextInput, View } from "react-native";

import { requestBackup } from "../../modules/backup/driveBackup";
import { EQUIPMENT, PlacementPlan } from "../../modules/plan/plan.types";
import { deletePlan, initPlanTables, listPlans } from "../../modules/plan/planDb";
import { deletePlanFiles } from "../../modules/plan/planPdf";
import { Button, colors, spacing } from "../../ui";
import { NewDocumentPrompt } from "../documents/NewDocumentPrompt";
import { styles } from "../treatment/common";
import { trLower } from "../../utils/trText";

type Props = { onOpenPlan: (planId: string) => void };

function equipmentSummary(plan: PlacementPlan): string {
  const all = plan.sections.flatMap((s) => s.drawing.equipment);
  const parts = EQUIPMENT.map((e) => ({ ad: e.kisaAd, n: all.filter((x) => x.type === e.type).length })).filter((x) => x.n);
  return parts.length ? parts.map((x) => `${x.n} ${x.ad}`).join(" · ") : "Henüz ekipman yok";
}

/** Belgeler sekmesinin risk analizi bölümü. */
export function PlanListScreen({ onOpenPlan }: Props) {
  const [plans, setPlans] = useState<PlacementPlan[]>([]);
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    await initPlanTables();
    setPlans(await listPlans());
    requestBackup(); // düzenlemeden dönüşte de buradan geçilir
  }, []);

  useFocusEffect(
    useCallback(() => {
      load().catch((err) => Alert.alert("Hata", String(err?.message ?? err)));
    }, [load])
  );

  const visible = useMemo(() => {
    const q = trLower(query.trim());
    return plans.filter((p) => trLower(p.musteriAdi).includes(q));
  }, [plans, query]);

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
    <View style={styles.screen}>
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
              <Text style={styles.muted}>{dayjs(item.updatedAt).format("DD.MM.YYYY")}</Text>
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
            {plans.length ? "Aramaya uyan plan yok." : "Henüz risk analizi yok. İlk krokiyi çizin."}
          </Text>
        }
      />

      <View style={[styles.bottomBar, { bottom: spacing.lg }]}>
        <Button title="+ Yeni risk analizi" onPress={() => setCreating(true)} flex />
      </View>

      <NewDocumentPrompt kind={creating ? "plan" : null} onClose={() => setCreating(false)} onOpenPlan={onOpenPlan} />
    </View>
  );
}
