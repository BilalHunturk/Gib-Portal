import type { PlacementPlan } from "../plan.types";

const rows = new Map<string, string>();
const writes: Array<() => void> = [];
const mockDb = {
  runAsync: jest.fn((sql: string, ...p: string[]) => {
    if (sql.startsWith("INSERT")) {
      // Yazma, test onu bırakana kadar bekler (yavaş disk).
      return new Promise<void>((resolve) =>
        writes.push(() => {
          rows.set(p[0], p[1]);
          resolve();
        })
      );
    }
    if (sql.startsWith("DELETE")) rows.delete(p[0]);
    return Promise.resolve();
  }),
  getFirstAsync: jest.fn(async (_sql: string, id: string) => (rows.has(id) ? { json: rows.get(id) } : null)),
};

jest.mock("../../../storage/database", () => ({ initDatabase: async () => undefined, getDatabase: () => mockDb }));

import { createPlan, getPlan, savePlan } from "../planDb";

const flush = () => new Promise((r) => setImmediate(r));

it("yeni plan adı kırpılmış ve tek bölümlü başlar", () => {
  const plan = createPlan("p", "  Lokanta ", new Date("2026-12-20T10:00:00Z"));
  expect(plan.musteriAdi).toBe("Lokanta");
  expect(plan.sections.map((s) => s.ad)).toEqual(["TÜM ALAN"]);
});

it("art arda kayıtlar sırayla yazılır, son hali kalır", async () => {
  const plan: PlacementPlan = createPlan("p", "İlk", new Date());
  const a = savePlan(plan);
  const b = savePlan({ ...plan, musteriAdi: "Son" });
  await flush();
  expect(writes).toHaveLength(1); // ikincisi birincinin bitmesini bekler
  writes[0]();
  await a;
  await flush();
  writes[1]();
  await b;
  expect((await getPlan("p"))?.musteriAdi).toBe("Son");
});
