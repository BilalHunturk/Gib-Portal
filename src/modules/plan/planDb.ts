import { getDatabase } from "../../storage/database";
import { oncePerDatabase } from "../../storage/tables";
import { nextFormNumber } from "../treatment/formNumber";
import type { PlacementPlan } from "./plan.types";
import { emptyDrawing } from "./planDrawing";

const NO_PREFIX = "RA-";

/** Yerleşim planları; her plan tam haliyle JSON olarak tutulur. */

export const initPlanTables = oncePerDatabase(async (db) => {
  await db.runAsync(
    `CREATE TABLE IF NOT EXISTS placement_plans (id TEXT PRIMARY KEY NOT NULL, json TEXT NOT NULL, updatedAt TEXT NOT NULL)`
  );
  await db.runAsync(`CREATE TABLE IF NOT EXISTS plan_numbers (no TEXT PRIMARY KEY NOT NULL)`);
});

/**
 * Yılın sıradaki belge numarası (RA-YYYY-NNNN). Verilen numaralar ayrı tutulur;
 * plan silinse de numarası yeniden kullanılmaz.
 */
export async function reservePlanNo(year: number): Promise<string> {
  const rows = (await getDatabase().getAllAsync(`SELECT no FROM plan_numbers`)) as Array<{ no: string }>;
  const no = `${NO_PREFIX}${nextFormNumber(year, rows.map((r) => r.no.slice(NO_PREFIX.length)))}`;
  await getDatabase().runAsync(`INSERT INTO plan_numbers (no) VALUES (?)`, no);
  return no;
}

export function createPlan(id: string, musteriAdi: string, now: Date): PlacementPlan {
  const at = now.toISOString();
  return {
    id,
    musteriAdi: musteriAdi.trim(),
    createdAt: at,
    updatedAt: at,
    sections: [{ id: "1", ad: "TÜM ALAN", drawing: emptyDrawing() }],
  };
}

function parse(row: { json?: string } | null | undefined): PlacementPlan | null {
  try {
    return row?.json ? (JSON.parse(row.json) as PlacementPlan) : null;
  } catch {
    return null;
  }
}

export async function listPlans(): Promise<PlacementPlan[]> {
  const rows = (await getDatabase().getAllAsync(
    `SELECT json FROM placement_plans ORDER BY updatedAt DESC`
  )) as Array<{ json?: string }>;
  return rows.map(parse).filter((p): p is PlacementPlan => Boolean(p));
}

export async function getPlan(id: string): Promise<PlacementPlan | null> {
  return parse(await getDatabase().getFirstAsync(`SELECT json FROM placement_plans WHERE id = ?`, id));
}

let saveQueue: Promise<unknown> = Promise.resolve();

/** Kayıtlar sırayla yazılır; hızlı dokunuşlarda eski çizim yenisini ezmez. */
export function savePlan(plan: PlacementPlan): Promise<void> {
  const job = () =>
    getDatabase().runAsync(
      `INSERT OR REPLACE INTO placement_plans (id, json, updatedAt) VALUES (?, ?, ?)`,
      plan.id,
      JSON.stringify(plan),
      plan.updatedAt
    );
  const result = saveQueue.then(job, job);
  saveQueue = result.catch(() => undefined);
  return result.then(() => undefined);
}

export async function deletePlan(id: string): Promise<void> {
  await saveQueue;
  await getDatabase().runAsync(`DELETE FROM placement_plans WHERE id = ?`, id);
}
