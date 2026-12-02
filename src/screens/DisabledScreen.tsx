import React from "react";
import { Text, View } from "react-native";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";

import { colors, spacing } from "../ui";

/** Uzaktan imha sonrası gösterilen, başka hiçbir şeye izin vermeyen ekran. */
export function DisabledScreen() {
  // App.tsx seviyesinde SafeAreaProvider yok (navigasyon kendi sağlayıcısını kurar).
  return (
    <SafeAreaProvider>
      <DisabledContent />
    </SafeAreaProvider>
  );
}

function DisabledContent() {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={{
        flex: 1,
        justifyContent: "center",
        padding: spacing.lg,
        paddingTop: insets.top + spacing.lg,
        backgroundColor: colors.background,
        gap: spacing.md,
      }}
    >
      <Text style={{ fontSize: 22, fontWeight: "800", color: colors.text }}>Uygulama durduruldu</Text>
      <Text style={{ fontSize: 15, lineHeight: 22, color: colors.textMuted }}>
        Uygulamada bir sorun tespit edildiği için uygulama durduruldu. Lütfen geliştiriciyle iletişime geçin.
      </Text>
    </View>
  );
}
