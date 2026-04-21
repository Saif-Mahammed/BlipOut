import {
  getDockerStatus,
  printLocalDbHelp,
  stopDockerPostgres,
} from "./localdb-utils.js";

function main() {
  const dockerStatus = getDockerStatus();

  if (!dockerStatus.ok) {
    console.error("Docker is not available, so there is no managed local DB container to stop.");
    console.error(dockerStatus.detail);
    printLocalDbHelp({ includeDockerTip: dockerStatus.reason !== "missing" });
    process.exit(1);
  }

  const result = stopDockerPostgres();

  if (result.status !== 0) {
    console.error("Could not stop the local Postgres container.");
    console.error(result.stderr?.trim() || result.stdout?.trim() || "Unknown Docker error.");
    process.exit(1);
  }

  console.log(result.stdout.trim() || "Local Postgres container stopped.");
}

main();
