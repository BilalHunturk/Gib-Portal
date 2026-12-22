import { useFocusEffect } from "@react-navigation/native";
import * as Clipboard from "expo-clipboard";
import React, { useCallback, useRef, useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg from "react-native-svg";

import type { Offer, OfferText } from "../../modules/offer/offer.types";
import { getOffer, getOfferText, initOfferTables, reserveOfferNo, saveOffer } from "../../modules/offer/offerDb";
import { createOfferPdf } from "../../modules/offer/offerPdf";
import { applyPlan, equipmentTotal, offerErrors, offerMessage, planFor, priceOf, sameText } from "../../modules/offer/offerRules";
import { EQUIPMENT, EquipmentType, PlacementPlan } from "../../modules/plan/plan.types";
import { initPlanTables, listPlans } from "../../modules/plan/planDb";
import { SIKLIK, ZARARLILAR } from "../../modules/plan/planRisk";
import { formatTrDate } from "../../modules/treatment/formHtml";
import { getFirmProfile } from "../../modules/treatment/treatmentDb";
import { Button, Field, SegmentedControl, colors, radius, spacing, useKeyboardInset } from "../../ui";
import { formatTrMoney } from "../../utils/money";
import { openPdfFile, sharePdfFile } from "../../utils/pdfActions";
import { DateField } from "../plan/DateField";
import { EquipmentSymbol } from "../plan/EquipmentSymbol";
import { TextPromptModal } from "../plan/TextPromptModal";
import { Chip, ScreenHeader, Section, styles as common } from "../treatment/common";

type Props = { offerId: string; onBack: () => void; onOpenText: () => void };

/** Teklifin yalnızca değişen bilgileri; sabit metin ayrı ekrandadır. Her değişiklik kaydedilir. */
export function OfferScreen({ offerId, onBack, onOpenText }: Props) {
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardInset();
  const [offer, setOffer] = useState<Offer | null>(null);
  const [plan, setPlan] = useState<PlacementPlan>();
  const [template, setTemplate] = useState<OfferText | null>(null);
  const [busy, setBusy] = useState<"open" | "share" | null>(null);
  const [addingPest, setAddingPest] = useState(false);
  const latest = useRef<Offer | null>(null);
  const saveFailed = useRef(false);

  useFocusEffect(
    useCallback(() => {
      (async () => {
        await initOfferTables();
        await initPlanTables();
        const found = await getOffer(offerId);
        if (!found) throw new Error("Teklif bulunamadı.");
        latest.current = found;
        setOffer(found);
        setPlan(planFor(await listPlans(), found.musteriAdi));
        setTemplate(await getOfferText());
      })().catch((err) => Alert.alert("Teklif açılamadı", String(err?.message ?? err)));
    }, [offerId])
  );

  async function change(patch: Partial<Offer>) {
    if (!latest.current) return;
    const next = { ...latest.current, ...patch, updatedAt: new Date().toISOString() };
    latest.current = next;
    setOffer(next);
    try {
      await saveOffer(next);
      saveFailed.current = false;
    } catch (err: any) {
      // Her tuşta uyarı çıkmasın.
      if (!saveFailed.current) Alert.alert("Kaydedilemedi", err?.message ?? String(err));
      saveFailed.current = true;
      throw err;
    }
  }
  const set = (patch: Partial<Offer>) => void change(patch).catch(() => undefined);

  if (!offer) {
    return (
      <View style={[common.screen, { paddingTop: insets.top + spacing.md }]}>
        <ScreenHeader title="Teklif" onBack={onBack} />
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  const price = priceOf(offer);
  const periodic = offer.tur === "aylik";
  const pests = Array.from(new Set([...ZARARLILAR, ...offer.zararlilar]));

  const togglePest = (z: string) =>
    set({ zararlilar: offer.zararlilar.includes(z) ? offer.zararlilar.filter((x) => x !== z) : [...offer.zararlilar, z] });

  function setCount(type: EquipmentType, adet: number) {
    set({ ekipman: { ...latest.current!.ekipman, [type]: Math.max(0, adet) } });
  }

  function fillFromPlan() {
    if (!plan || !latest.current) return;
    const { ekipman, zararlilar, siklik } = applyPlan(latest.current, plan);
    set({ ekipman, zararlilar, siklik });
  }

  async function pdf(action: "open" | "share") {
    const errors = offerErrors(latest.current!);
    if (errors.length) {
      Alert.alert("Teklifte eksik var", errors.map((m) => `• ${m}`).join("\n"));
      return;
    }
    setBusy(action);
    try {
      // Numara PDF'ten önce kaydedilir; üretim yarıda kalırsa yenisi harcanmaz.
      if (!latest.current!.no) await change({ no: await reserveOfferNo(new Date().getFullYear()) });
      const uri = await createOfferPdf(latest.current!, await getFirmProfile());
      await (action === "open" ? openPdfFile(uri) : sharePdfFile(uri, "Teklifi paylaş"));
    } catch (err: any) {
      Alert.alert("PDF oluşturulamadı", `${err?.message ?? err}\nTeklifiniz kayıtlı, yeniden deneyebilirsiniz.`);
    } finally {
      setBusy(null);
    }
  }

  async function copyMessage() {
    await Clipboard.setStringAsync(offerMessage(latest.current!, await getFirmProfile(), formatTrDate));
    Alert.alert("Mesaj kopyalandı", "WhatsApp'ta veya mailde yapıştırıp teklif PDF'ini ekleyebilirsiniz.");
  }

  return (
    <View style={[common.screen, { paddingTop: insets.top + spacing.md }]}>
      <ScreenHeader title={offer.no ?? "Yeni teklif"} subtitle={offer.musteriAdi} onBack={onBack} />

      <ScrollView
        contentContainerStyle={[common.content, { paddingBottom: keyboard ? keyboard + spacing.xl : 150 + insets.bottom }]}
        keyboardShouldPersistTaps="handled"
      >
        <Section title="Müşteri">
          <Field label="Adı" value={offer.musteriAdi} onChangeText={(musteriAdi) => set({ musteriAdi })} />
          <Field label="Uygulama yeri" placeholder="Adres, alan (m²)" value={offer.yer} onChangeText={(yer) => set({ yer })} multiline />
        </Section>

        <Section title="Hizmet">
          <SegmentedControl
            options={[
              { value: "aylik", label: "Aylık hizmet" },
              { value: "tek", label: "Bir defalık" },
            ]}
            value={offer.tur}
            onChange={(tur) => set({ tur })}
          />
          <Text style={styles.label}>Hedef zararlılar</Text>
          <View style={common.chipWrap}>
            {pests.map((z) => (
              <Chip key={z} label={z} selected={offer.zararlilar.includes(z)} onPress={() => togglePest(z)} />
            ))}
            <Chip label="+ Ekle" onPress={() => setAddingPest(true)} />
          </View>
          {periodic ? (
            <>
              <Text style={styles.label}>Ziyaret sıklığı</Text>
              <View style={common.chipWrap}>
                {SIKLIK.map((s) => (
                  <Chip key={s.key} label={s.ad} selected={offer.siklik === s.key} onPress={() => set({ siklik: s.key })} />
                ))}
              </View>
              <Field label="Süre (ay)" value={offer.sureAy} onChangeText={(sureAy) => set({ sureAy })} keyboardType="number-pad" />
            </>
          ) : null}
        </Section>

        <Section title="Kapan ve cihazlar">
          {plan ? <Button title="Risk analizinden doldur" variant="secondary" size="sm" onPress={fillFromPlan} /> : null}
          {EQUIPMENT.map((e) => {
            const adet = offer.ekipman[e.type] ?? 0;
            return (
              <View key={e.type} style={common.row}>
                <Svg width={28} height={28} viewBox="0 0 24 24">
                  <EquipmentSymbol type={e.type} x={12} y={12} r={12} />
                </Svg>
                <Text style={styles.equipment}>{e.ad}</Text>
                <Stepper label="azalt" ad={e.ad} sign="−" onPress={() => setCount(e.type, adet - 1)} disabled={!adet} />
                <Text style={styles.count}>{adet}</Text>
                <Stepper label="artır" ad={e.ad} sign="+" onPress={() => setCount(e.type, adet + 1)} />
              </View>
            );
          })}
        </Section>

        <Section title="Fiyat">
          <Field
            label={periodic ? "Aylık ücret (TL, KDV hariç)" : "Ücret (TL, KDV hariç)"}
            placeholder="0,00"
            value={offer.ucret}
            onChangeText={(ucret) => set({ ucret })}
            keyboardType="decimal-pad"
          />
          {equipmentTotal(offer) || offer.ekipmanUcreti ? (
            <Field
              label="Ekipman ücreti (TL, bir defalık)"
              optional
              hint="Boş bırakılırsa ekipman fiyata dahil yazılır."
              value={offer.ekipmanUcreti}
              onChangeText={(ekipmanUcreti) => set({ ekipmanUcreti })}
              keyboardType="decimal-pad"
            />
          ) : null}
          <Field label="KDV (%)" value={offer.kdv} onChangeText={(kdv) => set({ kdv })} keyboardType="decimal-pad" />
        </Section>

        <Section title="Tarih">
          <DateField label="Teklif tarihi" value={offer.tarih} onChange={(tarih) => set({ tarih })} />
          <DateField label="Son geçerlilik" value={offer.gecerlilik} onChange={(gecerlilik) => set({ gecerlilik })} />
        </Section>

        <Section title="Teklif metni">
          <Text style={common.muted}>Giriş yazısı, fiyata dahil olanlar ve şartlar her teklifte aynıdır.</Text>
          {template && !sameText(template, offer.metin) ? (
            <>
              <Text style={common.muted}>Bu teklif, metin değişmeden önce hazırlandı.</Text>
              <Button title="Güncel metni kullan" variant="secondary" size="sm" onPress={() => set({ metin: template })} />
            </>
          ) : null}
          <Button title="Metni düzenle" variant="ghost" size="sm" onPress={onOpenText} />
          <Button title="Mesaj metnini kopyala" variant="ghost" size="sm" onPress={copyMessage} />
        </Section>
      </ScrollView>

      {keyboard ? null : (
        <View style={[styles.bar, { paddingBottom: insets.bottom + spacing.md }]}>
          <Text style={styles.total}>Genel toplam: {formatTrMoney(price.toplam)} TL</Text>
          <View style={common.row}>
            <Button title="PDF Görüntüle" onPress={() => pdf("open")} loading={busy === "open"} disabled={busy !== null} flex />
            <Button title="Paylaş" variant="success" onPress={() => pdf("share")} loading={busy === "share"} disabled={busy !== null} flex />
          </View>
        </View>
      )}

      <TextPromptModal
        visible={addingPest}
        title="Hedef zararlı"
        placeholder="Ör. Pire"
        confirmTitle="Ekle"
        suggestions={[]}
        onClose={() => setAddingPest(false)}
        onSubmit={(z) => {
          setAddingPest(false);
          const ad = z.trim();
          if (ad && !offer.zararlilar.includes(ad)) set({ zararlilar: [...offer.zararlilar, ad] });
        }}
      />
    </View>
  );
}

function Stepper({ sign, label, ad, onPress, disabled }: { sign: string; label: string; ad: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      style={[styles.step, disabled && { opacity: 0.35 }]}
      onPress={onPress}
      disabled={disabled}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={`${ad} ${label}`}
    >
      <Text style={styles.stepText}>{sign}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  label: { fontWeight: "600", color: colors.textMuted },
  equipment: { flex: 1, color: colors.text, fontWeight: "600" },
  count: { minWidth: 28, textAlign: "center", fontSize: 16, fontWeight: "800", color: colors.text },
  step: {
    width: 40, height: 40, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: colors.primarySoft,
  },
  stepText: { fontSize: 22, lineHeight: 26, fontWeight: "700", color: colors.primary },
  bar: {
    position: "absolute", left: 0, right: 0, bottom: 0, gap: spacing.sm, padding: spacing.lg, paddingTop: spacing.md,
    backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border,
  },
  total: { fontSize: 17, fontWeight: "800", color: colors.text },
});
