/**
 * Uygulama ortam ayarları.
 *
 * GİB ortamı `.env` / `.env.local` içindeki EXPO_PUBLIC_GIB_ENV ile seçilir:
 *   EXPO_PUBLIC_GIB_ENV=test  -> earsivportaltest.efatura.gov.tr (varsayılan)
 *   EXPO_PUBLIC_GIB_ENV=prod  -> earsivportal.efatura.gov.tr
 *
 * Not: Expo bu değeri derleme anında koda gömer; değişiklikten sonra uygulamayı
 * tamamen yeniden yükleyin. Değer yalnızca nokta notasyonuyla okunmalıdır.
 */
export type GibEnvironment = "test" | "prod";

export const GIB_ENV: GibEnvironment =
  process.env.EXPO_PUBLIC_GIB_ENV === "prod" ? "prod" : "test";

export const USE_TEST_ENV = GIB_ENV === "test";
