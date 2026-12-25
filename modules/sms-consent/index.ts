import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo";

type Subscription = { remove: () => void };

type SmsConsentNative = {
  /** SMS User Consent: her mesaj için kullanıcıya sorar. */
  start(sender: string | null): Promise<boolean>;
  stop(): void;
  addListener(event: "onSms", listener: (e: { message: string }) => void): Subscription;
  addListener(event: "onStatus", listener: (e: { status: string; message?: string }) => void): Subscription;
};

/**
 * Android SMS köprüsü. iOS'ta ya da modülü içermeyen eski bir derlemede
 * null döner; uygulama o zaman yalnızca Yapıştır'la çalışır.
 */
export const SmsConsent: SmsConsentNative | null =
  Platform.OS === "android" ? requireOptionalNativeModule<SmsConsentNative>("SmsConsent") : null;
