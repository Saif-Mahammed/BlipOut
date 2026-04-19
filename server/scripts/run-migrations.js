import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import { getPool } from "../src/db/pool.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const migrationsDir = path.resolve(__dirname, "../../supabase/migrations");

async function main() {
  const pool = getPool();
  const client = await pool.connect();

  try {
    const files = (await fs.readdir(migrationsDir))
      .filter((file) => file.endsWith(".sql"))
      .sort();

    for (const file of files) {
      const sql = await fs.readFile(path.join(migrationsDir, file), "utf8");
      console.log(`Running migration: ${file}`);
      await client.query(sql);
    }

    console.log("BlipOut migrations completed successfully.");
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((error) => {
  if (
    error.code === "ECONNREFUSED" ||
    error.code === "ENOTFOUND" ||
    error.code === "ETIMEDOUT"
  ) {
    console.error("Migration run failed because Postgres is not reachable.");
    console.error(
      "Start the local database with `npm run localdb:start`, then rerun `npm run server:migrate`."
    );
  } else {
    console.error("Migration run failed.");
    console.error(error);
  }
  process.exit(1);
});
