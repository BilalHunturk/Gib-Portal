/** expo-sqlite'ın kullandığımız kısmının node:sqlite üstünde karşılığı (yalnız testler). */
export function openTestDb(): any {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { DatabaseSync } = require("node:sqlite");
  const raw = new DatabaseSync(":memory:");
  const args = (params: any[]) => (Array.isArray(params[0]) ? params[0] : params);
  const db = {
    runAsync: async (sql: string, ...params: any[]) => raw.prepare(sql).run(...args(params)),
    getAllAsync: async (sql: string, ...params: any[]) =>
      raw.prepare(sql).all(...args(params)).map((row: object) => ({ ...row })),
    getFirstAsync: async (sql: string, ...params: any[]) => {
      const row = raw.prepare(sql).get(...args(params));
      return row ? { ...row } : null;
    },
    execAsync: async (sql: string) => raw.exec(sql),
    withExclusiveTransactionAsync: async (fn: (txn: any) => Promise<void>) => {
      raw.exec("BEGIN");
      try {
        await fn(db);
        raw.exec("COMMIT");
      } catch (err) {
        raw.exec("ROLLBACK");
        throw err;
      }
    },
  };
  return db;
}
