/** Ajandaya yazılan ziyaret. Günler YYYY-AA-GG. */
export type Visit = {
  id: string;
  /** Listede olmayan ad yazıldıysa null. */
  firmId: string | null;
  ad: string;
  tarih: string;
  /** SS:dd ya da boş (saatsiz). */
  saat: string;
  durum: "planlandi" | "yapildi";
  /** "Ayı hazırla"nın yazdığı, henüz bakılmamış kayıt. */
  taslak: boolean;
  not: string;
  createdAt: string;
  updatedAt: string;
  /** Silinme anı. Satır kalır; yoksa kayıt eski yedekten geri gelirdi. */
  silindi?: string;
  /** Yazılması geri alındı; kullanıcının sildiği kayıt gibi sayılmaz. */
  geriAlindi?: boolean;
};

/** Firmanın ajanda ayarı; kaydı olmayan firma aylıktır ve beklemiyordur. */
export type FirmPrefs = { id: string; aylik: boolean; bekliyor: string | null; updatedAt: string };

/** Ajanda kurallarının gördüğü firma. */
export type AgendaFirm = {
  id: string;
  ad: string;
  telefon: string;
  adres: string;
  aylik: boolean;
  /** Elle beklemeye alındığı an. */
  bekliyor: string | null;
  sonGidis: string | null;
};

export type WaitingItem = { firm: AgendaFirm; reason: "elle" | "aylik" };
export type MonthAction = { kind: "hazirla" | "onayla"; month: string; count: number } | null;
/** Kaydın yalnız değişen alanları; ekrandaki eski kopya başka bir değişikliği ezmesin. */
export type Patch<T> = Partial<T> & { id: string; updatedAt: string };
export type Changes = { visits?: Patch<Visit>[]; prefs?: Patch<FirmPrefs>[] };
