import {
  getDockerStatus,
  getLocalDatabaseUrl,
  printLocalDbHelp,
  startDockerPostgres,
  waitForLocalPostgres,
} from "./localdb-utils.js";

async function main() {
  const dockerStatus = getDockerStatus();

  if (!dockerStatus.ok) {
    if (dockerStatus.reason === "daemon") {
      console.error("Docker Desktop is not running yet.");
      console.error(dockerStatus.detail);
    } else if (dockerStatus.reason === "missing") {
      console.error(dockerStatus.detail);
    } else {
      console.error("Could not talk to Docker.");
      console.error(dockerStatus.detail);
    }

    printLocalDbHelp({ includeDockerTip: dockerStatus.reason !== "missing" });
    process.exit(1);
  }

  const composeResult = startDockerPostgres();

  if (composeResult.status !== 0) {
    console.error("Could not start the local Postgres container.");
    console.error(composeResult.stderr?.trim() || composeResult.stdout?.trim() || "Unknown Docker error.");
    printLocalDbHelp();
    process.exit(1);
  }

  console.log(composeResult.stdout.trim() || "Docker container started.");
  console.log("Waiting for Postgres to accept connections...");

  try {
    await waitForLocalPostgres();
    console.log(`Local Postgres is ready at ${getLocalDatabaseUrl()}`);
  } catch (error) {
    console.error("Postgres container started, but the database is not ready yet.");
    console.error(error?.message || String(error));
    printLocalDbHelp();
    process.exit(1);
  }
}

main().catch((error) => {
  console.error("Could not finish local database startup.");
  console.error(error);
  process.exit(1);
});
