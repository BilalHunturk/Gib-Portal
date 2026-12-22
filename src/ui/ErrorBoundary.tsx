import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { Button } from "./Button";
import { colors, spacing } from "./theme";

type Props = {
  children: React.ReactNode;
  /** Verilirse "Geri dön" düğmesi de çıkar. */
  onBack?: () => void;
};

type State = { error: Error | null };

/** İçindeki ekran çizilirken hata verirse uygulama kapanmaz; yeniden deneme sunulur. */
export class ErrorBoundary extends React.Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: unknown): State {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    const { onBack } = this.props;
    return (
      <View style={styles.container} accessibilityLiveRegion="polite">
        <Text style={styles.title}>Bir sorun oldu</Text>
        <Text style={styles.text}>
          Bu ekran açılamadı. Kayıtlı bilgileriniz duruyor. Fatura gönderirken olduysa, yeniden kesmeden önce Faturalar
          listesine bakın.
        </Text>
        <Button title="Yeniden dene" onPress={() => this.setState({ error: null })} />
        {onBack ? <Button title="Geri dön" variant="secondary" onPress={onBack} /> : null}
        <Text style={styles.detail} selectable>
          Ayrıntı: {error.message || error.name}
        </Text>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    padding: spacing.xl,
    gap: spacing.md,
    backgroundColor: colors.background,
  },
  title: { fontSize: 22, fontWeight: "800", color: colors.text },
  text: { fontSize: 15, lineHeight: 22, color: colors.textMuted },
  detail: { fontSize: 12, color: colors.textSubtle },
});
