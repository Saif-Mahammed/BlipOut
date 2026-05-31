import {
  getDockerStatus,
  printLocalDbHelp,
  resetDockerPostgres,
} from "./localdb-utils.js";

function main() {
  const dockerStatus = getDockerStatus();

  if (!dockerStatus.ok) {
    console.error("Docker is not available, so the managed local DB cannot be reset.");
    console.error(dockerStatus.detail);
    printLocalDbHelp({ includeDockerTip: dockerStatus.reason !== "missing" });
    process.exit(1);
  }

  const result = resetDockerPostgres();

  if (result.status !== 0) {
    console.error("Could not reset the local Postgres container.");
    console.error(result.stderr?.trim() || result.stdout?.trim() || "Unknown Docker error.");
    process.exit(1);
  }

  console.log(result.stdout.trim() || "Local Postgres data reset completed.");
}

main();
