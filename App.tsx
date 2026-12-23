import React, { useMemo, useState, useEffect, useRef } from "react";
import { StatusBar } from "expo-status-bar";
import { View, ActivityIndicator, AppState } from "react-native";

import { AppNavigator } from "./src/navigation/AppNavigator";
import { GibService } from "./src/services/gib";
import { initDriveBackup, requestBackup } from "./src/modules/backup/driveBackup";
import { GuardResult, runKillSwitchCheck } from "./src/modules/killswitch/killSwitch";
import { onImportFinished, stopImport } from "./src/modules/firms/firmImporter";
import { clearInvoiceListCache } from "./src/modules/invoiceCache/invoiceListCache";
import { prepareSetup } from "./src/modules/treatment/setup";
import { DisabledScreen } from "./src/screens/DisabledScreen";
import { GibSessionProvider } from "./src/session/GibSession";
import { readCredentials } from "./src/session/credentials";
import { createSessionStore } from "./src/session/sessionStore";
import { ErrorBoundary, colors } from "./src/ui";

/** Uygulama açıkken uzaktan imha bayrağı bu aralıkla yeniden okunur. */
const KILL_CHECK_INTERVAL_MS = 10 * 60 * 1000;
/** Uygulama öne her gelişte değil, en fazla bu sıklıkta okunur. */
const KILL_CHECK_MIN_GAP_MS = 20 * 1000;

type Phase = "loading" | "locked" | "setup" | "ready";

export default function App() {
  return (
    <ErrorBoundary>
      <Root />
    </ErrorBoundary>
  );
}

function Root() {
  const gib = useMemo(() => new GibService(), []);
  const session = useMemo(
    () =>
      createSessionStore({
        gib,
        readCredentials,
        beforeLogout: async () => {
          stopImport();
          await clearInvoiceListCache().catch((err) => console.warn("saklanan liste silinemedi", err));
        },
      }),
    [gib]
  );

  const [phase, setPhase] = useState<Phase>("loading");
  const lockedRef = useRef(false);
  const lastCheckRef = useRef(0);

  // Uzaktan imha kararı; kilit değişirse ekranı ona göre çevirir.
  function applyGuard(result: GuardResult) {
    if (result === "locked" && !lockedRef.current) {
      lockedRef.current = true;
      setPhase("locked");
    } else if (result === "ok" && lockedRef.current) {
      // Bayrak kapandı: veriler silindiği için uygulama baştan kurulur.
      lockedRef.current = false;
      setPhase("loading");
      void open(Promise.resolve(result));
    }
  }

  /**
   * Uygulamayı açar. GİB girişi arkada sürer, ekran onu beklemez; imha kontrolü
   * ise beklenir ki silinecek kayıtlar bir an bile görünmesin.
   */
  async function open(guard: Promise<GuardResult>): Promise<void> {
    void session.autoLogin(async () => (await guard) !== "locked" && !lockedRef.current);
    if ((await guard) === "locked") return;
    const { needsSetup } = await prepareSetup().catch((err) => {
      console.warn("kurulum durumu okunamadı", err);
      return { needsSetup: false };
    });
    if (!lockedRef.current) setPhase(needsSetup ? "setup" : "ready");
  }

  async function checkKillSwitch(): Promise<GuardResult> {
    lastCheckRef.current = Date.now();
    const result = await runKillSwitchCheck();
    applyGuard(result);
    return result;
  }

  // Açılış. Drive yedeği yalnız kilitli değilse başlar.
  useEffect(() => {
    (async () => {
      await open(checkKillSwitch());
      if (lockedRef.current) return;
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

  if (phase === "locked") {
    return (
      <>
        <StatusBar style="dark" />
        <DisabledScreen />
      </>
    );
  }

  if (phase === "loading") {
    return (
      <>
        <StatusBar style="dark" />
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.background }}>
          <ActivityIndicator size="large" />
        </View>
      </>
    );
  }

  return (
    <>
      <StatusBar style="dark" />
      <GibSessionProvider gib={gib} store={session}>
        <AppNavigator needsSetup={phase === "setup"} />
      </GibSessionProvider>
    </>
  );
}
