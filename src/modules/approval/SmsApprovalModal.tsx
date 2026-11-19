import React, { useEffect } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { GibDocument } from "../../models/gibDocument";
import { GibService } from "../../services/gib";
import { useSmsApproval } from "./useSmsApproval";

type Props = {
  visible: boolean;
  gib: GibService;
  documents: GibDocument[];
  onClose: () => void;
  onApproved: (updated: GibDocument[]) => void;
};

function DocumentSummary({ documents }: { documents: GibDocument[] }) {
  if (documents.length !== 1) {
    return (
      <View style={styles.summary}>
        <Text style={styles.summaryValue}>{documents.length} taslak belge</Text>
      </View>
    );
  }

  const doc = documents[0];
  const rows: Array<[string, string]> = [
    ["Alıcı", doc.alici || "-"],
    ["Tarih", doc.tarih || "-"],
    ["Tutar", doc.tutar ? `${doc.tutar} TL` : "-"],
    ["Belge No", doc.belgeNo || "-"],
  ];

  return (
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
  );
}

export function SmsApprovalModal({
  visible,
  gib,
  documents,
  onClose,
  onApproved,
}: Props) {
  const approval = useSmsApproval({ gib, documents, onApproved });

  useEffect(() => {
    if (visible) {
      approval.reset();
    }
    // Sadece modal her açıldığında sıfırlansın.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  function handleClose() {
    if (approval.busy) {
      return;
    }
    onClose();
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={handleClose}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={styles.card}>
          <View style={styles.header}>
            <Text style={styles.title}>SMS ile Onayla</Text>
            <Pressable onPress={handleClose} disabled={approval.busy} hitSlop={12}>
              <Text style={[styles.close, approval.busy && styles.disabled]}>Kapat</Text>
            </Pressable>
          </View>

          {approval.step === "confirm" ? (
            <>
              <DocumentSummary documents={documents} />

              <View style={styles.warning}>
                <Text style={styles.warningText}>
                  Onaylanan fatura kesinleşir ve geri alınamaz. Hatalı bir faturayı
                  yalnızca iptal veya itiraz süreciyle düzeltebilirsiniz.
                </Text>
              </View>

              <Text style={styles.hint}>
                Onay kodu e-Arşiv portalında kayıtlı cep telefonunuza gönderilecek.
              </Text>
            </>
          ) : null}

          {approval.step === "code" ? (
            <>
              <Text style={styles.hint}>
                Kod {approval.maskedPhone} numarasına gönderildi. Kodu SMS'te
                göründüğü gibi, büyük/küçük harfe dikkat ederek girin.
              </Text>

              <TextInput
                style={styles.codeInput}
                value={approval.code}
                // GİB kodu harf de içerebiliyor; sadece boşlukları atıyoruz.
                onChangeText={(text) => approval.setCode(text.replace(/\s+/g, ""))}
                placeholder="SMS kodu"
                // Normal harf klavyesi. "visible-password" kullanmıyoruz: React Native
                // Android'de bu değerle metin sınıfını düşürüyor (inputType sınıfı 0) ve
                // bazı klavyeler (ör. Samsung) sadece rakam gösteriyor.
                keyboardType="default"
                autoCapitalize="none"
                autoCorrect={false}
                spellCheck={false}
                textContentType="oneTimeCode"
                // Android'de OTP ipucu bazı klavyeleri rakam düzenine geçirebiliyor.
                autoComplete={Platform.OS === "ios" ? "one-time-code" : "off"}
                importantForAutofill="no"
                maxLength={12}
                autoFocus
                editable={!approval.busy}
                onSubmitEditing={approval.approve}
              />

              <Pressable
                onPress={approval.sendCode}
                disabled={approval.busy || approval.resendIn > 0}
              >
                <Text
                  style={[
                    styles.link,
                    (approval.busy || approval.resendIn > 0) && styles.disabled,
                  ]}
                >
                  {approval.resendIn > 0
                    ? `Yeni kod iste (${approval.resendIn} sn)`
                    : "Yeni kod iste"}
                </Text>
              </Pressable>
            </>
          ) : null}

          {approval.step === "done" ? (
            approval.outcome === "not_applied" ? (
              <View style={styles.done}>
                <Text style={[styles.doneIcon, styles.warnIcon]}>!</Text>
                <Text style={styles.doneTitle}>Onay doğrulanamadı</Text>
                <Text style={styles.hint}>
                  GİB işlemi başarılı bildirdi ancak belge hâlâ "Onaylanmadı"
                  görünüyor. Lütfen e-Arşiv portalından kontrol edin; tekrar
                  onaylamadan önce durumu doğrulayın.
                </Text>
              </View>
            ) : (
              <View style={styles.done}>
                <Text style={styles.doneIcon}>✓</Text>
                <Text style={styles.doneTitle}>Fatura onaylandı</Text>
                <Text style={styles.hint}>
                  {approval.outcome === "unverified"
                    ? "GİB onayı kabul etti. Güncel durumu görmek için listeyi yenileyin."
                    : documents.length > 1
                      ? `${documents.length} belge onaylandı.`
                      : "Belge GİB'de onaylandı olarak görünüyor."}
                </Text>
              </View>
            )
          ) : null}

          {approval.error ? <Text style={styles.error}>{approval.error}</Text> : null}

          {approval.step === "confirm" ? (
            <Pressable
              style={[styles.primary, approval.busy && styles.disabled]}
              onPress={approval.sendCode}
              disabled={approval.busy}
            >
              {approval.busy ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.primaryText}>SMS kodu gönder</Text>
              )}
            </Pressable>
          ) : null}

          {approval.step === "code" ? (
            <Pressable
              style={[styles.primary, !approval.canApprove && styles.disabled]}
              onPress={approval.approve}
              disabled={!approval.canApprove}
            >
              {approval.busy ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.primaryText}>Onayla</Text>
              )}
            </Pressable>
          ) : null}

          {approval.step === "done" ? (
            <Pressable style={styles.primary} onPress={onClose}>
              <Text style={styles.primaryText}>Tamam</Text>
            </Pressable>
          ) : null}
        </View>
      </KeyboardAvoidingView>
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
    paddingBottom: 32,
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
  },
  close: {
    color: "#1f6feb",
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
    backgroundColor: "#fff8e6",
    borderColor: "#f0d48a",
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  warningText: {
    color: "#6b4e00",
  },
  hint: {
    color: "#555",
  },
  codeInput: {
    borderWidth: 1,
    borderColor: "#ccd3dd",
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    fontSize: 24,
    letterSpacing: 6,
    textAlign: "center",
    fontWeight: "700",
  },
  link: {
    color: "#1f6feb",
    fontWeight: "700",
    textAlign: "center",
  },
  error: {
    color: "#b00020",
  },
  primary: {
    backgroundColor: "#1f6feb",
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    minHeight: 50,
    justifyContent: "center",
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
    gap: 6,
  },
  doneIcon: {
    fontSize: 40,
    color: "#176b2c",
    fontWeight: "800",
  },
  warnIcon: {
    color: "#b26a00",
  },
  doneTitle: {
    fontSize: 18,
    fontWeight: "800",
  },
});
