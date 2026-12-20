import { app } from "electron";
import path from "path";

declare const process: NodeJS.Process & { resourcesPath: string };

export function getRendererDir(): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, "renderer");
  }
  return path.join(app.getAppPath(), "renderer");
}
