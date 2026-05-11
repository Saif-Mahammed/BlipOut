import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import { getPool } from "../src/db/pool.js";
import {
  getLocalDatabaseUrl,
  isConnectionError,
  printLocalDbHelp,
} from "./localdb-utils.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const migrationsDir = path.resolve(__dirname, "../../db/migrations");

function migrationSortKey(file) {
  if (/^\d{8}/.test(file)) {
    return `0_${file}`;
  }

  if (/^\d{3}/.test(file)) {
    return `1_${file}`;
  }

  return `2_${file}`;
}

async function main() {
  const pool = getPool();
  const client = await pool.connect();

  try {
    const files = (await fs.readdir(migrationsDir))
      .filter((file) => file.endsWith(".sql"))
      .sort((left, right) => migrationSortKey(left).localeCompare(migrationSortKey(right)));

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
  if (isConnectionError(error)) {
    console.error("Migration run failed because Postgres is not reachable.");
    console.error(`Expected local database: ${getLocalDatabaseUrl()}`);
    printLocalDbHelp();
  } else {
    console.error("Migration run failed.");
    console.error(error);
  }
  process.exit(1);
});
