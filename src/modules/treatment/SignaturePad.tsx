import React, { useRef, useState } from "react";
import { Modal, StyleSheet, Text, View } from "react-native";
import SignatureScreen, { SignatureViewRef } from "react-native-signature-canvas";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button, colors, spacing, typography } from "../../ui";

type Props = {
  visible: boolean;
  title: string;
  /** Yalnızca boş olmayan bir çizimle çağrılır (PNG data URL). */
  onSave: (dataUrl: string) => void;
  onClose: () => void;
};

/**
 * Tam ekran imza alanı. Kaydırılabilir bir sayfanın içinde imza atmak
 * sayfayı kaydırdığı için imza ayrı bir pencerede alınır.
 */
export function SignaturePad({ visible, title, onSave, onClose }: Props) {
  const ref = useRef<SignatureViewRef>(null);
  const insets = useSafeAreaInsets();
  const [error, setError] = useState("");

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.container, { paddingTop: insets.top + spacing.md, paddingBottom: insets.bottom + spacing.md }]}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.hint}>Parmağınızla çerçevenin içine imza atın.</Text>

        <View style={styles.canvas}>
          <SignatureScreen
            ref={ref}
            onOK={(dataUrl) => {
              setError("");
              onSave(dataUrl);
            }}
            onEmpty={() => setError("Lütfen imza atın.")}
            autoClear={false}
            imageType="image/png"
            backgroundColor="rgba(255,255,255,0)"
            penColor="#111111"
            trimWhitespace
            webStyle={`.m-signature-pad{box-shadow:none;border:none;margin:0;height:100%;width:100%}
              .m-signature-pad--body{border:none}
              .m-signature-pad--footer{display:none}
              body,html{height:100%;margin:0;background:#fff}`}
          />
        </View>

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <View style={styles.actions}>
          <Button title="Vazgeç" variant="ghost" onPress={onClose} />
          <Button
            title="Temizle"
            variant="secondary"
            onPress={() => {
              setError("");
              ref.current?.clearSignature();
            }}
          />
          <Button title="Tamam" onPress={() => ref.current?.readSignature()} flex />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
  },
  title: typography.title,
  hint: typography.hint,
  canvas: {
    flex: 1,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    borderStyle: "dashed",
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: "#fff",
  },
  error: typography.error,
  actions: {
    flexDirection: "row",
    gap: spacing.sm,
  },
});
