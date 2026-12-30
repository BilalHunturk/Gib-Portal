import React, { useEffect, useRef, useState } from "react";
import {
  Image,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GIB_PORTAL_URL } from "../config/links";
import { GibService } from "../services/gib";
import { readCredentials, writeCredentials } from "../session/credentials";
import { Button, EnvBadge, Field, colors, radius, spacing, typography, useKeyboardInset } from "../ui";

type Props = {
  gib: GibService;
  onLoggedIn: () => void;
  /** Açılıştaki otomatik giriş olmadıysa nedeni. */
  autoLoginError?: string;
  /** Pencere olarak açıldıysa girmeden kapatır. */
  onCancel?: () => void;
  /** Hesapsız deneme modunu açar; verilmezse düğme görünmez. */
  onDemo?: () => void;
};

export function LoginScreen({ gib, onLoggedIn, autoLoginError, onCancel, onDemo }: Props) {
  const keyboardInset = useKeyboardInset();
  const insets = useSafeAreaInsets();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const passwordRef = useRef<TextInput | null>(null);

  useEffect(() => {
    // "Beni hatırla" açıksa (çıkış sonrası dahil) kayıtlı bilgileri forma getir.
    loadSavedCredentialsForDisplay();
  }, []);

  useEffect(() => {
    if (autoLoginError) {
      setError(`Otomatik giriş yapılamadı. ${autoLoginError}`);
    }
  }, [autoLoginError]);

  async function loadSavedCredentialsForDisplay() {
    try {
      const saved = await readCredentials();
      if (saved) {
        setRememberMe(true);
        setUsername(saved.username);
        setPassword(saved.password);
      }
    } catch {
      // Kayıtlı bilgi okunamazsa kullanıcı elle girer.
    }
  }

  async function handleLogin() {
    setError("");

    if (!username.trim() || !password.trim()) {
      setError("Kullanıcı kodu ve parola giriniz.");
      return;
    }

    try {
      setLoading(true);
      await gib.login(username.trim(), password.trim());
      await writeCredentials(rememberMe ? { username: username.trim(), password: password.trim() } : null);
      onLoggedIn();
    } catch (err: any) {
      setError(err?.message ?? "Giriş sırasında hata oluştu.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={[styles.container, { paddingTop: insets.top + spacing.lg }, Platform.OS === "android" && keyboardInset > 0 && { paddingBottom: spacing.xl + keyboardInset }]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.brand}>
          <Image source={require("../../assets/login-logo.png")} style={styles.logo} />
          <Text style={styles.title}>GİB girişi</Text>
          <Text style={styles.subtitle}>
            Fatura kesmek ve faturaları görmek için e-Arşiv portal bilgilerinizi yazın. Formlar, risk analizleri ve teklifler girişsiz çalışır.
          </Text>
          <EnvBadge style={styles.centered} />
        </View>

        <View style={styles.card}>
          <Field
            label="Kullanıcı kodu"
            placeholder="e-Arşiv portal kullanıcı kodunuz"
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username"
            textContentType="username"
            returnKeyType="next"
            onSubmitEditing={() => passwordRef.current?.focus()}
            editable={!loading}
          />

          <Field
            ref={passwordRef}
            label="Parola"
            value={password}
            onChangeText={setPassword}
            secureTextEntry={!showPassword}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="password"
            textContentType="password"
            returnKeyType="go"
            onSubmitEditing={handleLogin}
            editable={!loading}
            rightAccessory={
              <Pressable
                onPress={() => setShowPassword((value) => !value)}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={showPassword ? "Parolayı gizle" : "Parolayı göster"}
              >
                <Text style={styles.toggle}>{showPassword ? "Gizle" : "Göster"}</Text>
              </Pressable>
            }
          />

          <View style={styles.rememberRow}>
            <View style={styles.rememberText}>
              <Text style={styles.rememberTitle}>Beni hatırla</Text>
              <Text style={styles.rememberNote}>
                Bilgiler bu cihazın güvenli alanında saklanır.
              </Text>
            </View>
            <Switch
              value={rememberMe}
              onValueChange={setRememberMe}
              disabled={loading}
              trackColor={{ true: colors.primary, false: colors.borderStrong }}
              thumbColor={colors.surface}
            />
          </View>

          {error ? (
            <View style={styles.errorBox} accessibilityLiveRegion="polite">
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <Button title="Giriş yap" onPress={handleLogin} loading={loading} />
          {onCancel ? <Button title="Vazgeç" variant="ghost" onPress={onCancel} disabled={loading} /> : null}
        </View>

        {onDemo ? (
          <View style={styles.demo}>
            <Button title="Deneme modunu aç" variant="secondary" onPress={onDemo} disabled={loading} />
            <Text style={styles.footer}>Hesap gerekmez. Örnek faturalar, GİB'e bir şey gitmez.</Text>
          </View>
        ) : null}

        <Text style={styles.footer}>
          Bilgileriniz yalnızca GİB e-Arşiv portalına gönderilir.
        </Text>
        <Text style={styles.notice}>
          İlaçlama Defteri, Gelir İdaresi Başkanlığı'nın (GİB) resmî uygulaması değildir ve GİB ile bağlantılı değildir.
          Resmî portal:{" "}
          <Text style={styles.link} accessibilityRole="link" onPress={() => void Linking.openURL(GIB_PORTAL_URL).catch(() => undefined)}>
            earsivportal.efatura.gov.tr
          </Text>
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    backgroundColor: colors.background,
  },
  container: {
    flexGrow: 1,
    justifyContent: "center",
    padding: spacing.xl - 4,
    gap: spacing.xl,
  },
  brand: {
    alignItems: "center",
    gap: spacing.sm,
  },
  logo: {
    width: 72,
    height: 72,
    borderRadius: radius.lg + 2,
    marginBottom: spacing.xs,
  },
  title: {
    fontSize: 28,
    fontWeight: "800",
    color: colors.text,
  },
  subtitle: {
    ...typography.body,
    color: colors.textMuted,
    textAlign: "center",
    maxWidth: 320,
    lineHeight: 21,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: "#e9ecf0",
    padding: spacing.lg + 4,
    gap: spacing.lg,
  },
  demo: {
    gap: spacing.sm,
  },
  centered: {
    alignSelf: "center",
  },
  toggle: {
    color: colors.primary,
    fontWeight: "700",
  },
  rememberRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  rememberText: {
    flex: 1,
    gap: 2,
  },
  rememberTitle: {
    fontWeight: "700",
    color: colors.text,
  },
  rememberNote: typography.hint,
  errorBox: {
    backgroundColor: colors.dangerSoft,
    borderRadius: radius.sm,
    padding: spacing.md,
  },
  errorText: {
    color: colors.danger,
    fontWeight: "600",
  },
  footer: {
    ...typography.hint,
    textAlign: "center",
  },
  notice: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.textMuted,
    textAlign: "center",
  },
  link: {
    color: colors.primary,
    fontWeight: "700",
  },
});
