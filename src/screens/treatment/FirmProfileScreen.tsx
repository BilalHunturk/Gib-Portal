import * as Crypto from "expo-crypto";
import * as ImagePicker from "expo-image-picker";
import React, { useEffect, useState } from "react";
import { Alert, Image, Modal, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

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
import type { Biocide, FirmProfile } from "../../modules/treatment/treatment.types";
import { Button, Field, spacing } from "../../ui";
import { EditableChipList, ScreenHeader, Section, styles } from "./common";

export const DEFAULT_ZARARLILAR = ["Hamamböceği", "Fare / sıçan", "Karınca", "Pire", "Sinek", "Kene"];
export const DEFAULT_ONERILER = [
  "Uygulamadan sonra ortamı en az 2 saat havalandırın.",
  "Gıda ve mutfak eşyalarını uygulama alanından uzak tutun.",
  "Çocukları ve evcil hayvanları uygulama alanına sokmayın.",
];

const EMPTY_PROFILE: FirmProfile = {
  firmaAdi: "",
  adres: "",
  mesulMudur: "",
  uygulayicilar: "",
  telefon: "",
  faks: "",
  web: "",
  izinTarihi: "",
  izinSayisi: "",
  ekipSorumlusu: "",
};

const EMPTY_BIOCIDE: Omit<Biocide, "id"> = {
  ticariAd: "",
  ruhsatTarihi: "",
  ruhsatSayisi: "",
  aktifMadde: "",
  antidot: "",
  ambalajMiktari: "",
};

type Props = { onBack: () => void };

export function FirmProfileScreen({ onBack }: Props) {
  const insets = useSafeAreaInsets();
  const [profile, setProfile] = useState<FirmProfile>(EMPTY_PROFILE);
  const [biocides, setBiocides] = useState<Biocide[]>([]);
  const [zararlilar, setZararlilar] = useState<string[]>([]);
  const [oneriler, setOneriler] = useState<string[]>([]);
  const [signing, setSigning] = useState(false);
  const [editing, setEditing] = useState<Biocide | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      await initTreatmentTables();
      setProfile((await getFirmProfile()) ?? EMPTY_PROFILE);
      setBiocides(await listBiocides());
      setZararlilar(await getSetting(SETTING_KEYS.hedefZararlilar, DEFAULT_ZARARLILAR));
      setOneriler(await getSetting(SETTING_KEYS.oneriMetinleri, DEFAULT_ONERILER));
    })().catch((err) => Alert.alert("Hata", String(err?.message ?? err)));
  }, []);

  const set = (key: keyof FirmProfile) => (value: string) => setProfile((p) => ({ ...p, [key]: value }));

  async function pickImage(field: "stampPng" | "antetPng", fromCamera: boolean) {
    try {
      if (fromCamera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          Alert.alert("İzin gerekli", "Fotoğraf çekmek için kamera izni verin.");
          return;
        }
      }
      const options: ImagePicker.ImagePickerOptions = {
        mediaTypes: ["images"],
        allowsEditing: true,
        quality: 0.7,
        base64: true,
      };
      const result = fromCamera
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
      const asset = result.canceled ? null : result.assets[0];
      if (asset?.base64) {
        const mime = asset.mimeType ?? "image/jpeg";
        setProfile((p) => ({ ...p, [field]: `data:${mime};base64,${asset.base64}` }));
      }
    } catch (err: any) {
      Alert.alert("Görsel eklenemedi", err?.message ?? String(err));
    }
  }

  async function save() {
    setSaving(true);
    try {
      await saveFirmProfile(profile);
      await setSetting(SETTING_KEYS.hedefZararlilar, zararlilar);
      await setSetting(SETTING_KEYS.oneriMetinleri, oneriler);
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
    <View style={[styles.screen, { paddingTop: insets.top + spacing.md }]}>
      <ScreenHeader title="Firma Ayarları" subtitle="Ek-1 formunda her seferinde aynı kalan bilgiler" onBack={onBack} />

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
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

        <Section title="Form başlığı (antet)">
          {profile.antetPng ? (
            <Image source={{ uri: profile.antetPng }} style={[styles.imagePreview, { width: "100%", height: 110 }]} />
          ) : (
            <Text style={styles.muted}>
              Matbu formun üst kısmını (firma adı, logolar, EK-1) fotoğraflayıp kırpın. PDF'in en üstüne bu görsel basılır.
            </Text>
          )}
          <View style={styles.row}>
            <Button title="Fotoğraf çek" variant="secondary" onPress={() => pickImage("antetPng", true)} flex />
            <Button title="Galeriden seç" variant="ghost" onPress={() => pickImage("antetPng", false)} flex />
          </View>
          {profile.antetPng ? (
            <Button title="Başlığı kaldır" size="sm" variant="danger" onPress={() => setProfile((p) => ({ ...p, antetPng: undefined }))} />
          ) : null}
        </Section>

        <Section title="Kaşe">
          {profile.stampPng ? <Image source={{ uri: profile.stampPng }} style={styles.imagePreview} /> : (
            <Text style={styles.muted}>Kaşeyi beyaz bir kâğıda basıp fotoğrafını çekin.</Text>
          )}
          <View style={styles.row}>
            <Button title="Fotoğraf çek" variant="secondary" onPress={() => pickImage("stampPng", true)} flex />
            <Button title="Galeriden seç" variant="ghost" onPress={() => pickImage("stampPng", false)} flex />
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
          <EditableChipList items={zararlilar} onChange={setZararlilar} placeholder="Yeni zararlı" />
        </Section>

        <Section title="Hazır öneri ve uyarı metinleri">
          <EditableChipList items={oneriler} onChange={setOneriler} placeholder="Yeni metin" />
        </Section>
      </ScrollView>

      <View style={[styles.bottomBar, { bottom: insets.bottom + spacing.lg }]}>
        <Button title="Kaydet" onPress={save} loading={saving} flex />
      </View>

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
          <View style={[styles.screen, { paddingTop: insets.top + spacing.md }]}>
            <ScreenHeader title="İlaç bilgileri" onBack={() => setEditing(null)} />
            <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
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
            <View style={[styles.bottomBar, { bottom: insets.bottom + spacing.lg }]}>
              <Button title="Vazgeç" variant="ghost" onPress={() => setEditing(null)} />
              <Button title="Kaydet" onPress={saveEditedBiocide} flex />
            </View>
          </View>
        ) : null}
      </Modal>
    </View>
  );
}
