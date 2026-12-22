import React, { useEffect, useState } from "react";
import { Alert, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  BackupStatus,
  RestoreResult,
  connectDrive,
  disconnectDrive,
  getBackupStatus,
  initDriveBackup,
  reconcile,
  runBackup,
  subscribeBackupStatus,
} from "../../modules/backup/driveBackup";
import { ROOT_FOLDER } from "../../modules/backup/backupPlan";
import { Button, colors, spacing, typography } from "../../ui";
import { ScreenHeader, styles } from "./common";

type Props = { onBack: () => void };

function formatDateTime(iso?: string): string {
  if (!iso) return "henüz yok";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "henüz yok";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function restoreMessage(r: RestoreResult): string {
  if (!r.found) return "Drive'da önceki bir yedek bulunamadı.";
  const parts = [
    r.added ? `${r.added} form eklendi` : "",
    r.updated ? `${r.updated} form güncellendi` : "",
    r.documents ? `${r.documents} teklif/risk analizi geldi` : "",
  ].filter(Boolean);
  if (!parts.length) return "Drive'daki yedek telefondakiyle aynı; eklenecek kayıt yok.";
  return `Drive'dan ${parts.join(", ")}.`;
}

export function DriveBackupScreen({ onBack }: Props) {
  const insets = useSafeAreaInsets();
  const [status, setStatus] = useState<BackupStatus>(getBackupStatus());
  const [connecting, setConnecting] = useState(false);
  // Google ekranından dönerken Android'de Alert görünmeyebilir; hata ekranda yazılır.
  const [connectError, setConnectError] = useState("");

  useEffect(() => {
    const unsubscribe = subscribeBackupStatus(setStatus);
    initDriveBackup().catch((err) => console.warn("yedek durumu okunamadı", err));
    return unsubscribe;
  }, []);

  async function handleConnect() {
    setConnecting(true);
    setConnectError("");
    try {
      const ok = await connectDrive();
      if (!ok) {
        setConnectError("Google girişi tamamlanmadı (vazgeçildi).");
        return;
      }
      // Önce Drive'daki yedek telefona birleşir (yeni telefon), sonra telefondakiler yüklenir.
      const restored = await reconcile();
      await runBackup();
      if (restored.found && (restored.added || restored.updated || restored.documents)) {
        Alert.alert("Drive bağlandı", restoreMessage(restored));
      }
    } catch (err: any) {
      const message = err?.message ?? String(err);
      console.warn("Drive bağlantısı", message);
      setConnectError(message);
    } finally {
      setConnecting(false);
    }
  }

  async function handleBackupNow() {
    try {
      const count = await runBackup();
      Alert.alert("Yedekleme tamam", count ? `${count} form Drive'a yüklendi.` : "Bütün kayıtlar Drive'da.");
    } catch (err: any) {
      Alert.alert("Yedeklenemedi", err?.message ?? String(err));
    }
  }

  function handleRestore() {
    Alert.alert(
      "Drive'dan geri yükle",
      "Drive'daki formlar telefona eklenir. Telefonda olan formlar silinmez; aynı form iki yerde de varsa daha yeni olan kalır.",
      [
        { text: "Vazgeç", style: "cancel" },
        {
          text: "Geri yükle",
          onPress: async () => {
            try {
              const result = await reconcile();
              await runBackup().catch(() => undefined);
              Alert.alert("Geri yükleme", restoreMessage(result));
            } catch (err: any) {
              Alert.alert("Geri yüklenemedi", err?.message ?? String(err));
            }
          },
        },
      ]
    );
  }

  function handleDisconnect() {
    Alert.alert(
      "Bağlantıyı kes",
      "Yeni kayıtlar artık Drive'a yüklenmez. Drive'a önceden yüklenmiş dosyalar silinmez.",
      [
        { text: "Vazgeç", style: "cancel" },
        {
          text: "Bağlantıyı kes",
          style: "destructive",
          onPress: () => disconnectDrive().catch((err) => Alert.alert("Hata", err?.message ?? String(err))),
        },
      ]
    );
  }

  const busy = status.running || connecting;

  return (
    <View style={[styles.screen, { paddingTop: insets.top + spacing.md }]}>
      <ScreenHeader title="Drive Yedeği" subtitle="Kayıtlarınız Google Drive'da" onBack={onBack} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Google hesabı</Text>
          {status.connected ? (
            <>
              <Text style={{ fontSize: 16, fontWeight: "700", color: colors.text }}>{status.email}</Text>
              <Text style={styles.muted}>
                İmzalanan her form PDF'i ve verisiyle birlikte Drive'daki "{ROOT_FOLDER}" klasörüne kendiliğinden yüklenir.
                Risk analizleri, teklifler, alıcılar ve ayarlar da yedeklenir.
              </Text>
              <Button title="Bağlantıyı kes" variant="ghost" size="sm" onPress={handleDisconnect} disabled={busy} />
            </>
          ) : (
            <>
              <Text style={styles.muted}>
                Bağlanınca imzalı Ek-1 formları Drive'da "{ROOT_FOLDER} / Yıl / Ay" klasörlerinde PDF olarak durur.
                Risk analizleri, teklifler, alıcılar ve ayarlar da yedeklenir. Telefon değişirse aynı hesapla bağlanıp
                hepsi geri yüklenebilir.
              </Text>
              <Text style={styles.muted}>
                Uygulama Drive'da yalnızca kendi oluşturduğu dosyaları görebilir.
              </Text>
              <Button title="Google hesabıyla bağlan" onPress={handleConnect} loading={connecting} disabled={busy} />
              {connectError ? <Text style={typography.error}>{connectError}</Text> : null}
            </>
          )}
        </View>

        {status.connected ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Durum</Text>
            <Text style={styles.muted}>Son başarılı yedek: {formatDateTime(status.lastSuccessAt)}</Text>
            <Text style={styles.muted}>
              {status.pendingForms ? `Drive'a yüklenmeyi bekleyen form: ${status.pendingForms}` : "Bekleyen form yok."}
            </Text>
            {status.progress ? <Text style={{ color: colors.primary, fontWeight: "700" }}>{status.progress}</Text> : null}
            {status.lastError && !status.running ? (
              <Text style={typography.error}>Son deneme başarısız: {status.lastError}</Text>
            ) : null}
            <View style={styles.row}>
              <Button title="Şimdi yedekle" onPress={handleBackupNow} loading={status.running} disabled={busy} flex />
              <Button title="Drive'dan geri yükle" variant="secondary" onPress={handleRestore} disabled={busy} flex />
            </View>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}
