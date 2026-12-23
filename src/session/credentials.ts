import * as SecureStore from "expo-secure-store";

/** Anahtarlar eski sürümlerle aynıdır; değişirse güncellemede giriş bilgileri kaybolur. */
const REMEMBER_KEY = "gib_remember_me";
const USERNAME_KEY = "gib_username";
const PASSWORD_KEY = "gib_password";

export type Credentials = { username: string; password: string };

/** "Beni hatırla" kapalıysa ya da bilgi eksikse null. */
export async function readCredentials(): Promise<Credentials | null> {
  if ((await SecureStore.getItemAsync(REMEMBER_KEY)) !== "true") return null;
  const username = await SecureStore.getItemAsync(USERNAME_KEY);
  const password = await SecureStore.getItemAsync(PASSWORD_KEY);
  return username && password ? { username, password } : null;
}

/** null: kayıtlı bilgileri siler. */
export async function writeCredentials(value: Credentials | null): Promise<void> {
  if (value) {
    await SecureStore.setItemAsync(REMEMBER_KEY, "true");
    await SecureStore.setItemAsync(USERNAME_KEY, value.username);
    await SecureStore.setItemAsync(PASSWORD_KEY, value.password);
    return;
  }
  for (const key of [REMEMBER_KEY, USERNAME_KEY, PASSWORD_KEY]) await SecureStore.deleteItemAsync(key);
}
