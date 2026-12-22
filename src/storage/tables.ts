import { getDatabase, initDatabase } from "./database";

/**
 * Tabloları veritabanı başına bir kez hazırlar. Ekranlar her açılışta çağırdığı
 * için her seferinde CREATE TABLE çalıştırmak ekranı bekletiyordu.
 */
export function oncePerDatabase(create: (db: any) => Promise<void>): () => Promise<void> {
  const ready = new WeakMap<object, Promise<void>>();

  return async () => {
    await initDatabase();
    const db = getDatabase();
    let pending = ready.get(db);
    if (!pending) {
      pending = create(db).catch((err) => {
        ready.delete(db); // sonraki çağrı yeniden denesin
        throw err;
      });
      ready.set(db, pending);
    }
    return pending;
  };
}
