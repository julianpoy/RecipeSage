import { shell } from "electron";

export async function openInBrowser(url: string): Promise<void> {
  try {
    await shell.openExternal(url);
  } catch (e) {
    console.error("Failed to open the browser", e);
  }
}
