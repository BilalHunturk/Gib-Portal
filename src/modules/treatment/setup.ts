import { getFirmProfile, getSetting, initTreatmentTables, setSetting } from "./treatmentDb";

const SETUP_KEY = "kurulumDurumu";
/** Kullanıcı firma bilgisini sonraya bıraktı. */
const SKIPPED = "atlandi";

/** Açılışta çağrılır; firma adı girilmemiş ve sonraya bırakılmamışsa kurulum gerekir. */
export async function prepareSetup(): Promise<{ needsSetup: boolean }> {
  await initTreatmentTables();
  if ((await getFirmProfile()).firmaAdi.trim()) return { needsSetup: false };
  return { needsSetup: (await getSetting<string | null>(SETUP_KEY, null)) !== SKIPPED };
}

export const skipSetup = () => setSetting(SETUP_KEY, SKIPPED);
