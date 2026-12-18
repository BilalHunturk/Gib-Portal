import React, { useRef } from "react";
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  Linking,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import * as Clipboard from "expo-clipboard";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useKeyboardInset } from "../../ui";

import { GibDocument } from "../../models/gibDocument";
import { GibService } from "../../services/gib";
import { extractSmsCode } from "./smsCode";
import { useSmsApproval } from "./useSmsApproval";
import { useSmsAutoFill } from "./useSmsAutoFill";
import { requestSmsReadPermission, SmsConsent } from "../../../modules/sms-consent";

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
  function close() {
    Keyboard.dismiss();
    onClose();
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={close}
    >
      {/* İçerik yalnızca açıkken mount edilir: her açılış durumu
          approvalSession'dan temiz okur, eski adım bir kare bile görünmez. */}
      {visible ? (
        <SmsApprovalSheet
          gib={gib}
          documents={documents}
          onClose={close}
          onApproved={onApproved}
        />
      ) : null}
    </Modal>
  );
}

function SmsApprovalSheet({
  gib,
  documents,
  onClose,
  onApproved,
}: Omit<Props, "visible">) {
  const approval = useSmsApproval({ gib, documents, onApproved });
  // Kod gönderilirken dinlemeye başlanır ki hızlı gelen SMS kaçmasın.
  const autoFill = useSmsAutoFill(
    approval.step === "code" || (approval.step === "confirm" && approval.busy),
    approval.sentAt,
    approval.setCode
  );

  // İlk seferde SMS okuma izni sorulur; verilirse kod sormadan kutuya gelir.
  // Reddedilse de SMS gönderilir (her mesajda soran yönteme düşülür).
  const asking = useRef(false);
  async function sendCodeWithSmsAccess() {
    if (asking.current) return;
    asking.current = true;
    try {
      await requestSmsReadPermission();
    } finally {
      asking.current = false;
    }
    approval.sendCode();
  }

  // SMS izni yoksa: önce izin sorulur. Android dosyadan kurulan uygulamalarda
  // izni engelleyebilir ("kısıtlı ayar"); o zaman ayarı nasıl açacağı anlatılır.
  async function enableAutoFill() {
    if (await requestSmsReadPermission()) {
      autoFill.recheck();
      return;
    }
    Alert.alert(
      "Kod kendiliğinden gelsin",
      "Telefon SMS iznini engelledi. Bir kez açmanız yeterli:\n\n" +
        "1. \"Ayarları aç\"a dokunun.\n" +
        "2. Sağ üstteki ⋮ menüsünden \"Kısıtlı ayarlara izin ver\"i seçin.\n" +
        "3. \"İzinler\" → \"SMS\" → \"İzin ver\".\n" +
        "4. Uygulamaya geri dönün.",
      [
        { text: "Vazgeç", style: "cancel" },
        { text: "Ayarları aç", onPress: () => Linking.openSettings() },
      ]
    );
  }
  const insets = useSafeAreaInsets();
  // Klavye açıkken kart onun üstünde, kapalıyken nav bar'ın üstünde durur.
  const keyboardInset = useKeyboardInset();

  async function pasteCode() {
    try {
      const text = await Clipboard.getStringAsync();
      const code = extractSmsCode(text);
      if (code) {
        approval.setCode(code);
      }
    } catch {
      // Pano okunamazsa kullanıcı kodu elle yazmaya devam eder.
    }
  }

  return (
    <View style={styles.overlay}>
      {/* Karartılmış alana dokunmak da kapatır. */}
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessible={false} />
      <View
        style={[
          styles.card,
          { paddingBottom: styles.card.paddingBottom + (keyboardInset || insets.bottom) },
        ]}
      >
          <View style={styles.header}>
            <Text style={styles.title}>SMS ile Onayla</Text>
            {/* Kapat her zaman çalışır: süren istek arka planda tamamlanır ve
                modal yeniden açılınca kaldığı yerden devam edilir. */}
            <Pressable onPress={onClose} hitSlop={12}>
              <Text style={styles.close}>Kapat</Text>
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
                Kod {approval.maskedPhone} numarasına gönderildi.{" "}
                {SmsConsent
                  ? "SMS gelince kod kendiliğinden yazılır. Telefon izin sorarsa \"İzin ver\"e dokunun."
                  : "Kodu SMS'te göründüğü gibi, büyük/küçük harfe dikkat ederek girin."}
              </Text>

              <View style={styles.codeRow}>
                <TextInput
                  style={styles.codeInput}
                  value={approval.code}
                  // GİB kodu harf de içerebiliyor; sadece boşlukları atıyoruz.
                  onChangeText={(text) => approval.setCode(text.replace(/\s+/g, ""))}
                  placeholder="Kod"
                  // Samsung klavyesinde harf düzeninde açılan arama kutusuyla aynı
                  // sade ayarlar. OTP/otomatik doldurma ipuçları ve spellCheck
                  // kaldırıldı: Samsung bunlarla kutuyu kod alanı sayıp rakam
                  // düzenine geçebiliyor. Büyük/küçük harf korunsun diye
                  // autoCapitalize kapalı.
                  autoCapitalize="none"
                  autoCorrect={false}
                  {...(Platform.OS === "ios" ? { textContentType: "oneTimeCode" as const } : null)}
                  maxLength={12}
                  autoFocus
                  editable={!approval.busy}
                  onSubmitEditing={approval.approve}
                  accessibilityLabel="SMS onay kodu"
                />
                <Pressable
                  style={[styles.pasteButton, approval.busy && styles.disabled]}
                  onPress={pasteCode}
                  disabled={approval.busy}
                  accessibilityLabel="Kodu panodan yapıştır"
                >
                  <Text style={styles.pasteText}>Yapıştır</Text>
                </Pressable>
              </View>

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

              {SmsConsent && !autoFill.direct ? (
                <Pressable onPress={enableAutoFill} hitSlop={8}>
                  <Text style={styles.autoFillLink}>
                    Kod her seferinde izin sormadan gelsin
                  </Text>
                </Pressable>
              ) : null}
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
              onPress={sendCodeWithSmsAccess}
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
    </View>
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
  codeRow: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 10,
  },
  pasteButton: {
    borderWidth: 1,
    borderColor: "#1f6feb",
    borderRadius: 12,
    paddingHorizontal: 14,
    justifyContent: "center",
  },
  pasteText: {
    color: "#1f6feb",
    fontWeight: "700",
  },
  codeInput: {
    flex: 1,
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
  autoFillLink: {
    color: "#1f6feb",
    fontSize: 13,
    textAlign: "center",
    textDecorationLine: "underline",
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
