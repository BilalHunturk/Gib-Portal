import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg from "react-native-svg";

import {
  EQUIPMENT,
  EquipmentType,
  LABEL_SUGGESTIONS,
  PlacementPlan,
  PlanDrawing,
  equipmentCode,
  equipmentInfo,
} from "../../modules/plan/plan.types";
import { getPlan, initPlanTables, savePlan } from "../../modules/plan/planDb";
import {
  ItemRef,
  addDoor,
  addEquipment,
  addLabel,
  canFinish,
  deleteItem,
  finishChain,
  hitTest,
  moveItem,
  removeLastPoint,
  restoreDrawing,
  setLabelText,
  tapWall,
} from "../../modules/plan/planDrawing";
import { Point, nearestWall } from "../../modules/plan/planSnap";
import { Button, SegmentedControl, colors, radius, spacing, typography } from "../../ui";
import { ScreenHeader } from "../treatment/common";
import { EquipmentSymbol } from "./EquipmentSymbol";
import { CanvasView, PlanCanvas } from "./PlanCanvas";
import { PlanPdfTab } from "./PlanPdfTab";
import { PlanRiskTab } from "./PlanRiskTab";
import { TextPromptModal } from "./TextPromptModal";

type Tab = "kroki" | "risk" | "pdf";

const TABS: Array<{ value: Tab; label: string }> = [
  { value: "kroki", label: "Kroki" },
  { value: "risk", label: "Risk" },
  { value: "pdf", label: "PDF" },
];

type Tool = "wall" | "door" | "label" | "equipment" | "delete";

const TOOLS: Array<{ key: Tool; label: string }> = [
  { key: "wall", label: "Duvar" },
  { key: "door", label: "Kapı" },
  { key: "label", label: "Yazı" },
  { key: "equipment", label: "Ekipman" },
  { key: "delete", label: "Sil" },
];

const MAX_HISTORY = 100;

function hintFor(tool: Tool, d: PlanDrawing, type: EquipmentType): string {
  switch (tool) {
    case "wall":
      if (d.chain.length) {
        return canFinish(d) ? "Sonraki köşeye dokunun; bitince Tamamla'ya basın." : "Sonraki köşeye dokunun.";
      }
      return d.walls.length
        ? "Yeni oda için bir köşeye veya kenara dokunun. Duvarı veya köşeyi basılı tutup kaydırabilirsiniz."
        : "Dış duvarın köşelerine sırayla dokunun.";
    case "door":
      return "Kapının olduğu duvara dokunun.";
    case "label":
      return "Adını yazmak istediğiniz yere dokunun.";
    case "equipment":
      return `${equipmentInfo(type).ad}: konulan her yere dokunun. Taşımak için basılı tutun.`;
    case "delete":
      return "Silmek istediğiniz şeye dokunun.";
  }
}

type LabelPrompt = { at: Point; id?: string; text: string };

export function PlanEditorScreen({ planId, onBack }: { planId: string; onBack: () => void }) {
  const insets = useSafeAreaInsets();
  const [plan, setPlan] = useState<PlacementPlan | null>(null);
  const [preview, setPreview] = useState<PlanDrawing | null>(null);
  const [tab, setTab] = useState<Tab>("kroki");
  const [tool, setTool] = useState<Tool>("wall");
  const [type, setType] = useState<EquipmentType>("canli");
  const [labelPrompt, setLabelPrompt] = useState<LabelPrompt | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [history, setHistory] = useState<PlanDrawing[]>([]);
  // Aynı karede gelen iki dokunuş da güncel çizimin üstüne işlensin.
  const current = useRef<PlacementPlan | null>(null);
  /** Risk ve PDF sekmesinden dönünce kroki bırakıldığı yakınlık ve yerde açılsın. */
  const canvasView = useRef<CanvasView | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      await initPlanTables();
      const found = await getPlan(planId);
      if (!alive) return;
      if (!found) throw new Error("Plan bulunamadı");
      current.current = found;
      setPlan(found);
    })().catch((err) => {
      if (!alive) return;
      Alert.alert("Plan açılamadı", String(err?.message ?? err));
      onBack();
    });
    return () => {
      alive = false;
    };
  }, [planId]);

  function store(next: PlacementPlan): Promise<PlacementPlan> {
    const stamped = { ...next, updatedAt: new Date().toISOString() };
    current.current = stamped;
    setPlan(stamped);
    return savePlan(stamped).then(
      () => {
        setSaveError("");
        return stamped;
      },
      (err) => {
        setSaveError(`Kaydedilemedi: ${err?.message ?? err}`);
        throw err;
      }
    );
  }

  /** Hata ekrandaki satırda gösterilir; sonucu beklemeyen değişiklikler için. */
  function update(change: (p: PlacementPlan) => PlacementPlan) {
    store(change(current.current!)).catch(() => undefined);
  }

  const latest = () => current.current!.sections[0].drawing;

  function setDrawing(drawing: PlanDrawing) {
    update((p) => ({ ...p, sections: [{ ...p.sections[0], drawing }, ...p.sections.slice(1)] }));
  }

  function apply(change: (d: PlanDrawing) => PlanDrawing) {
    const before = latest();
    const after = change(before);
    if (after === before) return;
    setHistory((h) => [...h, before].slice(-MAX_HISTORY));
    setDrawing(after);
  }

  function undo() {
    const before = history[history.length - 1];
    if (before) {
      setHistory((h) => h.slice(0, -1));
      setDrawing(restoreDrawing(before, latest()));
    } else {
      // Plan yeniden açıldı, geçmiş yok: yarım şekil yine nokta nokta geri alınır.
      setDrawing(removeLastPoint(latest()));
    }
  }

  function tap(at: Point, tol: number) {
    const d = latest();
    const hit = hitTest(d, at, tol);

    if (tool === "wall") {
      apply((x) => tapWall(x, at, tol));
    } else if (tool === "door") {
      apply((x) => addDoor(x, at, tol));
    } else if (tool === "label") {
      const existing = hit?.kind === "label" ? d.labels.find((l) => l.id === hit.id) : undefined;
      setLabelPrompt({ at, id: existing?.id, text: existing?.text ?? "" });
    } else if (tool === "equipment") {
      const existing = hit?.kind === "equipment" ? d.equipment.find((e) => e.id === hit.id) : undefined;
      if (existing) {
        Alert.alert(
          `${equipmentCode(existing)} · ${equipmentInfo(existing.type).ad}`,
          "Taşımak için basılı tutup sürükleyin.",
          [
            { text: "Kapat", style: "cancel" },
            {
              text: "Sil",
              style: "destructive",
              onPress: () => apply((x) => deleteItem(x, { kind: "equipment", id: existing.id })),
            },
          ]
        );
        return;
      }
      const all = current.current!.sections.flatMap((s) => s.drawing.equipment);
      apply((x) => addEquipment(x, type, at, all));
    } else if (hit) {
      // Köşe tek başına silinmez; köşeye dokununca en yakın duvar hedeflenir.
      const wallId = hit.kind === "node" ? nearestWall(d, at, tol) : null;
      apply((x) => deleteItem(x, wallId ? { kind: "wall", id: wallId } : hit));
    }
  }

  function move(item: ItemRef, at: Point, tol: number, done: boolean) {
    if (done) {
      setPreview(null);
      apply((d) => moveItem(d, item, at, tol));
    } else {
      setPreview(moveItem(latest(), item, at, tol));
    }
  }

  if (!plan) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  const saved = plan.sections[0].drawing;

  return (
    <View style={[styles.screen, { paddingTop: insets.top + spacing.sm, paddingBottom: insets.bottom + spacing.sm }]}>
      <ScreenHeader
        title={plan.musteriAdi}
        subtitle={plan.belge?.no ?? "Risk analizi ve yerleşim planı"}
        onBack={onBack}
        right={
          <Pressable onPress={() => setRenaming(true)} hitSlop={12} accessibilityRole="button">
            <Text style={styles.link}>Adı değiştir</Text>
          </Pressable>
        }
      />
      <View style={styles.tabs}>
        <SegmentedControl options={TABS} value={tab} onChange={setTab} />
      </View>
      {saveError || tab === "kroki" ? (
        <Text style={[styles.hint, saveError ? styles.error : null]}>{saveError || hintFor(tool, saved, type)}</Text>
      ) : null}

      {tab === "risk" ? <PlanRiskTab plan={plan} onChange={update} /> : null}
      {tab === "pdf" ? (
        <PlanPdfTab plan={plan} onSave={(change) => store(change(current.current!))} onGoToRisk={() => setTab("risk")} />
      ) : null}
      {tab === "kroki" ? (
        <>
          <PlanCanvas
            drawing={preview ?? saved}
            showNodes={tool === "wall"}
            onTap={tap}
            onMove={move}
            onMoveCancel={() => setPreview(null)}
            lastView={canvasView}
          />

          <View style={styles.panel}>
            {tool === "equipment" ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.equipmentRow}>
                {EQUIPMENT.map((e) => {
                  const count = saved.equipment.filter((x) => x.type === e.type).length;
                  return (
                    <Pressable
                      key={e.type}
                      onPress={() => setType(e.type)}
                      style={[styles.equipment, type === e.type && styles.selected]}
                      accessibilityRole="button"
                      accessibilityLabel={e.ad}
                      accessibilityState={{ selected: type === e.type }}
                    >
                      <Svg width={28} height={28}>
                        <EquipmentSymbol type={e.type} x={14} y={14} r={14} />
                      </Svg>
                      <Text style={styles.equipmentText}>{count ? `${e.kisaAd} (${count})` : e.kisaAd}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}

            <View style={styles.row}>
              <Button title="Geri al" variant="ghost" onPress={undo} disabled={!history.length && !saved.chain.length} flex />
              <Button title="Tamamla" variant="success" onPress={() => apply(finishChain)} disabled={!canFinish(saved)} flex />
            </View>

            <View style={styles.row}>
              {TOOLS.map((t) => (
                <Pressable
                  key={t.key}
                  onPress={() => setTool(t.key)}
                  style={[styles.tool, tool === t.key && styles.selected]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: tool === t.key }}
                >
                  <Text numberOfLines={1} style={[styles.toolText, tool === t.key && { color: colors.primary }]}>
                    {t.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        </>
      ) : null}

      <TextPromptModal
        visible={labelPrompt !== null}
        title="Burası neresi?"
        placeholder="Ör. Hamur odası"
        confirmTitle="Yaz"
        initialValue={labelPrompt?.text}
        suggestions={LABEL_SUGGESTIONS}
        onClose={() => setLabelPrompt(null)}
        onSubmit={(text) => {
          if (!labelPrompt) return;
          const { id, at } = labelPrompt;
          setLabelPrompt(null);
          apply((d) => (id ? setLabelText(d, id, text) : addLabel(d, at, text)));
        }}
      />
      <TextPromptModal
        visible={renaming}
        title="Müşteri adı"
        placeholder="Müşteri adı"
        confirmTitle="Kaydet"
        initialValue={plan.musteriAdi}
        suggestions={[]}
        onClose={() => setRenaming(false)}
        onSubmit={(musteriAdi) => {
          setRenaming(false);
          update((p) => ({ ...p, musteriAdi }));
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  loading: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.background },
  link: { color: colors.primary, fontWeight: "700" },
  tabs: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  hint: {
    ...typography.hint,
    fontSize: 13,
    minHeight: 38,
    color: colors.textMuted,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xs,
  },
  error: { color: colors.danger, fontWeight: "700" },
  panel: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    gap: spacing.sm,
    borderTopWidth: 1,
    borderColor: colors.border,
  },
  row: { flexDirection: "row", gap: spacing.sm },
  tool: {
    flex: 1,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  toolText: { fontSize: 13, fontWeight: "700", color: colors.text },
  selected: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  equipmentRow: { gap: spacing.sm },
  equipment: {
    minWidth: 70,
    minHeight: 56,
    paddingHorizontal: spacing.sm,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  equipmentText: { fontSize: 12, fontWeight: "700", color: colors.text },
});
