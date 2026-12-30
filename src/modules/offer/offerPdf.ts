import * as FileSystem from "expo-file-system/legacy";

import { printToPdf } from "../../utils/printPdf";
import { safeFileName } from "../../utils/fileName";
import type { FirmProfile } from "../treatment/treatment.types";
import type { Offer } from "./offer.types";
import { buildOfferHtml } from "./offerHtml";

const A4 = { width: 595, height: 842 };

/** PDF her seferinde kayıtlı tekliften yeniden üretilir; dosya yolunu döner. */
export async function createOfferPdf(offer: Offer, firm: FirmProfile): Promise<string> {
  if (!offer.no) throw new Error("Teklif numarası verilmemiş.");
  const { uri } = await printToPdf({ html: buildOfferHtml(offer, firm), ...A4 });
  const customer = safeFileName(offer.musteriAdi).slice(0, 40) || "musteri";
  const target = `${FileSystem.cacheDirectory}Teklif-${offer.no}-${customer}.pdf`;
  await FileSystem.deleteAsync(target, { idempotent: true });
  await FileSystem.moveAsync({ from: uri, to: target });
  return target;
}
