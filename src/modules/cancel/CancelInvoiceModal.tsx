import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Keyboard,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import {
  CANCEL_REQUESTED_STATUS,
  DELETED_STATUS,
  GibDocument,
  isApprovedStatus,
} from "../../models/gibDocument";
import { syncFormInvoices } from "../treatment/invoiceLink";
import { CancelActionResult, GibService } from "../../services/gib";
import { formatTrMoney } from "../../utils/money";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useKeyboardInset } from "../../ui";
import { getCancelRequest, recordCancelRequest } from "./cancelRequestStore";
import { colors } from "../../ui/theme";

type Props = {
  visible: boolean;
  gib: GibService;
  document: GibDocument;
  onClose: () => void;
  onCompleted: (document: GibDocument, result: CancelActionResult) => void;
};

/** "1481.40" -> "1.481,40 TL"; sayı değilse olduğu gibi, boşsa "". */
function formatAmount(value: string): string {
  const text = String(value ?? "").trim();
  if (!text) return "";
  const n = Number(text);
  return Number.isFinite(n) ? `${formatTrMoney(n)} TL` : `${text} TL`;
}

function formatRequestDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "daha önce";
  const pad = (x: number) => String(x).padStart(2, "0");
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
}

const QUICK_REASONS = [
  "Hatalı tutar",
  "Yanlış alıcı bilgisi",
  "Mükerrer fatura",
  "Hizmet iptali",
];

export function CancelInvoiceModal({
  visible,
  gib,
  document,
  onClose,
  onCompleted,
}: Props) {
  const isApproved = isApprovedStatus(document.onayDurumu);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [doneResult, setDoneResult] = useState<CancelActionResult | null>(null);
  const insets = useSafeAreaInsets();
  // SMS onay modalıyla aynı: edge-to-edge'de kart nav bar'ın / klavyenin üstünde durur.
  const keyboardInset = useKeyboardInset();

  useEffect(() => {
    if (visible) {
      setReason("");
      setBusy(false);
      setError("");
      setDoneResult(null);
    }
  }, [visible, document.ettn]);

  function handleClose() {
    if (busy) return;
    Keyboard.dismiss();
    onClose();
  }

  async function handleSubmit() {
    if (busy) return;
    const trimmed = reason.trim();
    if (!trimmed) {
      setError(
        isApproved
          ? "İptal talebi için gerekçe yazmanız veya seçmeniz gerekir."
          : "Silme nedeni yazmanız veya seçmeniz gerekir."
      );
      return;
    }

    setBusy(true);
    setError("");

    try {
      if (isApproved) {
        const previous = await getCancelRequest(document.ettn).catch(() => null);
        if (previous) {
          setError(
            `Bu fatura için ${formatRequestDate(previous.createdAt)} tarihinde iptal talebi gönderildi. Durumunu GİB e-Arşiv portalından takip edin.`
          );
          return;
        }
      }

      const result = isApproved
        ? await gib.createCancellationRequest(document, trimmed)
        : await gib.deleteDraftInvoice(document, trimmed);

      if (result.mode === "cancellation_requested" && !gib.isDemo) {
        await recordCancelRequest({
          ettn: document.ettn,
          belgeNo: document.belgeNo,
          aciklama: trimmed,
          createdAt: new Date().toISOString(),
        }).catch((err) => console.warn("iptal talebi kaydedilemedi", err));
      }

      const onayDurumu = result.mode === "cancellation_requested" ? CANCEL_REQUESTED_STATUS : DELETED_STATUS;
      await syncFormInvoices([{ ...document, onayDurumu }]).catch((err) =>
        console.warn("form fatura bağı güncellenemedi", err)
      );

      setDoneResult(result);
      onCompleted(document, result);
    } catch (err: any) {
      setError(err?.message ?? "İşlem tamamlanamadı. Lütfen tekrar deneyin.");
    } finally {
      setBusy(false);
    }
  }

  const amount = formatAmount(document.tutar);
  const rows: Array<[string, string]> = [
    ["Alıcı", document.alici || "-"],
    ["Tarih", document.tarih ? document.tarih.replace(/-/g, ".") : "-"],
    // GİB listesi tutar vermiyor; yalnızca biliniyorsa gösterilir.
    ...(amount ? ([["Tutar", amount]] as Array<[string, string]>) : []),
    ["Belge No", document.belgeNo || "-"],
    ["Durum", document.onayDurumu || "Taslak"],
  ];

  const title = isApproved ? "İptal Talebi Oluştur" : "Taslağı Sil / İptal Et";
  const submitLabel = isApproved ? "İptal Talebi Gönder" : "Taslağı Kalıcı Olarak Sil";

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={handleClose}
    >
      <View style={styles.overlay}>
        <View
          style={[
            styles.card,
            { paddingBottom: styles.card.paddingBottom + (keyboardInset || insets.bottom) },
          ]}
        >
          <View style={styles.header}>
            <Text style={styles.title}>{title}</Text>
            <Pressable onPress={handleClose} disabled={busy} hitSlop={12}>
              <Text style={[styles.close, busy && styles.disabled]}>Kapat</Text>
            </Pressable>
          </View>

          {doneResult ? (
            <View style={styles.done}>
              <Text style={styles.doneIcon}>✓</Text>
              <Text style={styles.doneTitle}>
                {doneResult.mode === "cancellation_requested"
                  ? "İptal talebi iletildi"
                  : "Taslak silindi"}
              </Text>
              <Text style={styles.hint}>{doneResult.message}</Text>
              <Pressable style={styles.doneButton} onPress={handleClose}>
                <Text style={styles.primaryText}>Tamam</Text>
              </Pressable>
            </View>
          ) : (
            <ScrollView
              bounces={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.body}
            >
              <View style={styles.summary}>
                {rows.map(([label, value]) => (
                  <View key={label} style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>{label}</Text>
                    <Text style={styles.summaryValue} numberOfLines={1}>
                      {value}
                    </Text>
                  </View>
                ))}
              </View>

              <View style={styles.warning}>
                <Text style={styles.warningText}>
                  {isApproved
                    ? "Onaylanmış faturalar için GİB e-Arşiv Portal üzerinden iptal talebi oluşturulur. İptal talebi faturanın düzenlenme tarihinden itibaren 8 gün içinde gönderilebilir ve alıcı onayı gerektirebilir."
                    : "Bu taslak GİB e-Arşiv Portal'dan kalıcı olarak silinecektir. Bu işlem geri alınamaz."}
                </Text>
              </View>

              <View style={styles.reasonBlock}>
                <Text style={styles.label}>
                  {isApproved ? "İptal talebi açıklaması" : "Silme nedeni"}
                </Text>
                <View style={styles.chips}>
                  {QUICK_REASONS.map((item) => {
                    const selected = reason.trim() === item;
                    return (
                      <Pressable
                        key={item}
                        style={[styles.chip, selected && styles.chipSelected]}
                        onPress={() => {
                          setReason(item);
                          setError("");
                        }}
                        disabled={busy}
                      >
                        <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                          {item}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <TextInput
                  style={styles.input}
                  value={reason}
                  onChangeText={(text) => {
                    setReason(text);
                    if (error) setError("");
                  }}
                  placeholder="Örn. Yanlış tutar girildi"
                  placeholderTextColor="#8a94a6"
                  multiline
                  numberOfLines={2}
                  editable={!busy}
                  accessibilityLabel={isApproved ? "İptal talebi açıklaması" : "Silme nedeni"}
                />
              </View>

              {error ? <Text style={styles.error}>{error}</Text> : null}

              <Pressable
                style={[styles.dangerButton, (!reason.trim() || busy) && styles.disabled]}
                onPress={handleSubmit}
                disabled={!reason.trim() || busy}
              >
                {busy ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.primaryText}>{submitLabel}</Text>
                )}
              </Pressable>
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  card: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    paddingBottom: 24,
    maxHeight: "88%",
    gap: 14,
  },
  body: {
    gap: 14,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  title: {
    fontSize: 20,
    fontWeight: "800",
    color: "#111827",
  },
  close: {
    color: colors.primary,
    fontWeight: "700",
  },
  summary: {
    backgroundColor: "#f4f6f8",
    borderRadius: 12,
    padding: 12,
    gap: 6,
  },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  summaryLabel: {
    color: "#666",
  },
  summaryValue: {
    fontWeight: "700",
    flexShrink: 1,
    textAlign: "right",
  },
  warning: {
    backgroundColor: "#fff2f0",
    borderColor: "#f5b5ae",
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  warningText: {
    color: "#8a1c1c",
    lineHeight: 19,
  },
  reasonBlock: {
    gap: 8,
  },
  label: {
    fontWeight: "700",
    color: "#1f2937",
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  chip: {
    borderWidth: 1,
    borderColor: "#d0d7de",
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 12,
    backgroundColor: "#f8fafc",
  },
  chipSelected: {
    borderColor: "#b00020",
    backgroundColor: "#fff2f0",
  },
  chipText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#334155",
  },
  chipTextSelected: {
    color: "#b00020",
  },
  input: {
    borderWidth: 1,
    borderColor: "#ccd3dd",
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    minHeight: 68,
    textAlignVertical: "top",
    fontSize: 15,
    color: "#111827",
  },
  error: {
    color: "#b00020",
    fontWeight: "600",
  },
  dangerButton: {
    backgroundColor: "#b00020",
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    minHeight: 50,
    justifyContent: "center",
  },
  doneButton: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    minHeight: 50,
    justifyContent: "center",
    width: "100%",
    marginTop: 6,
  },
  primaryText: {
    color: "#fff",
    fontWeight: "800",
    fontSize: 16,
  },
  disabled: {
    opacity: 0.5,
  },
  done: {
    alignItems: "center",
    gap: 8,
  },
  doneIcon: {
    fontSize: 40,
    color: "#176b2c",
    fontWeight: "800",
  },
  doneTitle: {
    fontSize: 18,
    fontWeight: "800",
  },
  hint: {
    color: "#555",
    textAlign: "center",
  },
});
