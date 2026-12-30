import { useNavigation, useRoute } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React, { useState } from "react";
import { Alert, Linking, Pressable, StyleSheet, View } from "react-native";

import { expo } from "../../app.json";
import { PRIVACY_URL, SUPPORT_EMAIL } from "../config/links";
import { useGib } from "../session/GibSession";
import { SideMenu, colors, radius, touchTarget } from "../ui";
import type { RootStackParamList } from "./AppNavigator";

const PAGES = [
  { name: "FirmProfile", label: "Firma ayarları" },
  { name: "AgendaSettings", label: "Ajanda ayarları" },
  { name: "OfferText", label: "Teklif metni" },
  { name: "BankInfo", label: "Banka bilgileri" },
  { name: "DriveBackup", label: "Yedekleme" },
] as const;

const openPrivacy = () =>
  Linking.openURL(PRIVACY_URL).catch(() => Alert.alert("Sayfa açılamadı", "İnternet bağlantınızı kontrol edin."));

/** Telefonun posta uygulamasında boş bir ileti açar; göndermek kullanıcıya kalır. */
const openSupport = () =>
  Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`${expo.name} ${expo.version}`)}`).catch(() =>
    Alert.alert("E-posta uygulaması açılamadı", `Bize ${SUPPORT_EMAIL} adresinden yazabilirsiniz.`)
  );

/** Her sayfanın sağ üstündeki ☰ ve açtığı menü. Ayar ekranı üste açılır, alttaki sayfada yazılanlar durur. */
export function MenuButton({ disabled }: { disabled?: boolean }) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute();
  const { status, demo, requireGib, logout } = useGib();
  const [open, setOpen] = useState(false);

  // İlk kurulum bitmeden menü yok; kurulum adımı atlanmasın.
  const root = navigation.getParent() ?? navigation;
  if (root.getState()?.routes[0]?.name === "Setup") return null;

  const signedIn = status === "in" || status === "expired";
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel="Menüyü aç"
        style={({ pressed }) => [styles.button, pressed && { backgroundColor: colors.primarySoft }]}
      >
        <View style={styles.bar} />
        <View style={styles.bar} />
        <View style={styles.bar} />
      </Pressable>
      <SideMenu
        visible={open}
        onClose={() => setOpen(false)}
        groups={[
          PAGES.map(({ name, label }) => ({ label, current: route.name === name, onPress: () => navigation.navigate(name) })),
          [
            { label: "Bize yazın", onPress: openSupport },
            { label: "Gizlilik politikası", onPress: openPrivacy },
          ],
        ]}
        footer={
          signedIn
            ? { label: demo ? "Deneme modundan çık" : "GİB oturumunu kapat", onPress: logout }
            : { label: "GİB'e giriş yap", onPress: () => requireGib(), disabled: status !== "out" }
        }
      />
    </>
  );
}

const styles = StyleSheet.create({
  button: { width: touchTarget, height: touchTarget, alignItems: "center", justifyContent: "center", gap: 5, borderRadius: radius.md },
  bar: { width: 22, height: 2.5, borderRadius: 2, backgroundColor: colors.text },
});
