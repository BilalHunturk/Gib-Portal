/**
 * Android'de expo-modules-core (56) nesne kayıt tablosunu kilitsiz okuyor. Aynı
 * anda birkaç sorgu çalışırken var olan bir sorgu nesnesi bir an "bırakılmış"
 * görünebiliyor ve ekran "Kayıtlar okunamadı" diyor. Hata, parametreler
 * çevrilirken, yani SQL çalışmadan önce çıkar; bu yüzden yeniden denemek yazma
 * işlemlerini de ikilemez.
 */
const RELEASED = "Cannot use shared object that was already released";
const MAX_ATTEMPTS = 5;
const WAIT_MS = 10;
const STATEMENT_METHODS = ["runAsync", "stepAsync", "getAllAsync", "resetAsync", "getColumnNamesAsync", "finalizeAsync"];

export async function retryReleased<T>(run: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await run();
    } catch (err: any) {
      if (attempt >= MAX_ATTEMPTS || !String(err?.message ?? err).includes(RELEASED)) throw err;
      await new Promise((resolve) => setTimeout(resolve, attempt * WAIT_MS));
    }
  }
}

const guarded = new WeakSet<object>();

/** `SQLiteDatabase` sınıfına bir kez uygulanır; işlem (transaction) bağlantıları da ondan türer. */
export function guardDatabaseClass(databaseClass: any): void {
  const proto = databaseClass?.prototype;
  if (!proto?.prepareAsync || guarded.has(proto)) return;
  guarded.add(proto);

  const { prepareAsync, execAsync } = proto;
  proto.execAsync = function (source: string) {
    return retryReleased(() => execAsync.call(this, source));
  };
  proto.prepareAsync = async function (source: string) {
    const statement: any = await retryReleased(() => prepareAsync.call(this, source));
    const native = statement.nativeStatement;
    for (const name of STATEMENT_METHODS) {
      const original = native[name];
      native[name] = (...args: unknown[]) => retryReleased(() => original.apply(native, args));
    }
    return statement;
  };
}
