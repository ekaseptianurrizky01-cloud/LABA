import { readdir, readFile } from "node:fs/promises";
import { postgresPool, closePostgres } from "../src/server/database.ts";

try {
  const pool = postgresPool();
  const client = await pool.connect();
  try {
    const migrationsDir = new URL("../migrations/", import.meta.url);
    const files = (await readdir(migrationsDir))
      .filter((name) => name.endsWith(".sql"))
      .sort();
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(1279345218)");
    for (const file of files) {
      await client.query(
        await readFile(new URL(file, migrationsDir), "utf8"),
      );
    }
    await client.query("COMMIT");
    console.log(
      `Migrasi LABA selesai (${files.join(", ")}). Skema privat laba siap. Data SQLite lokal tidak diubah.`,
    );
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
} catch (error) {
  const code =
    error && typeof error === "object" && "code" in error
      ? String(error.code)
      : "DATABASE_ERROR";
  console.error("Migrasi belum berhasil. Kode:", code);
  process.exitCode = 1;
} finally {
  await closePostgres();
}
