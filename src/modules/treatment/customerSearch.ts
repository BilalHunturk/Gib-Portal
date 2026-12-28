import type { SavedBuyer } from "../buyers/buyer.types";
import { getRecentBuyers } from "../buyers/buyerRepository";
import { firmToBuyer } from "../firms/firmBuyer";
import type { FirmRecord } from "../firms/firm.types";
import { initFirmTables, listFirms } from "../firms/firmDb";
import { SearchText, firmIdOf, fold, matchesText, searchTextOf } from "../firms/firmRules";
import { CustomerDraft, customerAddress, customerFromBuyer } from "./customer";

/** Formda seçilebilen kayıtlı müşteri; birden çok adresi olan firma her adresiyle ayrı çıkar. */
export type CustomerOption = { key: string; ad: string; adres: string; customer: CustomerDraft; search: SearchText };

const MAX_BUYERS = 1000;
/** Tek harfle liste açılmasın. */
const MIN_QUERY = 2;

function option(key: string, buyer: SavedBuyer, search: SearchText): CustomerOption {
  const customer = customerFromBuyer(buyer);
  return { key, ad: buyer.displayName, adres: customerAddress(customer), customer, search };
}

function firmOptions({ firm, addresses }: FirmRecord): CustomerOption[] {
  const places = addresses.length ? addresses.map((a) => [a]) : [[]];
  return places.map((place) => {
    const record = { firm, addresses: place };
    return option(place[0]?.id ?? firm.id, firmToBuyer(record), searchTextOf(record));
  });
}

/** Firmalar'daki bütün kayıtlar, ardından yalnız fatura keserken kaydedilmiş alıcılar. */
export async function loadCustomers(): Promise<CustomerOption[]> {
  await initFirmTables();
  const [firms, buyers] = await Promise.all([listFirms(), getRecentBuyers(MAX_BUYERS)]);
  const known = new Set(firms.map((r) => r.firm.id));
  return [
    ...firms.flatMap(firmOptions),
    ...buyers
      .filter((b) => !known.has(firmIdOf(b.vknTckn, b.displayName)))
      .map((b) =>
        option(b.id, b, {
          text: fold([b.displayName, b.vknTckn, b.adres, b.mahalleSemtIlce, b.sehir].join(" ")),
          phone: (b.tel ?? "").replace(/\D/g, ""),
        })
      ),
  ];
}

export function matchCustomers(options: CustomerOption[], query: string, limit: number): CustomerOption[] {
  const text = query.replace(/\s+/g, " ").trim();
  if (text.length < MIN_QUERY) return [];
  const out: CustomerOption[] = [];
  for (const o of options) {
    if (matchesText(o.search, text)) out.push(o);
    if (out.length === limit) break;
  }
  return out;
}
