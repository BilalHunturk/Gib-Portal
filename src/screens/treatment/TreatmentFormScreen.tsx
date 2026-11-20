import * as Crypto from "expo-crypto";
import { useFocusEffect } from "@react-navigation/native";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { getRecentBuyers, searchBuyers, upsertBuyerFromInvoiceInput } from "../../modules/buyers/buyerRepository";
import type { SavedBuyer } from "../../modules/buyers/buyer.types";
import {
  CustomerDraft,
  customerAddress,
  customerDisplayName,
  customerFromBuyer,
  customerToInvoiceInput,
  emptyCustomer,
  isCorporateNumber,
} from "../../modules/treatment/customer";
import { FormErrors, validateForDraft } from "../../modules/treatment/formRules";
import {
  SETTING_KEYS,
  getFirmProfile,
  getForm,
  getSetting,
  initTreatmentTables,
  listBiocides,
  saveForm,
} from "../../modules/treatment/treatmentDb";
import type {
  Biocide,
  FirmProfile,
  TreatmentForm,
  UygulamaSekli,
  YerTuru,
} from "../../modules/treatment/treatment.types";
import { GibService } from "../../services/gib";
import { Button, Field, SegmentedControl, spacing } from "../../ui";
import { Chip, ScreenHeader, Section, styles } from "./common";
import { DEFAULT_ONERILER, DEFAULT_ZARARLILAR } from "./FirmProfileScreen";

const METHODS: Array<[UygulamaSekli, string]> = [
  ["pulvinizator", "Pulvinizatör"],
  ["ulv", "ULV"],
  ["jel", "Jel"],
  ["diger", "Diğer"],
];

const pad = (n: number) => String(n).padStart(2, "0");
const nowTime = () => {
  const d = new Date();
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
/** 2026-11-20 <-> 20.11.2026 */
const isoToTr = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : iso;
};
const trToIso = (tr: string) => {
  const m = /^(\d{1,2})[./](\d{1,2})[./](\d{4})$/.exec(tr.trim());
  return m ? `${m[3]}-${pad(Number(m[2]))}-${pad(Number(m[1]))}` : tr;
};

function newForm(profile: FirmProfile | null): TreatmentForm {
  const iso = new Date().toISOString();
  return {
    id: Crypto.randomUUID(),
    status: "draft",
    createdAt: iso,
    updatedAt: iso,
    buyerVknTckn: "",
    musteriAdi: "",
    uygulamaAdresi: "",
    customer: emptyCustomer(),
    uygulayicilar: profile?.uygulayicilar ?? "",
    biocides: [],
    uygulamaSekilleri: [],
    hedefZararli: "",
    tarih: todayIso(),
    baslangicSaati: nowTime(),
    bitisSaati: "",
    yerTuru: "isyeri",
    alanM2: "",
    oneriler: "",
  };
}

type Props = {
  gib: GibService;
  formId?: string;
  onBack: () => void;
  onOpenProfile: () => void;
  onGoSign: (formId: string) => void;
};

export function TreatmentFormScreen({ gib, formId, onBack, onOpenProfile, onGoSign }: Props) {
  const insets = useSafeAreaInsets();
  const [form, setForm] = useState<TreatmentForm | null>(null);
  const [profile, setProfile] = useState<FirmProfile | null>(null);
  const [catalog, setCatalog] = useState<Biocide[]>([]);
  const [zararlilar, setZararlilar] = useState<string[]>(DEFAULT_ZARARLILAR);
  const [oneriMetinleri, setOneriMetinleri] = useState<string[]>(DEFAULT_ONERILER);
  const [recent, setRecent] = useState<SavedBuyer[]>([]);
  const [errors, setErrors] = useState<FormErrors>({});
  const [lookupText, setLookupText] = useState("");
  const [tarihText, setTarihText] = useState("");
  const dirty = useRef(false);
  const lastLookup = useRef("");

  // Ayarlar ekranından (ilaç, firma bilgisi, hazır listeler) dönünce tazelenir.
  useFocusEffect(
    useCallback(() => {
      (async () => {
        await initTreatmentTables();
        setProfile(await getFirmProfile());
        setCatalog(await listBiocides());
        setZararlilar(await getSetting(SETTING_KEYS.hedefZararlilar, DEFAULT_ZARARLILAR));
        setOneriMetinleri(await getSetting(SETTING_KEYS.oneriMetinleri, DEFAULT_ONERILER));
        setRecent(await getRecentBuyers(8));
      })().catch((err) => console.warn("ayarlar okunamadı", err));
    }, [])
  );

  // Formu yükle (yalnızca bir kez)
  useEffect(() => {
    (async () => {
      await initTreatmentTables();
      const p = await getFirmProfile();

      const existing = formId ? await getForm(formId) : null;
      if (existing && existing.status !== "draft") {
        Alert.alert("Form imzalı", "İmzalı form değiştirilemez.");
        onBack();
        return;
      }
      const f = existing ?? newForm(p);
      lastLookup.current = f.customer?.vknTckn ?? "";
      setTarihText(isoToTr(f.tarih));
      setForm(f);
    })().catch((err) => Alert.alert("Hata", String(err?.message ?? err)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formId]);

  // Her değişiklikte taslağı kaydet (kısa gecikmeyle).
  useEffect(() => {
    if (!form || !dirty.current) return;
    const t = setTimeout(() => {
      saveForm({ ...form, updatedAt: new Date().toISOString() }).catch((err) =>
        console.warn("taslak kaydedilemedi", err)
      );
    }, 500);
    return () => clearTimeout(t);
  }, [form]);

  function update(patch: Partial<TreatmentForm>) {
    dirty.current = true;
    setForm((f) => (f ? { ...f, ...patch } : f));
  }

  const customer = form?.customer ?? emptyCustomer();

  // Fonksiyonel güncelleme: GİB sorgusu dönerken yazılan alanlar kaybolmaz.
  function updateCustomer(patch: Partial<CustomerDraft>) {
    dirty.current = true;
    setForm((f) => {
      if (!f) return f;
      const next = { ...(f.customer ?? emptyCustomer()), ...patch };
      return {
        ...f,
        customer: next,
        buyerVknTckn: next.vknTckn,
        musteriAdi: customerDisplayName(next),
        uygulamaAdresi: customerAddress(next),
      };
    });
  }

  // VKN/TCKN tamamlanınca önce kayıtlı alıcılara, sonra GİB'e bak.
  useEffect(() => {
    const number = customer.vknTckn;
    if ((number.length !== 10 && number.length !== 11) || number === "11111111111" || lastLookup.current === number) {
      return;
    }
    lastLookup.current = number;
    (async () => {
      const saved = (await searchBuyers(number, 5).catch(() => [])).find((b) => b.vknTckn === number);
      if (lastLookup.current !== number) return;
      if (saved) {
        updateCustomer(customerFromBuyer(saved));
        setLookupText("Kayıtlı müşteri bilgileri dolduruldu.");
        return;
      }
      setLookupText("Bilgiler GİB'den getiriliyor…");
      const info = await gib.lookupTaxpayer(number);
      if (lastLookup.current !== number) return;
      if (!info) {
        setLookupText("Bilgi bulunamadı; elle doldurun.");
        return;
      }
      updateCustomer({
        unvan: isCorporateNumber(number) ? info.unvan || [info.adi, info.soyadi].filter(Boolean).join(" ") : "",
        adi: isCorporateNumber(number) ? "" : info.adi,
        soyadi: isCorporateNumber(number) ? "" : info.soyadi,
        vergiDairesi: info.vergiDairesi,
      });
      setLookupText("Bilgiler GİB'den dolduruldu. Adresi yazın.");
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customer.vknTckn]);

  const selectedBiocideIds = useMemo(() => new Set(form?.biocides.map((b) => b.biocideId)), [form?.biocides]);

  if (!form) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top + spacing.md }]}>
        <ScreenHeader title="İlaçlama Formu" onBack={onBack} />
      </View>
    );
  }

  const corporate = isCorporateNumber(customer.vknTckn);

  function toggleBiocide(b: Biocide) {
    if (!form) return;
    if (selectedBiocideIds.has(b.id)) {
      update({ biocides: form.biocides.filter((x) => x.biocideId !== b.id) });
    } else {
      const { id, ...rest } = b;
      update({ biocides: [...form.biocides, { ...rest, biocideId: id }] });
    }
  }

  function toggleMethod(m: UygulamaSekli) {
    if (!form) return;
    const has = form.uygulamaSekilleri.includes(m);
    update({ uygulamaSekilleri: has ? form.uygulamaSekilleri.filter((x) => x !== m) : [...form.uygulamaSekilleri, m] });
  }

  function toggleZararli(z: string) {
    if (!form) return;
    const list = form.hedefZararli.split(",").map((s) => s.trim()).filter(Boolean);
    const next = list.includes(z) ? list.filter((x) => x !== z) : [...list, z];
    update({ hedefZararli: next.join(", ") });
  }

  function appendOneri(text: string) {
    if (!form || form.oneriler.includes(text)) return;
    update({ oneriler: form.oneriler.trim() ? `${form.oneriler.trim()}\n${text}` : text });
  }

  async function goSign() {
    if (!form) return;
    const found = validateForDraft(form, profile);
    setErrors(found);

    if (found.firmProfile) {
      Alert.alert("Firma bilgileri eksik", "Önce firma ayarlarını tamamlayın (izin tarih/sayı, mesul müdür…).", [
        { text: "Vazgeç", style: "cancel" },
        { text: "Firma ayarları", onPress: onOpenProfile },
      ]);
      return;
    }
    if (Object.keys(found).length > 0) {
      Alert.alert("Eksik bilgi", "Kırmızı ile işaretli alanları doldurun.");
      return;
    }

    try {
      await upsertBuyerFromInvoiceInput(customerToInvoiceInput(customer));
      await saveForm({ ...form, updatedAt: new Date().toISOString() });
      onGoSign(form.id);
    } catch (err: any) {
      Alert.alert("Kaydedilemedi", err?.message ?? String(err));
    }
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top + spacing.md }]}>
      <ScreenHeader
        title="İlaçlama Formu"
        subtitle={form.replacesId ? "Düzeltme formu (eskisinin yerine)" : "Taslak otomatik kaydedilir"}
        onBack={onBack}
      />

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Section title="Müşteri" error={errors.musteri ?? errors.uygulamaAdresi}>
          {recent.length > 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <View style={styles.row}>
                {recent.map((b) => (
                  <Chip
                    key={b.id}
                    label={b.displayName}
                    selected={b.vknTckn === customer.vknTckn}
                    onPress={() => {
                      lastLookup.current = b.vknTckn;
                      setLookupText("");
                      updateCustomer(customerFromBuyer(b));
                    }}
                  />
                ))}
              </View>
            </ScrollView>
          ) : null}
          <Field
            label="VKN / TCKN"
            value={customer.vknTckn}
            onChangeText={(t) => updateCustomer({ vknTckn: t.replace(/\D/g, "") })}
            keyboardType="number-pad"
            maxLength={11}
            hint={lookupText || "10 hane VKN, 11 hane TCKN"}
          />
          {corporate ? (
            <Field label="Unvan" value={customer.unvan} onChangeText={(t) => updateCustomer({ unvan: t })} autoCapitalize="characters" />
          ) : (
            <View style={styles.row}>
              <Field label="Ad" value={customer.adi} onChangeText={(t) => updateCustomer({ adi: t })} containerStyle={{ flex: 1 }} />
              <Field label="Soyad" value={customer.soyadi} onChangeText={(t) => updateCustomer({ soyadi: t })} containerStyle={{ flex: 1 }} />
            </View>
          )}
          <Field label="Vergi dairesi" value={customer.vergiDairesi} onChangeText={(t) => updateCustomer({ vergiDairesi: t })} />
          <Field label="Adres (ilaçlama yeri)" value={customer.adres} onChangeText={(t) => updateCustomer({ adres: t })} placeholder="Cadde / sokak ve numara" />
          <View style={styles.row}>
            <Field label="Mahalle / ilçe" value={customer.mahalleSemtIlce} onChangeText={(t) => updateCustomer({ mahalleSemtIlce: t })} containerStyle={{ flex: 1 }} />
            <Field label="Şehir" value={customer.sehir} onChangeText={(t) => updateCustomer({ sehir: t })} containerStyle={{ flex: 1 }} />
          </View>
        </Section>

        <Section title="Kullanılan ilaç" error={errors.biocides}>
          {catalog.length === 0 ? (
            <Button title="İlaç listesini doldur (Firma ayarları)" variant="secondary" onPress={onOpenProfile} />
          ) : (
            <View style={styles.chipWrap}>
              {catalog.map((b) => (
                <Chip key={b.id} label={b.ticariAd} selected={selectedBiocideIds.has(b.id)} onPress={() => toggleBiocide(b)} />
              ))}
            </View>
          )}
          {form.biocides.map((b, i) => (
            <Field
              key={b.biocideId}
              label={`${b.ticariAd} · ambalaj miktarı (kg/litre)`}
              value={b.ambalajMiktari}
              onChangeText={(t) =>
                update({ biocides: form.biocides.map((x, j) => (j === i ? { ...x, ambalajMiktari: t } : x)) })
              }
            />
          ))}
        </Section>

        <Section title="Uygulama şekli" error={errors.uygulamaSekilleri ?? errors.digerSekilAciklama}>
          <View style={styles.chipWrap}>
            {METHODS.map(([key, label]) => (
              <Chip key={key} label={label} selected={form.uygulamaSekilleri.includes(key)} onPress={() => toggleMethod(key)} />
            ))}
          </View>
          {form.uygulamaSekilleri.includes("diger") ? (
            <Field label="Diğer uygulama şekli" value={form.digerSekilAciklama ?? ""} onChangeText={(t) => update({ digerSekilAciklama: t })} />
          ) : null}
        </Section>

        <Section title="Uygulama yeri ve zamanı">
          <View style={styles.chipWrap}>
            {zararlilar.map((z) => (
              <Chip key={z} label={z} selected={form.hedefZararli.includes(z)} onPress={() => toggleZararli(z)} />
            ))}
          </View>
          <Field label="Hedef zararlı türü/adı" value={form.hedefZararli} onChangeText={(t) => update({ hedefZararli: t })} error={errors.hedefZararli} />
          <Field
            label="Tarih"
            placeholder="GG.AA.YYYY"
            value={tarihText}
            onChangeText={(t) => {
              setTarihText(t);
              update({ tarih: trToIso(t) });
            }}
            error={errors.tarih}
            keyboardType="numbers-and-punctuation"
          />
          <View style={styles.row}>
            <Field
              label="Başlangıç saati"
              placeholder="SS:DD"
              value={form.baslangicSaati}
              onChangeText={(t) => update({ baslangicSaati: t })}
              error={errors.baslangicSaati}
              keyboardType="numbers-and-punctuation"
              containerStyle={{ flex: 1 }}
            />
            <Field
              label="Bitiş saati"
              placeholder="SS:DD"
              value={form.bitisSaati}
              onChangeText={(t) => update({ bitisSaati: t })}
              error={errors.bitisSaati}
              keyboardType="numbers-and-punctuation"
              containerStyle={{ flex: 1 }}
            />
          </View>
          <Button title="Bitiş saati: şimdi" size="sm" variant="ghost" onPress={() => update({ bitisSaati: nowTime() })} />
          <SegmentedControl<YerTuru>
            options={[
              { value: "mesken", label: "Mesken" },
              { value: "isyeri", label: "İşyeri" },
              { value: "diger", label: "Diğer" },
            ]}
            value={form.yerTuru}
            onChange={(v) => update({ yerTuru: v })}
          />
          {form.yerTuru === "mesken" ? (
            <Field label="Daire sayısı" value={form.daireSayisi ?? ""} onChangeText={(t) => update({ daireSayisi: t })} keyboardType="number-pad" error={errors.daireSayisi} />
          ) : null}
          <Field label="Alan (m²)" value={form.alanM2} onChangeText={(t) => update({ alanM2: t })} keyboardType="decimal-pad" error={errors.alanM2} />
        </Section>

        <Section title="Güvenlik önlemleri, öneri ve uyarılar" error={errors.oneriler}>
          <View style={styles.chipWrap}>
            {oneriMetinleri.map((o) => (
              <Chip key={o} label={o.length > 38 ? `${o.slice(0, 36)}…` : o} selected={form.oneriler.includes(o)} onPress={() => appendOneri(o)} />
            ))}
          </View>
          <Field label="Öneri ve uyarılar" value={form.oneriler} onChangeText={(t) => update({ oneriler: t })} multiline />
        </Section>

        <Section title="Uygulayıcı" error={errors.uygulayicilar}>
          <Field label="Uygulayıcı/lar adı, soyadı" value={form.uygulayicilar} onChangeText={(t) => update({ uygulayicilar: t })} />
          {profile ? <Text style={styles.muted}>Ekip sorumlusu: {profile.ekipSorumlusu}</Text> : null}
        </Section>
      </ScrollView>

      <View style={[styles.bottomBar, { bottom: insets.bottom + spacing.lg }]}>
        <Button title="İmzaya geç" onPress={goSign} flex />
      </View>
    </View>
  );
}
