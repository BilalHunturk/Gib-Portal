import React, { useMemo, useState, useEffect, useRef } from "react";
import { StatusBar } from "expo-status-bar";
import { View, ActivityIndicator, Text, Alert, AppState } from "react-native";
import * as SecureStore from "expo-secure-store";

import { AppNavigator } from "./src/navigation/AppNavigator";
import { GibService } from "./src/services/gib";
import { initDriveBackup, requestBackup } from "./src/modules/backup/driveBackup";
import { GuardResult, runKillSwitchCheck } from "./src/modules/killswitch/killSwitch";
import { onImportFinished } from "./src/modules/firms/firmImporter";
import { DisabledScreen } from "./src/screens/DisabledScreen";
import { ErrorBoundary } from "./src/ui";

/** Uygulama açıkken uzaktan imha bayrağı bu aralıkla yeniden okunur. */
const KILL_CHECK_INTERVAL_MS = 10 * 60 * 1000;
/** Uygulama öne her gelişte değil, en fazla bu sıklıkta okunur. */
const KILL_CHECK_MIN_GAP_MS = 20 * 1000;

const REMEMBER_KEY = "gib_remember_me";
const USERNAME_KEY = "gib_username";
const PASSWORD_KEY = "gib_password";

export default function App() {
  return (
    <ErrorBoundary>
      <Root />
    </ErrorBoundary>
  );
}

function Root() {
  const gib = useMemo(() => new GibService(), []);

  const [loggedIn, setLoggedIn] = useState(false);
  const [loading, setLoading] = useState(true);
  /** Açılıştaki otomatik giriş olmadıysa nedeni. */
  const [autoLoginError, setAutoLoginError] = useState("");

  const [locked, setLocked] = useState(false);
  const lockedRef = useRef(false);
  const lastCheckRef = useRef(0);

  // Uzaktan imha kararı; kilit değişirse ekranı ona göre çevirir.
  function applyGuard(result: GuardResult) {
    if (result === "locked" && !lockedRef.current) {
      lockedRef.current = true;
      setLocked(true);
      setLoggedIn(false);
      setLoading(false);
    } else if (result === "ok" && lockedRef.current) {
      // Bayrak kapandı: veriler silindiği için yeniden giriş istenir.
      lockedRef.current = false;
      setLocked(false);
      setLoading(true);
      autoLoginWithSavedCredentials(Promise.resolve(result));
    }
  }

  async function checkKillSwitch(): Promise<GuardResult> {
    lastCheckRef.current = Date.now();
    const result = await runKillSwitchCheck();
    applyGuard(result);
    return result;
  }

  // Açılış: imha bayrağı ve otomatik giriş aynı anda başlar, ekran ikisi de bitince
  // açılır. Drive yedeği yalnız kilitli değilse başlar.
  useEffect(() => {
    (async () => {
      const guard = checkKillSwitch();
      autoLoginWithSavedCredentials(guard);
      if ((await guard) === "locked") return;
      initDriveBackup()
        .then(() => requestBackup())
        .catch((err) => console.warn("Drive yedeği başlatılamadı", err));
    })();

    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      if (Date.now() - lastCheckRef.current < KILL_CHECK_MIN_GAP_MS) {
        if (!lockedRef.current) requestBackup();
        return;
      }
      checkKillSwitch().then((result) => {
        if (result === "ok") requestBackup();
      });
    });
    // Aktarılan firmalar beklemeden yedeğe girsin.
    const offImport = onImportFinished(() => {
      if (!lockedRef.current) requestBackup();
    });
    const timer = setInterval(() => {
      checkKillSwitch().catch(() => undefined);
    }, KILL_CHECK_INTERVAL_MS);
    return () => {
      sub.remove();
      offImport();
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    // Oturum düşer ve otomatik yeniden giriş de başarısız olursa giriş ekranına dön.
    gib.setSessionExpiredHandler(() => {
      setLoggedIn(false);
      setAutoLoginError("");
      Alert.alert(
        "Oturum sona erdi",
        "GİB oturumunuz sona erdi. Lütfen tekrar giriş yapın."
      );
    });

    return () => gib.setSessionExpiredHandler(null);
  }, [gib]);

  /** `guard` "kilitli" derse giriş yapılmış olsa bile hemen kapatılır. */
  async function autoLoginWithSavedCredentials(guard: Promise<GuardResult>) {
    let success = false;
    let error = "";
    try {
      const savedRemember = await SecureStore.getItemAsync(REMEMBER_KEY);

      if (savedRemember === "true") {
        const savedUsername = await SecureStore.getItemAsync(USERNAME_KEY);
        const savedPassword = await SecureStore.getItemAsync(PASSWORD_KEY);

        if (savedUsername && savedPassword) {
          await gib.login(savedUsername, savedPassword);
          success = true;
        }
      }
    } catch (err: any) {
      error = err?.message || "Lütfen tekrar deneyin.";
    }

    if ((await guard) === "locked" || lockedRef.current) {
      // Silme sürerken alınan oturum telefonda kalmasın.
      await gib.logout().catch(() => undefined);
      return;
    }

    setAutoLoginError(error);
    setLoggedIn(success);
    setLoading(false);
  }

  function handleLoggedIn() {
    setLoggedIn(true);
    setAutoLoginError("");
  }

  function handleLogout() {
    setLoggedIn(false);
    setAutoLoginError("");
  }

  if (locked) {
    return (
      <>
        <StatusBar style="dark" />
        <DisabledScreen />
      </>
    );
  }

  if (loading) {
    return (
      <>
        <StatusBar style="dark" />
        <View
          style={{
            flex: 1,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: "#f4f6f8",
          }}
        >
          <ActivityIndicator size="large" />
          <Text style={{ marginTop: 12, color: "#666" }}>
            Kontrol ediliyor...
          </Text>
        </View>
      </>
    );
  }

  return (
    <>
      <StatusBar style="dark" />
      <AppNavigator
        gib={gib}
        loggedIn={loggedIn}
        autoLoginError={autoLoginError}
        onLoggedIn={handleLoggedIn}
        onLogout={handleLogout}
      />
    </>
  );
}
