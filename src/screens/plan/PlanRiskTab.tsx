import * as Crypto from "expo-crypto";
import React, { ReactNode, useEffect, useMemo, useState } from "react";
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg from "react-native-svg";

import { PlacementPlan, RiskTask, Score, equipmentCode } from "../../modules/plan/plan.types";
import { listPlans } from "../../modules/plan/planDb";
import { toIsoDate } from "../../modules/plan/planDocument";
import {
  BOLGE_ONERILERI,
  GIRIS_YERLERI,
  IS_ONERILERI,
  LEVEL_LABEL,
  ONLEMLER,
  RiskLevel,
  SIKLIK,
  ZARARLILAR,
  ZoneEquipment,
  ZoneView,
  addZone,
  assignEquipment,
  programOf,
  removeZone,
  riskOf,
  sentence,
  siklikInfo,
  updateRisk,
  updateZone,
  usedOptions,
  zoneViews,
} from "../../modules/plan/planRisk";
import { Button, Field, colors, radius, spacing, typography, useKeyboardInset } from "../../ui";
import { Chip, Section, styles as common } from "../treatment/common";
import { DateField } from "./DateField";
import { EquipmentSymbol } from "./EquipmentSymbol";
import { TextPromptModal } from "./TextPromptModal";

type Change = (change: (plan: PlacementPlan) => PlacementPlan) => void;
type Props = { plan: PlacementPlan; onChange: Change };

const LEVEL_COLOR: Record<RiskLevel, string> = { dusuk: "#d5eeda", orta: "#fdebb8", yuksek: "#f9d2cd" };
const DEFAULT_TASK_DAYS = 15;

/** Bölgelere göre risk tablosu; bölge ve ekipman krokiden gelir. */
export function PlanRiskTab({ plan, onChange }: Props) {
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardInset();
  const risk = riskOf(plan);
  const { zones, unassigned, hidden } = useMemo(() => zoneViews(plan), [plan]);
  const [openZone, setOpenZone] = useState<string | null>(null);
  const [otherPlans, setOtherPlans] = useState<PlacementPlan[]>([]);
  const [addingZone, setAddingZone] = useState(false);
  const [addingTask, setAddingTask] = useState(false);
  const [assigning, setAssigning] = useState<ZoneEquipment[] | null>(null);
  // "Yeni bölge" ekipman seçiminden açıldıysa, eklenince oraya verilecek ekipman.
  const [forNewZone, setForNewZone] = useState<string[]>([]);

  useEffect(() => {
    listPlans().then(setOtherPlans, () => undefined);
  }, []);

  const options = useMemo(() => {
    const plans = [plan, ...otherPlans];
    return {
      zararlilar: usedOptions(plans, "zararlilar", ZARARLILAR),
      giris: usedOptions(plans, "giris", GIRIS_YERLERI),
      onlemler: usedOptions(plans, "onlemler", ONLEMLER),
      isler: usedOptions(plans, "isler", IS_ONERILERI),
    };
  }, [plan, otherPlans]);

  const program = programOf(zones);
  const scored = zones.filter((z) => z.puan).length;

  function confirmRemove(zone: ZoneView) {
    Alert.alert(
      `${zone.ad} tablodan çıkarılsın mı?`,
      zone.manual ? "Bu bölge için yazdıklarınız silinir." : "Krokideki yazı kalır. Bölgeyi sonra geri ekleyebilirsiniz.",
      [
        { text: "Vazgeç", style: "cancel" },
        { text: "Çıkar", style: "destructive", onPress: () => onChange((p) => removeZone(p, zone.id)) },
      ]
    );
  }

  function openAddZone(equipment: string[]) {
    setAssigning(null);
    setForNewZone(equipment);
    setAddingZone(true);
  }

  function addNewZone(ad: string) {
    setAddingZone(false);
    const give = (p: PlacementPlan, zoneId: string) => (forNewZone.length ? assignEquipment(p, forNewZone, zoneId) : p);
    const back = hidden.find((h) => h.ad === ad);
    if (back) {
      onChange((p) => give(updateZone(p, back.id, { hidden: false }), back.id));
      return;
    }
    const id = Crypto.randomUUID();
    onChange((p) => give(addZone(p, id, ad), id));
    setOpenZone(id);
  }

  function addTask(is: string) {
    setAddingTask(false);
    const due = new Date();
    due.setDate(due.getDate() + DEFAULT_TASK_DAYS);
    const task: RiskTask = { id: Crypto.randomUUID(), is, sonTarih: toIsoDate(due) };
    onChange((p) => updateRisk(p, { isler: [...riskOf(p).isler, task] }));
  }

  const names = new Set(zones.map((z) => z.ad));

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: spacing.xl + keyboard }]}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={common.muted}>
          {zones.length
            ? `${scored} / ${zones.length} bölgeye puan verildi${program ? ` · ${siklikInfo(program).ziyaret}` : ""}`
            : "Krokiye oda adı yazınca bölgeler burada listelenir. İsterseniz elle de ekleyebilirsiniz."}
        </Text>

        {unassigned.length ? (
          <Pressable style={styles.warning} onPress={() => setAssigning(unassigned)} accessibilityRole="button">
            <Text style={styles.warningTitle}>Bölgesi belli olmayan ekipman</Text>
            <Codes items={unassigned} />
            <Text style={styles.warningText}>Bölgesini seçmek için dokunun.</Text>
          </Pressable>
        ) : null}

        {zones.map((zone) => (
          <ZoneCard
            key={zone.id}
            zone={zone}
            open={openZone === zone.id}
            options={options}
            onToggle={() => setOpenZone((o) => (o === zone.id ? null : zone.id))}
            onPatch={(patch) => onChange((p) => updateZone(p, zone.id, patch))}
            onEquipment={() => setAssigning(zone.equipment)}
            onRemove={() => confirmRemove(zone)}
          />
        ))}
        <Button title="+ Bölge ekle" variant="secondary" onPress={() => openAddZone([])} />

        <Section title="İşletme bilgileri">
          <Field
            label="Faaliyet"
            placeholder="Ör. Yemek üretimi ve servisi"
            value={risk.faaliyet}
            onChangeText={(faaliyet) => onChange((p) => updateRisk(p, { faaliyet }))}
          />
          <Field
            label="Çevre"
            placeholder="Ör. Cadde üstü, arkada ortak çöp alanı var"
            value={risk.cevre}
            onChangeText={(cevre) => onChange((p) => updateRisk(p, { cevre }))}
            multiline
          />
          <Field
            label="Son 12 ayda görülenler"
            placeholder="Ör. Depoda fare izi"
            value={risk.gecmis}
            onChangeText={(gecmis) => onChange((p) => updateRisk(p, { gecmis }))}
            multiline
          />
        </Section>

        <Section title="İşletmenin yapması gerekenler">
          {risk.isler.map((task) => (
            <View key={task.id} style={styles.task}>
              <View style={styles.taskHead}>
                <Text style={styles.taskText}>{task.is}</Text>
                <Pressable
                  hitSlop={12}
                  accessibilityRole="button"
                  accessibilityLabel={`${task.is}, sil`}
                  onPress={() => onChange((p) => updateRisk(p, { isler: riskOf(p).isler.filter((t) => t.id !== task.id) }))}
                >
                  <Text style={styles.delete}>Sil</Text>
                </Pressable>
              </View>
              <DateField
                label="Son tarih"
                value={task.sonTarih}
                onChange={(sonTarih) =>
                  onChange((p) =>
                    updateRisk(p, { isler: riskOf(p).isler.map((t) => (t.id === task.id ? { ...t, sonTarih } : t)) })
                  )
                }
              />
            </View>
          ))}
          <Button title="+ İş ekle" variant="secondary" onPress={() => setAddingTask(true)} />
        </Section>
      </ScrollView>

      <TextPromptModal
        visible={addingZone}
        title="Hangi bölge?"
        placeholder="Ör. Dış çevre"
        confirmTitle="Ekle"
        suggestions={Array.from(new Set([...hidden.map((h) => h.ad), ...BOLGE_ONERILERI])).filter((s) => !names.has(s))}
        onClose={() => setAddingZone(false)}
        onSubmit={addNewZone}
      />
      <TextPromptModal
        visible={addingTask}
        title="Ne yapılmalı?"
        placeholder="Ör. Kapı altına fırça takılması"
        confirmTitle="Ekle"
        suggestions={options.isler.filter((s) => !risk.isler.some((t) => t.is === s))}
        onClose={() => setAddingTask(false)}
        onSubmit={addTask}
      />
      <AssignModal
        items={assigning}
        zones={zones}
        bottomInset={insets.bottom}
        onClose={() => setAssigning(null)}
        onAddZone={openAddZone}
        onAssign={(keys, zoneId) => {
          setAssigning(null);
          onChange((p) => assignEquipment(p, keys, zoneId));
        }}
      />
    </View>
  );
}

function Codes({ items }: { items: ZoneEquipment[] }) {
  return (
    <View style={styles.codes}>
      {items.map(({ key, item }) => (
        <View key={key} style={styles.code}>
          <Svg width={22} height={22}>
            <EquipmentSymbol type={item.type} x={11} y={11} r={11} />
          </Svg>
          <Text style={styles.codeText}>{equipmentCode(item)}</Text>
        </View>
      ))}
    </View>
  );
}

type Options = { zararlilar: string[]; giris: string[]; onlemler: string[] };
type ZonePatch = Parameters<typeof updateZone>[2];

function ZoneCard({
  zone,
  open,
  options,
  onToggle,
  onPatch,
  onEquipment,
  onRemove,
}: {
  zone: ZoneView;
  open: boolean;
  options: Options;
  onToggle: () => void;
  onPatch: (patch: ZonePatch) => void;
  onEquipment: () => void;
  onRemove: () => void;
}) {
  return (
    <View style={common.card}>
      <Pressable onPress={onToggle} accessibilityRole="button" accessibilityState={{ expanded: open }} style={{ gap: spacing.xs }}>
        <View style={styles.zoneHead}>
          <Text style={styles.zoneName}>{zone.ad}</Text>
          <View style={[styles.badge, { backgroundColor: zone.seviye ? LEVEL_COLOR[zone.seviye] : colors.primarySoft }]}>
            <Text style={styles.badgeText}>{zone.seviye ? `${zone.puan} ${LEVEL_LABEL[zone.seviye]}` : "Puan verin"}</Text>
          </View>
        </View>
        <Text style={common.muted}>
          {[sentence(zone.zararlilar) || "Zararlı seçilmedi", sentence(zone.giris)].filter(Boolean).join(" · ")}
        </Text>
        {zone.siklik ? <Text style={common.muted}>{siklikInfo(zone.siklik).ad}</Text> : null}
        {zone.equipment.length ? <Codes items={zone.equipment} /> : <Text style={common.muted}>Ekipman yok</Text>}
      </Pressable>

      {open || !zone.puan ? (
        <>
          <ScoreRow
            label="Olasılık"
            hints={["Düşük", "Orta", "Yüksek"]}
            value={zone.olasilik}
            onChange={(olasilik) => onPatch({ olasilik })}
          />
          <ScoreRow label="Sonuç" hints={["Hafif", "Orta", "Ciddi"]} value={zone.sonuc} onChange={(sonuc) => onPatch({ sonuc })} />
        </>
      ) : null}

      {open ? (
        <>
          <Picker label="Zararlı" options={options.zararlilar} value={zone.zararlilar} onChange={(zararlilar) => onPatch({ zararlilar })} />
          <Picker label="Giriş ve barınma yeri" options={options.giris} value={zone.giris} onChange={(giris) => onPatch({ giris })} />
          <Picker
            label="Ek önlem (ekipman kendiliğinden yazılır)"
            options={options.onlemler}
            value={zone.onlemler}
            onChange={(onlemler) => onPatch({ onlemler })}
          />
          <Labeled label="Kontrol sıklığı">
            <View style={common.chipWrap}>
              {SIKLIK.map((s) => (
                <Chip key={s.key} label={s.ad} selected={zone.siklik === s.key} onPress={() => onPatch({ siklik: s.key })} />
              ))}
            </View>
          </Labeled>
          <View style={common.row}>
            <Button title="Tablodan çıkar" variant="ghost" onPress={onRemove} flex />
            {zone.equipment.length ? <Button title="Ekipmanı taşı" variant="ghost" onPress={onEquipment} flex /> : null}
          </View>
        </>
      ) : (
        <Pressable onPress={onToggle} hitSlop={8} accessibilityRole="button">
          <Text style={styles.link}>Düzenle</Text>
        </Pressable>
      )}
    </View>
  );
}

function Labeled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={{ gap: spacing.sm }}>
      <Text style={typography.label}>{label}</Text>
      {children}
    </View>
  );
}

function ScoreRow({
  label,
  hints,
  value,
  onChange,
}: {
  label: string;
  hints: [string, string, string];
  value?: Score;
  onChange: (value: Score) => void;
}) {
  return (
    <Labeled label={label}>
      <View style={common.row}>
        {([1, 2, 3] as const).map((score) => (
          <Pressable
            key={score}
            onPress={() => onChange(score)}
            style={[styles.score, value === score && styles.scoreSelected]}
            accessibilityRole="button"
            accessibilityLabel={`${label} ${score}, ${hints[score - 1]}`}
            accessibilityState={{ selected: value === score }}
          >
            <Text style={[styles.scoreNo, value === score && { color: colors.primary }]}>{score}</Text>
            <Text style={styles.scoreHint}>{hints[score - 1]}</Text>
          </Pressable>
        ))}
      </View>
    </Labeled>
  );
}

/** Çoktan seçmeli hazır seçenekler; listede olmayan elle yazılır. */
function Picker({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: string[];
  value: string[];
  onChange: (value: string[]) => void;
}) {
  const [typing, setTyping] = useState(false);
  const all = Array.from(new Set([...options, ...value]));
  return (
    <Labeled label={label}>
      <View style={common.chipWrap}>
        {all.map((option) => {
          const selected = value.includes(option);
          return (
            <Chip
              key={option}
              label={option}
              selected={selected}
              onPress={() => onChange(selected ? value.filter((v) => v !== option) : [...value, option])}
            />
          );
        })}
        <Chip label="+ Diğer" onPress={() => setTyping(true)} />
      </View>
      <TextPromptModal
        visible={typing}
        title={label}
        placeholder="Yazın"
        confirmTitle="Ekle"
        suggestions={[]}
        onClose={() => setTyping(false)}
        onSubmit={(text) => {
          setTyping(false);
          if (!value.includes(text)) onChange([...value, text]);
        }}
      />
    </Labeled>
  );
}

/** Ekipmanları seçip bir bölgeye verir. */
function AssignModal({
  items,
  zones,
  bottomInset,
  onClose,
  onAddZone,
  onAssign,
}: {
  items: ZoneEquipment[] | null;
  zones: ZoneView[];
  bottomInset: number;
  onClose: () => void;
  onAddZone: (keys: string[]) => void;
  onAssign: (keys: string[], zoneId: string) => void;
}) {
  const [selected, setSelected] = useState<string[]>([]);

  useEffect(() => {
    setSelected(items?.map((i) => i.key) ?? []);
  }, [items]);

  return (
    <Modal visible={items !== null} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Kapat" />
      <View style={[styles.sheet, { paddingBottom: spacing.lg + bottomInset }]}>
        <Text style={typography.title}>Hangi ekipman hangi bölgede?</Text>
        <Labeled label="Ekipman">
          <View style={common.chipWrap}>
            {items?.map(({ key, item }) => (
              <Chip
                key={key}
                label={equipmentCode(item)}
                selected={selected.includes(key)}
                onPress={() => setSelected((s) => (s.includes(key) ? s.filter((k) => k !== key) : [...s, key]))}
              />
            ))}
          </View>
        </Labeled>
        <Labeled label={selected.length ? "Bölgeye dokunun" : "Önce ekipman seçin"}>
          <ScrollView style={{ maxHeight: 260 }} contentContainerStyle={common.chipWrap}>
            {zones.map((z) => (
              <Chip key={z.id} label={z.ad} onPress={() => selected.length && onAssign(selected, z.id)} />
            ))}
            <Chip label="+ Yeni bölge" onPress={() => onAddZone(selected)} />
          </ScrollView>
        </Labeled>
        <Button title="Vazgeç" variant="ghost" onPress={onClose} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, paddingTop: spacing.sm, gap: spacing.md },
  warning: {
    backgroundColor: "#fff6e0",
    borderColor: "#f0c36a",
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  warningTitle: { fontWeight: "800", color: "#7a4b00" },
  warningText: { color: "#7a4b00" },
  codes: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  code: { flexDirection: "row", alignItems: "center", gap: 3 },
  codeText: { fontWeight: "700", color: colors.text },
  zoneHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  zoneName: { flex: 1, fontSize: 17, fontWeight: "800", color: colors.text },
  badge: { borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
  badgeText: { fontSize: 13, fontWeight: "800", color: colors.text },
  score: {
    flex: 1,
    minHeight: 52,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  scoreSelected: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  scoreNo: { fontSize: 17, fontWeight: "800", color: colors.text },
  scoreHint: { fontSize: 12, color: colors.textMuted },
  link: { color: colors.primary, fontWeight: "700" },
  delete: { color: colors.danger, fontWeight: "700" },
  task: { gap: spacing.sm, paddingBottom: spacing.md, borderBottomWidth: 1, borderColor: colors.border },
  taskHead: { flexDirection: "row", gap: spacing.md, justifyContent: "space-between" },
  taskText: { flex: 1, fontWeight: "600", color: colors.text },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.35)" },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
});
