const cleanups: (() => void)[] = [];
afterAll(() => cleanups.splice(0).forEach((cleanup) => cleanup()));

/**
 * expo-sqlite'ın kullandığımız kısmının node:sqlite üstünde karşılığı (yalnız testler).
 * Gerçeğinde olduğu gibi withExclusiveTransactionAsync ayrı bir bağlantı açar; o
 * sürerken ana bağlantıdan yazmak "database is locked" hatası verir.
 */
export function openTestDb(): any {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const { DatabaseSync } = require("node:sqlite");
  const fs = require("node:fs");
  const os = require("node:os");
  const path = require("node:path");
  /* eslint-enable @typescript-eslint/no-require-imports */
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gib-test-db-"));
  const file = path.join(dir, "test.db");
  const raw = connect();

  function connect() {
    const connection = new DatabaseSync(file);
    connection.exec("PRAGMA synchronous = OFF");
    return connection;
  }

  cleanups.push(() => {
    raw.close();
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  });

  const args = (params: any[]) => (Array.isArray(params[0]) ? params[0] : params);
  const wrap = (connection: any) => ({
    runAsync: async (sql: string, ...params: any[]) => connection.prepare(sql).run(...args(params)),
    getAllAsync: async (sql: string, ...params: any[]) =>
      connection.prepare(sql).all(...args(params)).map((row: object) => ({ ...row })),
    getFirstAsync: async (sql: string, ...params: any[]) => {
      const row = connection.prepare(sql).get(...args(params));
      return row ? { ...row } : null;
    },
    execAsync: async (sql: string) => connection.exec(sql),
  });

  return {
    ...wrap(raw),
    withExclusiveTransactionAsync: async (fn: (txn: any) => Promise<void>) => {
      const connection = connect();
      try {
        connection.exec("BEGIN");
        await fn(wrap(connection));
        connection.exec("COMMIT");
      } catch (err) {
        connection.exec("ROLLBACK");
        throw err;
      } finally {
        connection.close();
      }
    },
  };
}
