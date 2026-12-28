import * as Crypto from "expo-crypto";
import * as ImagePicker from "expo-image-picker";
import { useFocusEffect } from "@react-navigation/native";
import React, { useCallback, useState } from "react";
import { Alert, Image, Modal, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ImageShrinker } from "../../modules/treatment/ImageShrinker";
import { SignaturePad } from "../../modules/treatment/SignaturePad";
import {
  SETTING_KEYS,
  deleteBiocide,
  getFirmProfile,
  getSetting,
  initTreatmentTables,
  listBiocides,
  saveBiocide,
  saveFirmProfile,
  setSetting,
} from "../../modules/treatment/treatmentDb";
import { EMPTY_PROFILE } from "../../modules/treatment/defaultProfile";
import type { Biocide, FirmProfile } from "../../modules/treatment/treatment.types";
import { Button, Field, spacing, useKeyboardInset } from "../../ui";
import { useConfirmLeave } from "../useConfirmLeave";
import { useEditedCopy } from "../useEditedCopy";
import { EditableChipList, ScreenHeader, Section, styles } from "./common";

export const DEFAULT_ZARARLILAR = ["Hamamböceği", "Fare / sıçan", "Karınca", "Pire", "Sinek", "Kene"];
export const DEFAULT_ONERILER = [
  "Uygulamadan sonra ortamı en az 2 saat havalandırın.",
  "Gıda ve mutfak eşyalarını uygulama alanından uzak tutun.",
  "Çocukları ve evcil hayvanları uygulama alanına sokmayın.",
];


type Settings = FirmProfile & { zararlilar: string[]; oneriler: string[] };

async function readSettings(): Promise<Settings> {
  await initTreatmentTables();
  const profile = await getFirmProfile();
  const zararlilar = await getSetting(SETTING_KEYS.hedefZararlilar, DEFAULT_ZARARLILAR);
  const oneriler = await getSetting(SETTING_KEYS.oneriMetinleri, DEFAULT_ONERILER);
  return { ...profile, zararlilar, oneriler };
}

const EMPTY_BIOCIDE: Omit<Biocide, "id"> = {
  ticariAd: "",
  ruhsatTarihi: "",
  ruhsatSayisi: "",
  aktifMadde: "",
  antidot: "",
  ambalajMiktari: "",
};

const EMPTY_SETTINGS: Settings = { ...EMPTY_PROFILE, zararlilar: [], oneriler: [] };

type Props = {
  onBack: () => void;
  /** İlk kurulumda: geri yerine "sonra" ve yedekten getirme seçenekleri. */
  setup?: { onSkip: () => void; onRestore: () => void };
};

export function FirmProfileScreen({ onBack, setup }: Props) {
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardInset();
  const { value: profile, setValue: setProfile, toSave, changed } = useEditedCopy<Settings>(EMPTY_SETTINGS, readSettings);
  const { zararlilar, oneriler } = profile;
  const [biocides, setBiocides] = useState<Biocide[]>([]);
  /** Seçilen, küçültülmeyi bekleyen logo ya da kaşe. */
  const [picked, setPicked] = useState<{ field: "logoPng" | "stampPng"; src: string } | null>(null);
  const [signing, setSigning] = useState(false);
  const [editing, setEditing] = useState<Biocide | null>(null);
  const [saving, setSaving] = useState(false);
  const allowLeave = useConfirmLeave(!setup && (changed || Boolean(picked)), "Yaptığınız değişiklikler kaydedilmedi.");

  useFocusEffect(
    useCallback(() => {
      initTreatmentTables()
        .then(listBiocides)
        .then(setBiocides, (err) => Alert.alert("Hata", String(err?.message ?? err)));
    }, [])
  );

  const set = (key: keyof FirmProfile) => (value: string) => setProfile((p) => ({ ...p, [key]: value }));

  async function pickImage(field: "logoPng" | "stampPng", fromCamera: boolean) {
    try {
      if (fromCamera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          Alert.alert("İzin gerekli", "Fotoğraf çekmek için kamera izni verin.");
          return;
        }
      }
      // Kırpma ve sıkıştırma saydam zemini siyaha çevirir; hazır logo olduğu gibi alınır.
      const asIs = field === "logoPng" && !fromCamera;
      const options: ImagePicker.ImagePickerOptions = {
        mediaTypes: ["images"],
        allowsEditing: !asIs,
        quality: asIs ? 1 : 0.7,
        base64: true,
      };
      const result = fromCamera
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
      const asset = result.canceled ? null : result.assets[0];
      if (asset?.base64) {
        const mime = asset.mimeType ?? "image/jpeg";
        setPicked({ field, src: `data:${mime};base64,${asset.base64}` });
      }
    } catch (err: any) {
      Alert.alert("Görsel eklenemedi", err?.message ?? String(err));
    }
  }

  async function save() {
    if (!profile.firmaAdi.trim()) {
      Alert.alert("Firma adı eksik", "Belgelerde görünecek firma adını yazın.");
      return;
    }
    setSaving(true);
    try {
      const { zararlilar: pests, oneriler: tips, ...firm } = await toSave();
      await saveFirmProfile(firm);
      await setSetting(SETTING_KEYS.hedefZararlilar, pests);
      await setSetting(SETTING_KEYS.oneriMetinleri, tips);
      allowLeave();
      onBack();
    } catch (err: any) {
      Alert.alert("Kaydedilemedi", err?.message ?? String(err));
    } finally {
      setSaving(false);
    }
  }

  async function saveEditedBiocide() {
    if (!editing) return;
    if (!editing.ticariAd.trim()) {
      Alert.alert("Eksik bilgi", "İlacın ticari adını yazın.");
      return;
    }
    await saveBiocide(editing);
    setBiocides(await listBiocides());
    setEditing(null);
  }

  function confirmDeleteBiocide(b: Biocide) {
    Alert.alert("İlacı sil", `${b.ticariAd} listeden silinsin mi? Daha önce imzalanmış formlar etkilenmez.`, [
      { text: "Vazgeç", style: "cancel" },
      {
        text: "Sil",
        style: "destructive",
        onPress: async () => {
          await deleteBiocide(b.id);
          setBiocides(await listBiocides());
        },
      },
    ]);
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top + spacing.md, paddingBottom: keyboard }]}>
      {setup ? (
        <ScreenHeader title="Hoş geldiniz" subtitle="Belgelerinizde görünecek firma bilgilerini bir kez yazın" />
      ) : (
        <ScreenHeader title="Firma Ayarları" subtitle="Belgelerde her seferinde aynı kalan bilgiler" onBack={onBack} />
      )}

      <ScrollView contentContainerStyle={[styles.content, keyboard > 0 && { paddingBottom: spacing.xl }]} keyboardShouldPersistTaps="handled">
        {setup ? (
          <Section title="Bu uygulamayı daha önce kullandınız mı?">
            <Text style={styles.muted}>Google Drive yedeğiniz varsa bilgileriniz ve formlarınız oradan gelir.</Text>
            <Button title="Yedekten getir" variant="secondary" size="sm" onPress={setup.onRestore} />
          </Section>
        ) : null}
        <Section title="Firma bilgileri">
          <Field label="Uygulamayı yapan firma adı" value={profile.firmaAdi} onChangeText={set("firmaAdi")} />
          <Field label="Açık adresi" value={profile.adres} onChangeText={set("adres")} multiline />
          <Field label="Mesul müdür" value={profile.mesulMudur} onChangeText={set("mesulMudur")} />
          <Field
            label="Uygulayıcı/lar adı, soyadı"
            hint="Her formda değiştirilebilir"
            value={profile.uygulayicilar}
            onChangeText={set("uygulayicilar")}
          />
          <Field label="Ekip sorumlusu" value={profile.ekipSorumlusu} onChangeText={set("ekipSorumlusu")} />
          <Field label="Telefon" value={profile.telefon} onChangeText={set("telefon")} keyboardType="phone-pad" />
          <Field label="Faks" optional value={profile.faks} onChangeText={set("faks")} keyboardType="phone-pad" />
          <Field label="Web sitesi" optional value={profile.web} onChangeText={set("web")} autoCapitalize="none" />
          <View style={styles.row}>
            <Field
              label="Müdürlük izin tarihi"
              placeholder="GG.AA.YYYY"
              value={profile.izinTarihi}
              onChangeText={set("izinTarihi")}
              containerStyle={{ flex: 1 }}
            />
            <Field
              label="İzin sayısı"
              value={profile.izinSayisi}
              onChangeText={set("izinSayisi")}
              containerStyle={{ flex: 1 }}
            />
          </View>
        </Section>

        <Section title="Logo">
          {profile.logoPng ? (
            <Image source={{ uri: profile.logoPng }} style={styles.imagePreview} />
          ) : (
            <Text style={styles.muted}>
              Ek-1 formunun, risk analizinin ve tekliflerin üstünde görünür. Eklemezseniz yalnız firma adınız yazar.
            </Text>
          )}
          <View style={styles.row}>
            <Button title="Galeriden seç" variant="secondary" onPress={() => pickImage("logoPng", false)} disabled={Boolean(picked)} flex />
            <Button title="Fotoğraf çek" variant="ghost" onPress={() => pickImage("logoPng", true)} disabled={Boolean(picked)} flex />
          </View>
          {profile.logoPng ? (
            <Button title="Logoyu kaldır" variant="danger" size="sm" onPress={() => setProfile((p) => ({ ...p, logoPng: undefined }))} />
          ) : null}
        </Section>

        <Section title="Kaşe">
          {profile.stampPng ? <Image source={{ uri: profile.stampPng }} style={styles.imagePreview} /> : (
            <Text style={styles.muted}>Kaşeyi beyaz bir kâğıda basıp fotoğrafını çekin.</Text>
          )}
          <View style={styles.row}>
            <Button title="Fotoğraf çek" variant="secondary" onPress={() => pickImage("stampPng", true)} disabled={Boolean(picked)} flex />
            <Button title="Galeriden seç" variant="ghost" onPress={() => pickImage("stampPng", false)} disabled={Boolean(picked)} flex />
          </View>
        </Section>

        <Section title="Ekip sorumlusu imzası">
          {profile.ekipSorumlusuImzaPng ? (
            <Image source={{ uri: profile.ekipSorumlusuImzaPng }} style={styles.imagePreview} />
          ) : (
            <Text style={styles.muted}>Bir kez imza atın; her forma otomatik basılır.</Text>
          )}
          <Button
            title={profile.ekipSorumlusuImzaPng ? "Yeniden imzala" : "İmza at"}
            variant="secondary"
            onPress={() => setSigning(true)}
          />
        </Section>

        <Section title="İlaç listesi">
          {biocides.length === 0 ? <Text style={styles.muted}>Kullandığınız ilaçları bir kez ekleyin.</Text> : null}
          {biocides.map((b) => (
            <View key={b.id} style={[styles.row, { justifyContent: "space-between" }]}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: "700" }}>{b.ticariAd}</Text>
                <Text style={styles.muted} numberOfLines={1}>
                  {b.aktifMadde} · {b.ambalajMiktari}
                </Text>
              </View>
              <Button title="Düzenle" size="sm" variant="ghost" onPress={() => setEditing(b)} />
              <Button title="Sil" size="sm" variant="danger" onPress={() => confirmDeleteBiocide(b)} />
            </View>
          ))}
          <Button
            title="+ İlaç ekle"
            variant="secondary"
            onPress={() => setEditing({ id: Crypto.randomUUID(), ...EMPTY_BIOCIDE })}
          />
        </Section>

        <Section title="Hedef zararlılar">
          <EditableChipList items={zararlilar} onChange={(zararlilar) => setProfile((p) => ({ ...p, zararlilar }))} placeholder="Yeni zararlı" />
        </Section>

        <Section title="Hazır öneri ve uyarı metinleri">
          <EditableChipList items={oneriler} onChange={(oneriler) => setProfile((p) => ({ ...p, oneriler }))} placeholder="Yeni metin" />
        </Section>
      </ScrollView>

      {keyboard ? null : (
        <View style={[styles.bottomBar, { bottom: insets.bottom + spacing.lg }]}>
          {setup ? <Button title="Sonra" variant="ghost" onPress={setup.onSkip} disabled={saving} /> : null}
          <Button title="Kaydet" onPress={save} loading={saving || Boolean(picked)} flex />
        </View>
      )}

      {picked ? (
        <ImageShrinker
          src={picked.src}
          onDone={(small) => {
            setPicked(null);
            if (small) setProfile((p) => ({ ...p, [picked.field]: small }));
            else Alert.alert("Görsel eklenemedi", "Bu görsel okunamadı. JPG ya da PNG biçiminde başka bir görsel seçin.");
          }}
        />
      ) : null}

      <SignaturePad
        visible={signing}
        title="Ekip sorumlusu imzası"
        onClose={() => setSigning(false)}
        onSave={(dataUrl) => {
          setProfile((p) => ({ ...p, ekipSorumlusuImzaPng: dataUrl }));
          setSigning(false);
        }}
      />

      <Modal visible={Boolean(editing)} animationType="slide" onRequestClose={() => setEditing(null)}>
        {editing ? (
          <View style={[styles.screen, { paddingTop: insets.top + spacing.md, paddingBottom: keyboard }]}>
            <ScreenHeader title="İlaç bilgileri" menu={false} onBack={() => setEditing(null)} />
            <ScrollView contentContainerStyle={[styles.content, keyboard > 0 && { paddingBottom: spacing.xl }]} keyboardShouldPersistTaps="handled">
              <Section title="Biyosidal ürün">
                <Field label="Ticari adı" value={editing.ticariAd} onChangeText={(v) => setEditing({ ...editing, ticariAd: v })} />
                <View style={styles.row}>
                  <Field
                    label="Ruhsat tarihi"
                    placeholder="GG.AA.YYYY"
                    value={editing.ruhsatTarihi}
                    onChangeText={(v) => setEditing({ ...editing, ruhsatTarihi: v })}
                    containerStyle={{ flex: 1 }}
                  />
                  <Field
                    label="Ruhsat sayısı"
                    value={editing.ruhsatSayisi}
                    onChangeText={(v) => setEditing({ ...editing, ruhsatSayisi: v })}
                    containerStyle={{ flex: 1 }}
                  />
                </View>
                <Field label="Aktif maddesi" value={editing.aktifMadde} onChangeText={(v) => setEditing({ ...editing, aktifMadde: v })} />
                <Field label="Antidotu" value={editing.antidot} onChangeText={(v) => setEditing({ ...editing, antidot: v })} />
                <Field
                  label="Ambalaj miktarı (kg/litre)"
                  hint="Formda değiştirilebilir"
                  value={editing.ambalajMiktari}
                  onChangeText={(v) => setEditing({ ...editing, ambalajMiktari: v })}
                />
              </Section>
            </ScrollView>
            {keyboard ? null : (
              <View style={[styles.bottomBar, { bottom: insets.bottom + spacing.lg }]}>
                <Button title="Vazgeç" variant="ghost" onPress={() => setEditing(null)} />
                <Button title="Kaydet" onPress={saveEditedBiocide} flex />
              </View>
            )}
          </View>
        ) : null}
      </Modal>
    </View>
  );
}
