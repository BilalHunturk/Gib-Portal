import React from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useSlowNotice } from "../../../ui";
import { formatMoney } from "../domain/invoiceDraftCalculations";
import { styles } from "../styles";
import type { DraftTotals } from "../types";

type Props = {
  totals: DraftTotals;
  isDraftReady: boolean;
  loading: boolean;
  /** Gönderim sürerken tutarın yerinde gösterilen adım. */
  stageText?: string;
  isEditing?: boolean;
  isPdfBusy: boolean;
  activePdfAction: "open" | "share" | null;
  onCreateDraft: () => void;
  onOpenPdf: () => void;
  onSharePdf: () => void;
};

export function DraftBottomBar({
  totals,
  isDraftReady,
  loading,
  stageText,
  isEditing = false,
  isPdfBusy,
  activePdfAction,
  onCreateDraft,
  onOpenPdf,
  onSharePdf,
}: Props) {
  // Android edge-to-edge: uygulama nav bar'ın arkasına da çiziliyor; butonlar
  // sistem çubuğunun üstünde kalsın diye alt boşluğa inset eklenir.
  const insets = useSafeAreaInsets();
  const slow = useSlowNotice(loading);

  return (
    <View
      style={[
        styles.bottomBar,
        isDraftReady && styles.bottomBarReady,
        { paddingBottom: styles.bottomBar.paddingBottom + insets.bottom },
      ]}
    >
      {isDraftReady ? (
        <>
          <View style={styles.bottomReadyInfo}>
            <Text style={styles.bottomReadyText}>Taslak hazır</Text>
          </View>

          <View style={styles.bottomActionRow}>
            <Pressable
              style={[styles.bottomPdfButton, isPdfBusy && styles.disabledButton]}
              onPress={onOpenPdf}
              disabled={isPdfBusy || loading}
            >
              <Text style={styles.bottomPdfButtonText}>
                {activePdfAction === "open" ? "Yükleniyor..." : "PDF Görüntüle"}
              </Text>
            </Pressable>

            <Pressable
              style={[styles.bottomShareButton, isPdfBusy && styles.disabledButton]}
              onPress={onSharePdf}
              disabled={isPdfBusy || loading}
            >
              <Text style={styles.bottomShareButtonText}>
                {activePdfAction === "share" ? "Yükleniyor..." : "Paylaş"}
              </Text>
            </Pressable>
          </View>
        </>
      ) : (
        <>
          {loading && stageText ? (
            <View style={styles.bottomStage} accessibilityLiveRegion="polite">
              <Text style={styles.bottomStageText}>{stageText}</Text>
              {slow ? (
                <Text style={styles.bottomSlowText}>GİB yavaş cevap veriyor. Bekleyin, yeniden kesmeyin.</Text>
              ) : null}
            </View>
          ) : (
            <View>
              <Text style={styles.bottomBarLabel}>Ödenecek Tutar</Text>
              <Text style={styles.bottomBarTotal}>{formatMoney(totals.genelToplam)} TL</Text>
            </View>
          )}

          <Pressable
            style={[styles.bottomCreateButton, loading && styles.disabledButton]}
            onPress={onCreateDraft}
            disabled={loading}
          >
            {loading ? (
              <View style={styles.loadingButtonContent}>
                <ActivityIndicator color="#fff" size="small" />
                <Text style={styles.bottomCreateButtonText}>{isEditing ? "Kaydediliyor..." : "Oluşturuluyor..."}</Text>
              </View>
            ) : (
              <Text style={styles.bottomCreateButtonText}>{isEditing ? "Değişiklikleri Kaydet" : "Taslak Oluştur"}</Text>
            )}
          </Pressable>
        </>
      )}
    </View>
  );
}
