import { DatabaseSync } from "node:sqlite";
import { postgresPool, closePostgres } from "../src/server/database.ts";

// Explicit, one-time import into an empty cloud database. Never overwrites cloud history.
const tables = [
  "products",
  "sales",
  "sale_items",
  "stock_movements",
  "expenses",
] as const;
const local = new DatabaseSync("data/laba.sqlite", { readOnly: true });
try {
  const client = await postgresPool().connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(1279345217)");
    for (const table of tables) {
      const existing = await client.query(
        `SELECT count(*) AS n FROM laba.${table}`,
      );
      if (Number(existing.rows[0].n) !== 0)
        throw Object.assign(new Error("Cloud database is not empty"), {
          code: "CLOUD_NOT_EMPTY",
        });
    }
    const settings = await client.query(
      "SELECT name,type FROM laba.settings WHERE id=1",
    );
    if (
      settings.rows[0]?.name !== "Usaha LABA" ||
      settings.rows[0]?.type !== "Retail"
    )
      throw Object.assign(new Error("Cloud settings already changed"), {
        code: "CLOUD_NOT_EMPTY",
      });
    const counts: Record<string, number> = {};
    for (const table of tables) {
      const rows = local.prepare(`SELECT * FROM ${table}`).all();
      for (const row of rows) {
        const keys = Object.keys(row);
        // Column names come only from the fixed local database schema, never user input.
        if (keys.some((k) => !/^\w+$/.test(k))) throw Error("Invalid column");
        await client.query(
          `INSERT INTO laba.${table}(${keys.join(",")}) VALUES(${keys.map((_, i) => "$" + (i + 1)).join(",")})`,
          Object.values(row),
        );
      }
      counts[table] = rows.length;
      if (table !== "sale_items")
        await client.query(
          `SELECT setval(pg_get_serial_sequence('laba.${table}','id'),COALESCE((SELECT max(id) FROM laba.${table}),1),(SELECT count(*)>0 FROM laba.${table}))`,
        );
    }
    const profile = local
      .prepare("SELECT * FROM settings WHERE id=1")
      .get();
    if (profile)
      await client.query(
        "UPDATE laba.settings SET name=$1,type=$2,low_stock_threshold=$3,tax_percent=$4,address=$5,phone=$6,receipt_note=$7 WHERE id=1",
        [
          profile.name,
          profile.type,
          profile.low_stock_threshold ?? 5,
          profile.tax_percent ?? 0,
          profile.address ?? "",
          profile.phone ?? "",
          profile.receipt_note ?? "Terima kasih telah berbelanja!",
        ],
      );
    await client.query("COMMIT");
    console.log(
      JSON.stringify({ imported: true, counts, localDataUnchanged: true }),
    );
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
} catch (error) {
  console.error(
    "Impor belum berhasil. Kode:",
    (error as { code?: string }).code || "IMPORT_FAILED",
  );
  process.exitCode = 1;
} finally {
  local.close();
  await closePostgres();
}
