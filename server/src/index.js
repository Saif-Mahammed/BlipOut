import app from "./app.js";
import { assertServerEnv, env } from "./config/env.js";
import { closeDatabasePool, verifyDatabaseConnection } from "./db/pool.js";
import { closeRedisConnection, ensureRedisConnection } from "./lib/redis.js";
import { ensureLocalSeedData } from "./services/local-seed-service.js";
import { startBackgroundJobRunner, stopBackgroundJobRunner } from "./services/background-job-service.js";
import { getReadinessStatus } from "./services/health-service.js";
import {
  getLocalDatabaseUrl,
  isConnectionError,
  printLocalDbHelp,
} from "../scripts/localdb-utils.js";

assertServerEnv();

let server;

async function shutdown(signal) {
  console.log(`[shutdown] received ${signal}`);

  if (server) {
    await new Promise((resolve) => {
      server.close(() => resolve());
    });
  }

  stopBackgroundJobRunner();
  await Promise.allSettled([closeDatabasePool(), closeRedisConnection()]);
  process.exit(0);
}

async function startServer() {
  await verifyDatabaseConnection();
  await ensureRedisConnection();

  if (env.enableDevAuthBypass) {
    await ensureLocalSeedData();
  }

  const readiness = await getReadinessStatus();
  startBackgroundJobRunner();

  server = app.listen(env.port, env.host, () => {
    console.log(
      `BlipOut backend running on http://${env.host}:${env.port} (ready=${readiness.ready})`,
    );
  });
  server.keepAliveTimeout = 65000;
  server.headersTimeout = 66000;
  server.requestTimeout = 30000;

  server.on("error", (error) => {
    if (error.code === "EADDRINUSE") {
      console.error(
        `Port ${env.port} is already in use. Stop the existing process or change PORT in server/.env.`
      );
      process.exit(1);
    }

    throw error;
  });

  process.once("SIGINT", () => {
    shutdown("SIGINT").catch((error) => {
      console.error("[shutdown:error]", error);
      process.exit(1);
    });
  });

  process.once("SIGTERM", () => {
    shutdown("SIGTERM").catch((error) => {
      console.error("[shutdown:error]", error);
      process.exit(1);
    });
  });
}

startServer().catch((error) => {
  if (isConnectionError(error)) {
    console.error(
      "Could not start the BlipOut backend. Local Postgres is not reachable yet."
    );
    console.error(`Expected local database: ${getLocalDatabaseUrl()}`);
    printLocalDbHelp();
  } else {
    console.error("Could not start the BlipOut backend.", error);
  }
  process.exit(1);
});
