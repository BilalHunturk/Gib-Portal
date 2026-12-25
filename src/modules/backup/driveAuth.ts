import {
  GoogleSignin,
  isErrorWithCode,
  isSuccessResponse,
  statusCodes,
} from "@react-native-google-signin/google-signin";

import { networkErrorMessage } from "./driveApi";

/**
 * Google hesabı bağlantısı. Yalnızca drive.file yetkisi istenir: uygulama
 * Drive'da sadece kendi oluşturduğu dosyaları görür.
 */
export const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";

export type DriveAccount = { email: string; name: string | null };

let configured = false;

function configure() {
  if (configured) return;
  const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim();
  GoogleSignin.configure({
    scopes: [DRIVE_SCOPE],
    ...(webClientId ? { webClientId } : {}),
  });
  configured = true;
}

function toAccount(user: { user: { email: string; name: string | null } } | null): DriveAccount | null {
  return user ? { email: user.user.email, name: user.user.name } : null;
}

/** Google hesabı seçtirir; vazgeçilirse null. */
export async function connectGoogle(): Promise<DriveAccount | null> {
  configure();
  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const res = await GoogleSignin.signIn();
    if (!isSuccessResponse(res)) return null;
    if (!res.data.scopes.includes(DRIVE_SCOPE)) {
      const added = await GoogleSignin.addScopes({ scopes: [DRIVE_SCOPE] });
      if (!added || !isSuccessResponse(added)) {
        throw new Error("Drive izni verilmedi. Yedekleme için izin ekranında onay gerekir.");
      }
    }
    return toAccount(res.data);
  } catch (err) {
    console.warn("Google signIn hatası", isErrorWithCode(err) ? `${err.code} ${err.message}` : err);
    throw new Error(describeGoogleError(err));
  }
}

/** Uygulama açılışında önceki bağlantıyı sessizce kurar; yoksa null. */
export async function restoreGoogleSession(): Promise<DriveAccount | null> {
  configure();
  const current = GoogleSignin.getCurrentUser();
  if (current) return toAccount(current);
  if (!GoogleSignin.hasPreviousSignIn()) return null;
  const res = await GoogleSignin.signInSilently();
  return res.type === "success" ? toAccount(res.data) : null;
}

export async function disconnectGoogle(): Promise<void> {
  configure();
  await GoogleSignin.revokeAccess().catch(() => undefined);
  await GoogleSignin.signOut().catch(() => undefined);
}

/** Drive isteği için erişim anahtarı (süresi dolunca kütüphane yeniler). */
export async function getDriveToken(): Promise<string> {
  configure();
  if (!GoogleSignin.getCurrentUser()) {
    const account = await restoreGoogleSession();
    if (!account) throw new Error("Google hesabı bağlı değil.");
  }
  const { accessToken } = await GoogleSignin.getTokens();
  return accessToken;
}

export async function invalidateDriveToken(token: string): Promise<void> {
  await GoogleSignin.clearCachedAccessToken(token).catch(() => undefined);
}

export function describeGoogleError(err: unknown): string {
  if (isErrorWithCode(err)) {
    switch (err.code) {
      case statusCodes.IN_PROGRESS:
        return "Google girişi zaten sürüyor.";
      case statusCodes.PLAY_SERVICES_NOT_AVAILABLE:
        return "Bu telefonda Google Play Hizmetleri yok veya güncel değil.";
      default:
        // DEVELOPER_ERROR (10): Google Cloud'daki Android istemcisinin paket adı / SHA-1 değeri bu uygulamayla eşleşmiyor.
        if (String(err.code) === "10" || /DEVELOPER_ERROR/i.test(err.message)) {
          return "Google bağlantısı yapılandırılmamış (OAuth istemcisi / SHA-1 eşleşmiyor).";
        }
        // 7: Google giriş kütüphanesinin "ağ yok" kodu.
        if (String(err.code) === "7") return networkErrorMessage("NETWORK_ERROR")!;
        return networkErrorMessage(err) ?? (err.message || `Google hatası (${err.code})`);
    }
  }
  return err instanceof Error ? err.message : String(err);
}
