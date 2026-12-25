import * as Crypto from "expo-crypto";
import { useFocusEffect } from "@react-navigation/native";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, AppState, BackHandler, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { CustomerDraft } from "../../modules/treatment/customer";
import { FormErrors, customerFields, draftFromForm, renameCustomer, validateForDraft, withStartDate } from "../../modules/treatment/formRules";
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
import { Button, Field, SegmentedControl, spacing } from "../../ui";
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

type RecentCustomer ={ musteriAdi: string; uygulamaAdresi: string };

/** Önceki formlardaki müşteri adları (en yeni önce, tekrarsız). */
function recentCustomers(forms: TreatmentForm[], limit: number): RecentCustomer[] {
  const seen = new Set<string>();
  const out: RecentCustomer[] = [];
  for (const f of forms) {
    const name = f.musteriAdi.trim();
    const key = trLower(name);
    if (!name || seen.has(key)) continue;
    seen.add(key);
    out.push({ musteriAdi: name, uygulamaAdresi: f.uygulamaAdresi });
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
  const [errors, setErrors] = useState<FormErrors>({});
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
      const f =
        existing ??
        (source
          ? draftFromForm(source, Crypto.randomUUID(), new Date(), copyMode)
          : { ...newForm(p), ...(customer ? customerFields(customer) : {}), ...(visitId ? { visitId } : {}) });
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

  const selectedBiocideIds = useMemo(() => new Set(form?.biocides.map((b) => b.biocideId)), [form?.biocides]);

  if (!form) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top + spacing.md }]}>
        <ScreenHeader title="İlaçlama Formu" onBack={onBack} />
      </View>
    );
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
      await saveForm({ ...form, updatedAt: new Date().toISOString() });
      unsaved.current = null; // imzalanan formun üstüne taslak yazılmasın
      onGoSign(form.id);
    } catch (err: any) {
      Alert.alert("Kaydedilemedi", err?.message ?? String(err));
    }
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top + spacing.md }]}>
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

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Section title="Müşteri">
          {recent.length > 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <View style={styles.row}>
                {recent.map((c) => (
                  <Chip
                    key={c.musteriAdi}
                    label={c.musteriAdi}
                    selected={c.musteriAdi === form.musteriAdi.trim()}
                    onPress={() => update({ ...renameCustomer(form, c.musteriAdi), uygulamaAdresi: c.uygulamaAdresi })}
                  />
                ))}
              </View>
            </ScrollView>
          ) : null}
          <Field
            label="Müşteri adı (formda yazacak başlık)"
            value={form.musteriAdi}
            onChangeText={(t) => update(renameCustomer(form, t))}
            placeholder="Örn. Örnek Otel"
            error={errors.musteri}
          />
          <Field
            label="Uygulama adresi"
            value={form.uygulamaAdresi}
            onChangeText={(t) => update({ uygulamaAdresi: t })}
            placeholder="Mahalle, cadde/sokak, no, ilçe/şehir"
            multiline
            error={errors.uygulamaAdresi}
          />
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
          <View style={styles.row}>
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
          <View style={styles.row}>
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
