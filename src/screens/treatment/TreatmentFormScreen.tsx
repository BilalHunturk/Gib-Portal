import * as Crypto from "expo-crypto";
import { useFocusEffect } from "@react-navigation/native";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, Alert, AppState, BackHandler, LayoutChangeEvent, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { CustomerDraft } from "../../modules/treatment/customer";
import { CustomerOption, loadCustomers, matchCustomers } from "../../modules/treatment/customerSearch";
import {
  FormErrorField,
  FormErrors,
  customerFields,
  draftFromForm,
  missingFields,
  renameCustomer,
  validateForDraft,
  withStartDate,
} from "../../modules/treatment/formRules";
import {
  EMPTY_WORK,
  PreviousFormFinder,
  RepeatedWork,
  isUntouched,
  loadPreviousForms,
  repeatWork,
} from "../../modules/treatment/previousForm";
import {
  SETTING_KEYS,
  getFirmProfile,
  getForm,
  getSetting,
  initTreatmentTables,
  listBiocides,
  listForms,
  saveForm,
} from "../../modules/treatment/treatmentDb";
import type {
  Biocide,
  FirmProfile,
  FormBiocide,
  TreatmentForm,
  UygulamaSekli,
  YerTuru,
} from "../../modules/treatment/treatment.types";
import { Button, Field, SegmentedControl, colors, radius, spacing, touchTarget, useKeyboardInset } from "../../ui";
import { Chip, ScreenHeader, Section, styles } from "./common";
import { DEFAULT_ONERILER, DEFAULT_ZARARLILAR } from "./FirmProfileScreen";
import { TimeField } from "./TimeField";
import { trLower } from "../../utils/trText";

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

/** Eksik alanın bulunduğu bölüm ve bölümün içindeki satır; ekran oraya kaydırılır. */
const PLACES: Partial<Record<FormErrorField, [section: string, row?: string]>> = {
  musteri: ["musteri"],
  uygulamaAdresi: ["musteri", "adres"],
  biocides: ["ilac"],
  uygulamaSekilleri: ["sekil"],
  digerSekilAciklama: ["sekil"],
  hedefZararli: ["yer"],
  tarih: ["yer", "tarih"],
  bitisTarihi: ["yer", "tarih"],
  baslangicSaati: ["yer", "saat"],
  bitisSaati: ["yer", "saat"],
  daireSayisi: ["yer", "daire"],
  alanM2: ["yer", "alan"],
  oneriler: ["oneri"],
  uygulayicilar: ["uygulayici"],
};

/** Önceki formdan kendiliğinden gelen bilgiler. */
type Filled = { work: RepeatedWork; ad: string; tarih: string; ilacEksik: boolean };

/** Müşterinin son imzalı formuyla doldurur; önceki formu yoksa olduğu gibi bırakır. */
function fillFromPrevious(
  form: TreatmentForm,
  find: PreviousFormFinder | null,
  catalog: Biocide[]
): { form: TreatmentForm; filled: Filled | null } {
  const previous = find?.(form);
  if (!previous) return { form, filled: null };
  const uygulamaAdresi = form.uygulamaAdresi.trim() ? form.uygulamaAdresi : previous.uygulamaAdresi;
  const work = repeatWork(previous, catalog, uygulamaAdresi);
  return {
    form: { ...form, uygulamaAdresi, ...work },
    filled: { work, ad: form.musteriAdi.trim(), tarih: previous.tarih, ilacEksik: work.biocides.length < previous.biocides.length },
  };
}

type RecentCustomer = Pick<TreatmentForm, "musteriAdi" | "uygulamaAdresi" | "customer" | "buyerVknTckn">;

/** Önceki formlardaki müşteri adları (en yeni önce, tekrarsız). */
function recentCustomers(forms: TreatmentForm[], limit: number): RecentCustomer[] {
  const seen = new Set<string>();
  const out: RecentCustomer[] = [];
  for (const f of forms) {
    const name = f.musteriAdi.trim();
    const key = trLower(name);
    if (!name || seen.has(key)) continue;
    seen.add(key);
    out.push({ musteriAdi: name, uygulamaAdresi: f.uygulamaAdresi, customer: f.customer, buyerVknTckn: f.buyerVknTckn });
    if (out.length >= limit) break;
  }
  return out;
}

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
    uygulayicilar: profile?.uygulayicilar ?? "",
    biocides: [],
    uygulamaSekilleri: [],
    hedefZararli: "",
    tarih: todayIso(),
    bitisTarihi: todayIso(),
    baslangicSaati: nowTime(),
    bitisSaati: "",
    yerTuru: "isyeri",
    alanM2: "",
    oneriler: "",
  };
}

type Props = {
  formId?: string;
  /** Bu formun bilgileriyle yeni taslak aç (kaydetme kararı kullanıcıda). */
  copyFromId?: string;
  copyMode?: "copy" | "correction";
  /** Firma ekranından açılınca müşterisi dolu yeni form. */
  customer?: CustomerDraft;
  /** Ajandadaki karttan açıldıysa; imzalanınca o ziyaret "yapıldı" olur. */
  visitId?: string;
  onBack: () => void;
  onOpenProfile: () => void;
  onGoSign: (formId: string) => void;
};

export function TreatmentFormScreen({ formId, copyFromId, copyMode = "copy", customer, visitId, onBack, onOpenProfile, onGoSign }: Props) {
  const insets = useSafeAreaInsets();
  const [form, setForm] = useState<TreatmentForm | null>(null);
  const [profile, setProfile] = useState<FirmProfile | null>(null);
  const [catalog, setCatalog] = useState<Biocide[]>([]);
  const [zararlilar, setZararlilar] = useState<string[]>(DEFAULT_ZARARLILAR);
  const [oneriMetinleri, setOneriMetinleri] = useState<string[]>(DEFAULT_ONERILER);
  const [recent, setRecent] = useState<RecentCustomer[]>([]);
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [findPrevious, setFindPrevious] = useState<PreviousFormFinder | null>(null);
  const [filled, setFilled] = useState<Filled | null>(null);
  /** "İmzaya geç"e basıldı; bundan sonra eksikler işaretli durur, doldukça silinir. */
  const [checked, setChecked] = useState(false);
  const keyboard = useKeyboardInset();
  const scroll = useRef<ScrollView>(null);
  const tops = useRef<Record<string, number>>({});
  const [tarihText, setTarihText] = useState("");
  const [bitisTarihiText, setBitisTarihiText] = useState("");
  const dirty = useRef(false);
  /** Henüz veritabanına yazılmamış son hal. */
  const unsaved = useRef<TreatmentForm | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  /** Başlangıç tarihi yeniden yazılırken bitişin eski başlangıçla aynı olup olmadığını bilmek için. */
  const lastValidStart = useRef("");

  // Ayarlar ekranından (ilaç, firma bilgisi, hazır listeler) dönünce tazelenir.
  useFocusEffect(
    useCallback(() => {
      (async () => {
        await initTreatmentTables();
        setProfile(await getFirmProfile());
        setCatalog(await listBiocides());
        setZararlilar(await getSetting(SETTING_KEYS.hedefZararlilar, DEFAULT_ZARARLILAR));
        setOneriMetinleri(await getSetting(SETTING_KEYS.oneriMetinleri, DEFAULT_ONERILER));
        setRecent(recentCustomers(await listForms(), 8));
        setCustomers(await loadCustomers());
        const find = await loadPreviousForms();
        setFindPrevious(() => find);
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
      // Kopya yalnızca bellekte açılır; değişiklik yapılınca veya imzaya
      // geçilince kaydedilir. Vazgeçilirse arşivde iz kalmaz.
      const source = !existing && copyFromId ? await getForm(copyFromId) : null;
      let f =
        existing ??
        (source
          ? draftFromForm(source, Crypto.randomUUID(), new Date(), copyMode)
          : { ...newForm(p), ...(customer ? customerFields(customer) : {}), ...(visitId ? { visitId } : {}) });
      if (!existing && !source && customer) {
        const find = await loadPreviousForms().catch((err) => {
          console.warn("önceki form okunamadı", err); // form yine de boş açılır
          return null;
        });
        const result = fillFromPrevious(f, find, await listBiocides());
        f = result.form;
        setFilled(result.filled);
      }
      setTarihText(isoToTr(f.tarih));
      lastValidStart.current = f.tarih;
      setBitisTarihiText(f.bitisTarihi ? isoToTr(f.bitisTarihi) : "");
      setForm(f);
    })().catch((err) => Alert.alert("Hata", String(err?.message ?? err)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formId, copyFromId]);

  /** Bekleyen taslağı yazar. Hata olursa bilgi beklemede kalır, sonraki kayıtta yeniden denenir. */
  const saveDraft = useCallback(async () => {
    const draft = unsaved.current;
    if (!draft) return;
    unsaved.current = null;
    try {
      await saveForm({ ...draft, updatedAt: new Date().toISOString() });
      setSaveFailed(false);
    } catch (err) {
      console.warn("taslak kaydedilemedi", err);
      unsaved.current ??= draft;
      setSaveFailed(true);
    }
  }, []);

  // Her değişiklikte taslağı kaydet (kısa gecikmeyle).
  useEffect(() => {
    if (!form || !dirty.current) return;
    unsaved.current = form;
    const t = setTimeout(saveDraft, 500);
    return () => clearTimeout(t);
  }, [form, saveDraft]);

  // Beklemeden çıkılır ya da uygulama arka plana atılırsa son yazılan da kaydedilir.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") void saveDraft();
    });
    return () => {
      sub.remove();
      void saveDraft();
    };
  }, [saveDraft]);

  /** Dönülen liste son hali göstersin diye önce kaydedilir. */
  const leave = () => void saveDraft().finally(onBack);
  const latestLeave = useRef(leave);
  latestLeave.current = leave;
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        latestLeave.current();
        return true;
      });
      return () => sub.remove();
    }, [])
  );

  function update(patch: Partial<TreatmentForm>) {
    dirty.current = true;
    setForm((f) => (f ? { ...f, ...patch } : f));
  }

  /** Müşteri seçilince iş bilgileri onun son formundan gelir; elle yazılmış bilgi ezilmez. */
  function chooseCustomer(patch: Partial<TreatmentForm>) {
    if (!form) return;
    if (!isUntouched(form, filled?.work ?? null)) return update(patch);
    const next = fillFromPrevious({ ...form, ...EMPTY_WORK, ...patch }, findPrevious, catalog);
    setFilled(next.filled);
    update(next.form);
  }

  /** Ad değişince başka müşteriden gelmiş bilgiler formda kalmaz. */
  function typeCustomer(name: string) {
    if (!form) return;
    const patch = renameCustomer(form, name);
    if (!filled || !isUntouched(form, filled.work)) return update(patch);
    setFilled(null);
    update({ ...patch, ...EMPTY_WORK });
  }

  /** Yazılan ada uyan kayıtlı müşteriler; seçim yapılınca kapanır. */
  const linked = Boolean(form?.customer);
  const typed = form?.musteriAdi ?? "";
  const found = useMemo(() => (linked ? [] : matchCustomers(customers, typed, 6)), [linked, customers, typed]);

  const selectedBiocideIds = useMemo(() => new Set(form?.biocides.map((b) => b.biocideId)), [form?.biocides]);

  if (!form) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top + spacing.md }]}>
        <ScreenHeader title="İlaçlama Formu" onBack={onBack} />
      </View>
    );
  }

  const errors: FormErrors = checked ? validateForDraft(form, profile) : {};
  const missing = missingFields(errors);

  const at = (key: string) => (e: LayoutChangeEvent) => {
    tops.current[key] = e.nativeEvent.layout.y;
  };

  function scrollTo(field: FormErrorField) {
    const [section, row] = PLACES[field] ?? [];
    if (!section) return;
    const y = (tops.current[section] ?? 0) + (row ? tops.current[row] ?? 0 : 0);
    scroll.current?.scrollTo({ y: Math.max(0, y - spacing.md), animated: true });
  }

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
    setChecked(true);

    if (found.firmProfile) {
      Alert.alert("Firma bilgileri eksik", "Önce firma ayarlarını tamamlayın (izin tarih/sayı, mesul müdür…).", [
        { text: "Vazgeç", style: "cancel" },
        { text: "Firma ayarları", onPress: onOpenProfile },
      ]);
      return;
    }
    const [first, ...others] = missingFields(found);
    if (first) {
      scrollTo(first);
      AccessibilityInfo.announceForAccessibility(`${others.length + 1} eksik alan var`);
      return;
    }

    try {
      await saveForm({ ...form, updatedAt: new Date().toISOString() });
      unsaved.current = null; // imzalanan formun üstüne taslak yazılmasın
      onGoSign(form.id);
    } catch (err: any) {
      Alert.alert("Kaydedilemedi", err?.message ?? String(err));
    }
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top + spacing.md, paddingBottom: keyboard }]}>
      <ScreenHeader
        title="İlaçlama Formu"
        subtitle={
          saveFailed
            ? "Taslak kaydedilemedi, telefonun hafızasını kontrol edin"
            : form.replacesId
              ? "Düzeltme: kaydedince eski form iptal olur"
              : copyFromId && !formId
                ? "Önceki formdan dolduruldu"
                : "Taslak otomatik kaydedilir"
        }
        onBack={leave}
      />

      <ScrollView ref={scroll} contentContainerStyle={[styles.content, keyboard > 0 && { paddingBottom: spacing.xl }]} keyboardShouldPersistTaps="handled">
        <Section title="Müşteri" onLayout={at("musteri")}>
          {recent.length > 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <View style={styles.row}>
                {recent.map((c) => (
                  <Chip
                    key={c.musteriAdi}
                    label={c.musteriAdi}
                    selected={c.musteriAdi === form.musteriAdi.trim()}
                    onPress={() =>
                      chooseCustomer({
                        // Eski formda firma seçilmişse vergi numarası da gelsin.
                        ...(c.customer ? { musteriAdi: c.musteriAdi, customer: c.customer, buyerVknTckn: c.buyerVknTckn } : renameCustomer(form, c.musteriAdi)),
                        uygulamaAdresi: c.uygulamaAdresi,
                      })
                    }
                  />
                ))}
              </View>
            </ScrollView>
          ) : null}
          <Field
            label="Müşteri adı (formda yazacak başlık)"
            value={form.musteriAdi}
            onChangeText={typeCustomer}
            placeholder="Ad, vergi no, telefon veya ilçe yazın"
            autoCorrect={false}
            error={errors.musteri}
          />
          {linked ? (
            <Text style={styles.muted}>
              {form.customer!.vknTckn ? `✓ Kayıtlı firma · ${form.customer!.vknTckn}` : "✓ Kayıtlı firma"}
            </Text>
          ) : null}
          {found.length ? (
            <View>
              <Text style={styles.muted}>Kayıtlı firmalar</Text>
              {found.map((o) => (
                <Pressable
                  key={o.key}
                  style={({ pressed }) => [
                    { minHeight: touchTarget, justifyContent: "center", paddingVertical: spacing.xs, borderBottomWidth: 1, borderBottomColor: colors.border },
                    pressed && { backgroundColor: colors.primarySoft },
                  ]}
                  onPress={() => chooseCustomer(customerFields(o.customer))}
                  accessibilityRole="button"
                >
                  <Text style={{ fontSize: 16, fontWeight: "700", color: colors.text }} numberOfLines={1}>
                    {o.ad}
                  </Text>
                  {o.adres ? (
                    <Text style={styles.muted} numberOfLines={1}>
                      {o.adres}
                    </Text>
                  ) : null}
                </Pressable>
              ))}
            </View>
          ) : null}
          <View onLayout={at("adres")}>
            <Field
              label="Uygulama adresi"
              value={form.uygulamaAdresi}
              onChangeText={(t) => update({ uygulamaAdresi: t })}
              placeholder="Mahalle, cadde/sokak, no, ilçe/şehir"
              multiline
              error={errors.uygulamaAdresi}
            />
          </View>
          {filled ? (
            <View style={[styles.row, { padding: spacing.sm, paddingLeft: spacing.md, borderRadius: radius.md, backgroundColor: colors.warningSoft }]}>
              <Text style={{ flex: 1, fontSize: 14, color: colors.warning }}>
                {/* Gelen bilgi elle değiştirildikten sonra müşteri değişmişse kimin bilgisi olduğu görünsün. */}
                {filled.ad === form.musteriAdi.trim() ? "" : `${filled.ad}: `}
                {`${isoToTr(filled.tarih)} tarihli formdan dolduruldu, kontrol edin.`}
                {filled.ilacEksik ? " O formdaki bir ilaç artık listenizde yok, eklenmedi." : ""}
              </Text>
              <Button
                title="Boşalt"
                size="sm"
                variant="ghost"
                accessibilityLabel="Önceki formdan gelen bilgileri boşalt"
                onPress={() => {
                  setFilled(null);
                  update(EMPTY_WORK);
                }}
              />
            </View>
          ) : null}
        </Section>

        <Section title="Kullanılan ilaç" error={errors.biocides} onLayout={at("ilac")}>
          {catalog.length === 0 ? (
            <Button title="İlaç listesini doldur (Firma ayarları)" variant="secondary" onPress={onOpenProfile} />
          ) : (
            <View style={styles.chipWrap}>
              {catalog.map((b) => (
                <Chip key={b.id} label={b.ticariAd} selected={selectedBiocideIds.has(b.id)} onPress={() => toggleBiocide(b)} />
              ))}
            </View>
          )}
          {form.biocides.map((b, i) => {
            const setBiocide = (patch: Partial<FormBiocide>) =>
              update({ biocides: form.biocides.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
            return (
              <View key={b.biocideId} style={styles.card}>
                <Text style={{ fontWeight: "800" }}>{b.ticariAd}</Text>
                <Field label="Aktif maddesi" value={b.aktifMadde} onChangeText={(t) => setBiocide({ aktifMadde: t })} />
                <Field label="Antidotu" value={b.antidot} onChangeText={(t) => setBiocide({ antidot: t })} />
                <Field
                  label="Ambalaj miktarı (kg/litre)"
                  value={b.ambalajMiktari}
                  onChangeText={(t) => setBiocide({ ambalajMiktari: t })}
                />
              </View>
            );
          })}
        </Section>

        <Section title="Uygulama şekli" error={errors.uygulamaSekilleri ?? errors.digerSekilAciklama} onLayout={at("sekil")}>
          <View style={styles.chipWrap}>
            {METHODS.map(([key, label]) => (
              <Chip key={key} label={label} selected={form.uygulamaSekilleri.includes(key)} onPress={() => toggleMethod(key)} />
            ))}
          </View>
          {form.uygulamaSekilleri.includes("diger") ? (
            <Field label="Diğer uygulama şekli" value={form.digerSekilAciklama ?? ""} onChangeText={(t) => update({ digerSekilAciklama: t })} />
          ) : null}
        </Section>

        <Section title="Uygulama yeri ve zamanı" onLayout={at("yer")}>
          <View style={styles.chipWrap}>
            {zararlilar.map((z) => (
              <Chip key={z} label={z} selected={form.hedefZararli.includes(z)} onPress={() => toggleZararli(z)} />
            ))}
          </View>
          <Field label="Hedef zararlı türü/adı" value={form.hedefZararli} onChangeText={(t) => update({ hedefZararli: t })} error={errors.hedefZararli} />
          <View style={[styles.row, { alignItems: "flex-start" }]} onLayout={at("tarih")}>
            <Field
              label="Başlangıç tarihi"
              placeholder="GG.AA.YYYY"
              value={tarihText}
              onChangeText={(t) => {
                setTarihText(t);
                const tarih = trToIso(t);
                const patch = withStartDate(form, tarih, lastValidStart.current);
                if (/^\d{4}-\d{2}-\d{2}$/.test(tarih)) lastValidStart.current = tarih;
                if (patch.bitisTarihi !== undefined && patch.bitisTarihi !== form.bitisTarihi) {
                  setBitisTarihiText(isoToTr(patch.bitisTarihi));
                }
                update(patch);
              }}
              error={errors.tarih}
              keyboardType="numbers-and-punctuation"
              containerStyle={{ flex: 1 }}
            />
            <Field
              label="Bitiş tarihi"
              placeholder="GG.AA.YYYY"
              value={bitisTarihiText}
              onChangeText={(t) => {
                setBitisTarihiText(t);
                update({ bitisTarihi: t.trim() ? trToIso(t) : "" });
              }}
              error={errors.bitisTarihi}
              keyboardType="numbers-and-punctuation"
              containerStyle={{ flex: 1 }}
            />
          </View>
          <View style={[styles.row, { alignItems: "flex-start" }]} onLayout={at("saat")}>
            <TimeField
              label="Başlangıç saati"
              value={form.baslangicSaati}
              onChange={(t) => update({ baslangicSaati: t })}
              error={errors.baslangicSaati}
            />
            <TimeField
              label="Bitiş saati"
              value={form.bitisSaati}
              onChange={(t) => update({ bitisSaati: t })}
              error={errors.bitisSaati}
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
            <View onLayout={at("daire")}>
              <Field label="Daire sayısı" value={form.daireSayisi ?? ""} onChangeText={(t) => update({ daireSayisi: t })} keyboardType="number-pad" error={errors.daireSayisi} />
            </View>
          ) : null}
          <View onLayout={at("alan")}>
            <Field label="Alan (m²)" value={form.alanM2} onChangeText={(t) => update({ alanM2: t })} keyboardType="decimal-pad" error={errors.alanM2} />
          </View>
        </Section>

        <Section title="Güvenlik önlemleri, öneri ve uyarılar" error={errors.oneriler} onLayout={at("oneri")}>
          <View style={styles.chipWrap}>
            {oneriMetinleri.map((o) => (
              <Chip key={o} label={o.length > 38 ? `${o.slice(0, 36)}…` : o} selected={form.oneriler.includes(o)} onPress={() => appendOneri(o)} />
            ))}
          </View>
          <Field label="Öneri ve uyarılar" value={form.oneriler} onChangeText={(t) => update({ oneriler: t })} multiline />
        </Section>

        <Section title="Uygulayıcı" error={errors.uygulayicilar} onLayout={at("uygulayici")}>
          <Field label="Uygulayıcı/lar adı, soyadı" value={form.uygulayicilar} onChangeText={(t) => update({ uygulayicilar: t })} />
          {profile ? <Text style={styles.muted}>Ekip sorumlusu: {profile.ekipSorumlusu}</Text> : null}
        </Section>
      </ScrollView>

      {/* Klavye açıkken düğme yazılan alanın üstünde durmasın. */}
      {keyboard ? null : (
        <View style={[styles.bottomBar, { bottom: insets.bottom + spacing.lg }]}>
          <Button title={missing.length ? `${missing.length} eksik alan · göster` : "İmzaya geç"} size="lg" onPress={goSign} flex />
        </View>
      )}
    </View>
  );
}
