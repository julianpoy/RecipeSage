import { app } from "electron";
import { spawnSync } from "child_process";
import path from "path";

function runUpdateExe(args: string[]): void {
  spawnSync(
    path.resolve(path.dirname(process.execPath), "..", "Update.exe"),
    args,
  );
}

export function handleSquirrelEvent(): boolean {
  if (process.platform !== "win32") return false;

  const executableName = path.basename(process.execPath);

  switch (process.argv[1]) {
    case "--squirrel-install":
    case "--squirrel-updated":
      runUpdateExe([`--createShortcut=${executableName}`]);
      break;
    case "--squirrel-uninstall":
      runUpdateExe([`--removeShortcut=${executableName}`]);
      break;
    case "--squirrel-obsolete":
      break;
    default:
      return false;
  }

  app.quit();
  return true;
}
