import app from "./app.js";
import { assertServerEnv, env } from "./config/env.js";
import { ensureDemoSeedData } from "./services/demo-service.js";

assertServerEnv();

async function startServer() {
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
  console.error("Could not start the BlipOut backend.", error);
  process.exit(1);
});
