import { app } from "electron";
import { spawnSync } from "child_process";
import { existsSync, rmSync } from "fs";
import path from "path";

const SHORTCUT_FILE_NAME = "RecipeSage.lnk";
const START_MENU_FOLDER_NAME = "RecipeSage";

function runUpdateExe(args: string[]): void {
  spawnSync(
    path.resolve(path.dirname(process.execPath), "..", "Update.exe"),
    args,
  );
}

function getStartMenuProgramsPath(): string {
  return path.join(
    app.getPath("appData"),
    "Microsoft",
    "Windows",
    "Start Menu",
    "Programs",
  );
}

function updateExistingShortcuts(executableName: string): void {
  const shortcutPaths = {
    StartMenu: path.join(
      getStartMenuProgramsPath(),
      START_MENU_FOLDER_NAME,
      SHORTCUT_FILE_NAME,
    ),
    Desktop: path.join(app.getPath("desktop"), SHORTCUT_FILE_NAME),
  };
  const existingLocations = Object.entries(shortcutPaths)
    .filter(([, shortcutPath]) => existsSync(shortcutPath))
    .map(([location]) => location);
  if (existingLocations.length === 0) return;

  runUpdateExe([
    `--createShortcut=${executableName}`,
    `--shortcut-locations=${existingLocations.join(",")}`,
  ]);
}

function removeNotificationShortcut(): void {
  const notificationShortcutPath = path.join(
    getStartMenuProgramsPath(),
    SHORTCUT_FILE_NAME,
  );

  try {
    rmSync(notificationShortcutPath, { force: true });
  } catch (e) {
    console.error("Failed to remove the notification shortcut", e);
  }
}

export function handleSquirrelEvent(protocolScheme: string): boolean {
  if (process.platform !== "win32") return false;

  const executableName = path.basename(process.execPath);

  switch (process.argv[1]) {
    case "--squirrel-install":
      runUpdateExe([`--createShortcut=${executableName}`]);
      break;
    case "--squirrel-updated":
      app.setAsDefaultProtocolClient(protocolScheme);
      updateExistingShortcuts(executableName);
      break;
    case "--squirrel-uninstall":
      app.removeAsDefaultProtocolClient(protocolScheme);
      removeNotificationShortcut();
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
