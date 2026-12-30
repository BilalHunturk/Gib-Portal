import React, { ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ActivityIndicator, Alert, Modal, StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";

import { LoginScreen } from "../screens/LoginScreen";
import type { GibService } from "../services/gib";
import { Button, colors, spacing } from "../ui";
import type { GibState, SessionStore } from "./sessionStore";

type GibSession = GibState & {
  gib: GibService;
  /** Oturum açıksa işi hemen yapar; değilse giriş penceresini açar, girilince yapar. */
  requireGib: (action?: () => void) => void;
  loggedIn: () => void;
  /** Hesapsız deneme; örnek faturalar gösterilir. */
  startDemo: () => void;
  logout: () => void;
};

const Context = createContext<GibSession | null>(null);

export function useGib(): GibSession {
  const session = useContext(Context);
  if (!session) throw new Error("useGib yalnız GibSessionProvider içinde kullanılır");
  return session;
}

export function GibSessionProvider({ gib, store, children }: { gib: GibService; store: SessionStore; children: ReactNode }) {
  const state = useSyncExternalStore(store.subscribe, store.getState);
  // Giriş bekleyen iş; doluyken giriş penceresi açıktır.
  const [pending, setPending] = useState<{ run: () => void } | null>(null);

  const requireGib = useCallback(
    (action: () => void = () => {}) => {
      if (store.getState().status === "in") action();
      else setPending({ run: action });
    },
    [store]
  );

  useEffect(() => {
    if (!pending || state.status !== "in") return;
    setPending(null);
    pending.run();
  }, [pending, state.status]);

  useEffect(() => {
    gib.setSessionExpiredHandler(() => store.expire());
    return () => gib.setSessionExpiredHandler(null);
  }, [gib, store]);

  useEffect(() => {
    if (state.status !== "expired") return;
    Alert.alert("GİB oturumu kapandı", "Fatura işlemlerine devam etmek için yeniden giriş yapın.", [
      { text: "Sonra", style: "cancel" },
      { text: "Giriş yap", onPress: () => requireGib() },
    ]);
  }, [state.status, requireGib]);

  const session = useMemo<GibSession>(
    () => ({
      ...state,
      gib,
      requireGib,
      loggedIn: store.loggedIn,
      startDemo: store.startDemo,
      logout: () => {
        store.logout().catch((err) => Alert.alert("Çıkış uyarısı", err?.message ?? "GİB oturumu kapatılırken hata oluştu."));
      },
    }),
    [state, gib, requireGib, store]
  );

  const cancel = () => setPending(null);
  return (
    <Context.Provider value={session}>
      {children}
      <Modal
        visible={Boolean(pending) && state.status !== "in"}
        animationType="slide"
        onRequestClose={cancel}
        statusBarTranslucent
        navigationBarTranslucent
      >
        <SafeAreaProvider>
          <GibLogin session={session} onCancel={cancel} />
        </SafeAreaProvider>
      </Modal>
    </Context.Provider>
  );
}

/** Giriş formu; otomatik giriş ya da çıkış sürüyorsa bekleme yazısı. */
function GibLogin({ session, onCancel, onDemo }: { session: GibSession; onCancel?: () => void; onDemo?: () => void }) {
  if (session.status === "checking" || session.status === "leaving") {
    return (
      <View style={styles.wait}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.waitText}>{session.status === "leaving" ? "Çıkış yapılıyor…" : "GİB'e bağlanılıyor…"}</Text>
        {onCancel ? <Button title="Vazgeç" variant="ghost" size="sm" onPress={onCancel} /> : null}
      </View>
    );
  }
  return (
    <LoginScreen gib={session.gib} onLoggedIn={session.loggedIn} autoLoginError={session.error} onCancel={onCancel} onDemo={onDemo} />
  );
}

/**
 * GİB isteyen sekmenin içeriği. Oturum kullanırken düşerse içerik kapanmaz,
 * altında yeniden giriş çubuğu çıkar; çıkış yapılınca giriş ekranına döner.
 */
export function GibGate({ children, corner }: { children: ReactNode; /** Giriş ekranının sağ üst köşesi. */ corner?: ReactNode }) {
  const session = useGib();
  const insets = useSafeAreaInsets();
  const opened = useRef(false);
  if (session.status === "in") opened.current = true;
  else if (session.status !== "expired") opened.current = false;

  if (opened.current) return <WithExpiredBar>{children}</WithExpiredBar>;
  return (
    <View style={styles.fill}>
      {/* Deneme yalnız buradan açılır: giriş penceresinin altında yazılmakta olan gerçek fatura olabilir. */}
      <GibLogin session={session} onDemo={session.status === "out" ? session.startDemo : undefined} />
      <View style={[styles.corner, { top: insets.top + spacing.sm }]}>{corner}</View>
    </View>
  );
}

/**
 * Oturum düştüğünde ya da menüden çıkılınca ekranı kapatmadan yeniden giriş
 * çubuğu, deneme modunda ise örnek verilerle çalışıldığını gösterir.
 */
export function WithExpiredBar({ children, bottomInset = 0 }: { children: ReactNode; bottomInset?: number }) {
  const { status, demo, requireGib, logout } = useGib();
  return (
    <View style={styles.fill}>
      <View style={styles.fill}>{children}</View>
      {status === "expired" || status === "out" ? (
        <View style={[styles.bar, { paddingBottom: spacing.sm + bottomInset }]}>
          <Text style={styles.barText}>GİB oturumu kapandı.</Text>
          <Button title="Giriş yap" size="sm" onPress={() => requireGib()} />
        </View>
      ) : null}
      {status === "in" && demo ? (
        <View style={[styles.bar, { paddingBottom: spacing.sm + bottomInset }]}>
          <Text style={styles.barText}>Deneme modu: GİB'e bir şey gitmez.</Text>
          <Button title="Çık" accessibilityLabel="Deneme modundan çık" size="sm" onPress={logout} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  corner: { position: "absolute", right: spacing.lg },
  wait: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.md, backgroundColor: colors.background },
  waitText: { color: colors.textMuted },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    backgroundColor: colors.warningSoft,
  },
  barText: { flex: 1, color: colors.warning, fontWeight: "700" },
});
