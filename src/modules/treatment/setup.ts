import { getDatabase } from "../../storage/database";
import { LEGACY_PROFILE } from "./defaultProfile";
import { getFirmProfile, getSetting, initTreatmentTables, saveFirmProfile, setSetting } from "./treatmentDb";

const SETUP_KEY = "kurulumDurumu";
/** acildi: ilk açılış kontrolü yapıldı · atlandi: kullanıcı firma bilgisini sonraya bıraktı. */
type SetupState = "acildi" | "atlandi";

/** Bu sürümden önce kalan kayıtlar; ilk açılışta varsa uygulama güncellenmiştir. */
const OLD_DATA_TABLES = ["treatment_forms", "biocides", "buyers"];

async function hasOldData(): Promise<boolean> {
  for (const table of OLD_DATA_TABLES) {
    if (await getDatabase().getFirstAsync(`SELECT 1 AS x FROM ${table} LIMIT 1`)) return true;
  }
  return false;
}

/**
 * Açılışta bir kez çağrılır. Güncellenen telefonda eskiden koda gömülü olan firma
 * bilgilerini kaydeder; bu kontrol yalnız ilk açılışta yapılır ki kurulumu atlayıp
 * çalışmaya başlayan yeni bir firmaya başkasının bilgileri yazılmasın.
 */
export async function prepareSetup(): Promise<{ needsSetup: boolean }> {
  await initTreatmentTables();
  let state = await getSetting<SetupState | null>(SETUP_KEY, null);
  let named = Boolean((await getFirmProfile()).firmaAdi.trim());
  if (!state) {
    if (!named && (await hasOldData())) {
      await saveFirmProfile(LEGACY_PROFILE);
      named = true;
    }
    state = "acildi";
    await setSetting<SetupState>(SETUP_KEY, state);
  }
  return { needsSetup: !named && state !== "atlandi" };
}

export const skipSetup = () => setSetting<SetupState>(SETUP_KEY, "atlandi");
