import { BankInfo, EMPTY_BANK_INFO, cleanBankInfo } from "../../models/bankInfo";
import { getSetting, initTreatmentTables, setSetting } from "../treatment/treatmentDb";

/**
 * Banka bilgileri uygulamanın ayar tablosunda (app_settings) durur; bu tablo
 * Drive yedeğine de girer. Kullanıcı değiştirene kadar her faturada kullanılır.
 */
const KEY = "faturaBankaBilgisi";

export async function loadBankInfo(): Promise<BankInfo> {
  await initTreatmentTables();
  return cleanBankInfo(await getSetting<BankInfo>(KEY, EMPTY_BANK_INFO));
}

export async function saveBankInfo(info: BankInfo): Promise<BankInfo> {
  await initTreatmentTables();
  const clean = cleanBankInfo(info);
  await setSetting(KEY, clean);
  return clean;
}
