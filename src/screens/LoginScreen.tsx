import React, { useEffect, useRef, useState } from "react";
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import * as SecureStore from "expo-secure-store";

import { GibService } from "../services/gib";
import { Button, EnvBadge, Field, colors, radius, spacing, typography } from "../ui";

const REMEMBER_KEY = "gib_remember_me";
const USERNAME_KEY = "gib_username";
const PASSWORD_KEY = "gib_password";

type Props = {
  gib: GibService;
  onLoggedIn: () => void;
  /** Açılıştaki otomatik giriş olmadıysa nedeni. */
  autoLoginError?: string;
};

export function LoginScreen({ gib, onLoggedIn, autoLoginError }: Props) {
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
      const savedRemember = await SecureStore.getItemAsync(REMEMBER_KEY);
      if (savedRemember === "true") {
        const savedUsername = await SecureStore.getItemAsync(USERNAME_KEY);
        const savedPassword = await SecureStore.getItemAsync(PASSWORD_KEY);
        setRememberMe(true);
        setUsername(savedUsername ?? "");
        setPassword(savedPassword ?? "");
      }
    } catch {
      // Kayıtlı bilgi okunamazsa kullanıcı elle girer.
    }
  }

  async function saveCredentialsIfNeeded() {
    if (rememberMe) {
      await SecureStore.setItemAsync(REMEMBER_KEY, "true");
      await SecureStore.setItemAsync(USERNAME_KEY, username.trim());
      await SecureStore.setItemAsync(PASSWORD_KEY, password.trim());
    } else {
      await SecureStore.deleteItemAsync(REMEMBER_KEY);
      await SecureStore.deleteItemAsync(USERNAME_KEY);
      await SecureStore.deleteItemAsync(PASSWORD_KEY);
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
      await saveCredentialsIfNeeded();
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
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.brand}>
          <Image source={require("../../assets/icon.png")} style={styles.logo} />
          <Text style={styles.title}>GİB Fatura</Text>
          <Text style={styles.subtitle}>
            e-Arşiv faturalarınızı cepten kesin, PDF olarak paylaşın ve SMS ile onaylayın.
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
        </View>

        <Text style={styles.footer}>
          Bilgileriniz yalnızca GİB e-Arşiv portalına gönderilir.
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
});
