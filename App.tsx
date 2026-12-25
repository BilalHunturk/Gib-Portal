import React, { useMemo, useState, useEffect } from "react";
import { StatusBar } from "expo-status-bar";
import { View, ActivityIndicator, AppState } from "react-native";

import { AppNavigator } from "./src/navigation/AppNavigator";
import { GibService } from "./src/services/gib";
import { initDriveBackup, requestBackup } from "./src/modules/backup/driveBackup";
import { onImportFinished, stopImport } from "./src/modules/firms/firmImporter";
import { clearInvoiceListCache } from "./src/modules/invoiceCache/invoiceListCache";
import { prepareSetup } from "./src/modules/treatment/setup";
import { GibSessionProvider } from "./src/session/GibSession";
import { readCredentials } from "./src/session/credentials";
import { createSessionStore } from "./src/session/sessionStore";
import { ErrorBoundary, colors } from "./src/ui";

type Phase = "loading" | "setup" | "ready";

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

  // Açılış. GİB girişi arkada sürer, ekran onu beklemez.
  useEffect(() => {
    (async () => {
      void session.autoLogin();
      const { needsSetup } = await prepareSetup().catch((err) => {
        console.warn("kurulum durumu okunamadı", err);
        return { needsSetup: false };
      });
      setPhase(needsSetup ? "setup" : "ready");
      initDriveBackup()
        .then(() => requestBackup())
        .catch((err) => console.warn("Drive yedeği başlatılamadı", err));
    })();

    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") requestBackup();
    });
    // Aktarılan firmalar beklemeden yedeğe girsin.
    const offImport = onImportFinished(() => requestBackup());
    return () => {
      sub.remove();
      offImport();
    };
  }, []);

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
