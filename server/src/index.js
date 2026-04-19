import app from "./app.js";
import { assertServerEnv, env } from "./config/env.js";
import { verifyDatabaseConnection } from "./db/pool.js";
import { ensureDemoSeedData } from "./services/demo-service.js";

assertServerEnv();

async function startServer() {
  await verifyDatabaseConnection();

  if (env.enableDevAuthBypass) {
    await ensureDemoSeedData();
  }

  const server = app.listen(env.port, () => {
    console.log(`BlipOut backend running on http://localhost:${env.port}`);
  });

  server.on("error", (error) => {
    if (error.code === "EADDRINUSE") {
      console.error(
        `Port ${env.port} is already in use. Stop the existing process or change PORT in server/.env.`
      );
      process.exit(1);
    }

    throw error;
  });
}

startServer().catch((error) => {
  if (
    error.code === "ECONNREFUSED" ||
    error.code === "ENOTFOUND" ||
    error.code === "ETIMEDOUT"
  ) {
    console.error(
      "Could not start the BlipOut backend. Local Postgres is not reachable yet."
    );
    console.error(
      "Start Postgres on 127.0.0.1:5432 with database 'blipout_local', or set DATABASE_URL / LOCAL_DATABASE_URL in server/.env."
    );
  } else {
    console.error("Could not start the BlipOut backend.", error);
  }
  process.exit(1);
});
