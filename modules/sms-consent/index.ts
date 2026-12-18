import { PermissionsAndroid, Platform } from "react-native";
import { requireOptionalNativeModule } from "expo";

type Subscription = { remove: () => void };

type SmsConsentNative = {
  /** SMS User Consent: her mesaj için kullanıcıya sorar. */
  start(sender: string | null): Promise<boolean>;
  stop(): void;
  /** SMS izni varsa gelen SMS'leri sormadan "onSms" ile iletir. */
  startReceiver(): boolean;
  /** SMS izni varsa gelen kutusunda sinceMs'ten sonraki mesajlar (yeniden eskiye). */
  readRecent(sinceMs: number): Promise<string[]>;
  addListener(event: "onSms", listener: (e: { message: string }) => void): Subscription;
  addListener(event: "onStatus", listener: (e: { status: string; message?: string }) => void): Subscription;
};

/**
 * Android SMS köprüsü. iOS'ta ya da modülü içermeyen eski bir derlemede
 * null döner; uygulama o zaman yalnızca Yapıştır'la çalışır.
 */
export const SmsConsent: SmsConsentNative | null =
  Platform.OS === "android" ? requireOptionalNativeModule<SmsConsentNative>("SmsConsent") : null;

const SMS_PERMISSIONS = [
  PermissionsAndroid.PERMISSIONS.RECEIVE_SMS,
  PermissionsAndroid.PERMISSIONS.READ_SMS,
];

/** SMS'leri sormadan okuma izni var mı? */
export async function hasSmsReadPermission(): Promise<boolean> {
  if (!SmsConsent) return false;
  const results = await Promise.all(SMS_PERMISSIONS.map((p) => PermissionsAndroid.check(p)));
  return results.every(Boolean);
}

/**
 * İzin yoksa bir kez sorar (Android tek pencerede gösterir). Reddedilirse
 * uygulama her SMS'te soran User Consent yoluna döner; hata fırlatmaz.
 */
export async function requestSmsReadPermission(): Promise<boolean> {
  if (!SmsConsent) return false;
  try {
    if (await hasSmsReadPermission()) return true;
    const result = await PermissionsAndroid.requestMultiple(SMS_PERMISSIONS);
    return SMS_PERMISSIONS.every((p) => result[p] === PermissionsAndroid.RESULTS.GRANTED);
  } catch {
    return false;
  }
}
