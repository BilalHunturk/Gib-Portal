import { guardDatabaseClass, retryReleased } from "../releasedRetry";

const released = () =>
  new Error(
    "Call to function 'NativeDatabase.prepareAsync' has been rejected.\n→ Caused by: Cannot use shared object that was already released"
  );

describe("retryReleased", () => {
  it("bırakılmış nesne hatasında yeniden dener", async () => {
    const run = jest.fn().mockRejectedValueOnce(released()).mockRejectedValueOnce(released()).mockResolvedValue("tamam");
    await expect(retryReleased(run)).resolves.toBe("tamam");
    expect(run).toHaveBeenCalledTimes(3);
  });

  it("başka hatada yeniden denemez", async () => {
    const run = jest.fn().mockRejectedValue(new Error("UNIQUE constraint failed"));
    await expect(retryReleased(run)).rejects.toThrow("UNIQUE");
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("hata sürerse sonunda bildirir", async () => {
    const run = jest.fn().mockRejectedValue(released());
    await expect(retryReleased(run)).rejects.toThrow("already released");
    expect(run).toHaveBeenCalledTimes(5);
  });
});

describe("guardDatabaseClass", () => {
  it("sorguyu hazırlarken ve çalıştırırken korur, this ve parametreleri aktarır", async () => {
    const native = {
      kayit: [] as unknown[],
      hata: true,
      async runAsync(this: any, ...args: unknown[]) {
        if (this.hata) {
          this.hata = false;
          throw released();
        }
        this.kayit.push(args);
        return "yazıldı";
      },
      async stepAsync() {},
      async getAllAsync() {},
      async resetAsync() {},
      async getColumnNamesAsync() {},
      async finalizeAsync() {},
    };
    let prepares = 0;
    class Database {
      ad = "ana";
      async execAsync(source: string) {
        return `${this.ad}:${source}`;
      }
      async prepareAsync(_source: string) {
        prepares += 1;
        if (prepares === 1) throw released();
        return { nativeStatement: native };
      }
    }
    class Transaction extends Database {}
    guardDatabaseClass(Database);
    guardDatabaseClass(Database); // ikinci kez sarmaz

    const txn = new Transaction();
    const statement: any = await txn.prepareAsync("INSERT");
    await expect(statement.nativeStatement.runAsync("db", { 1: "a" })).resolves.toBe("yazıldı");
    expect(prepares).toBe(2);
    expect(native.kayit).toEqual([["db", { 1: "a" }]]);
    await expect(txn.execAsync("COMMIT")).resolves.toBe("ana:COMMIT");
  });

  it("sınıf yoksa bir şey yapmaz", () => {
    expect(() => guardDatabaseClass(undefined)).not.toThrow();
  });
});
