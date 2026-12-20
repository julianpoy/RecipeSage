import { net } from "electron";

const VERSION_MANIFEST_URL =
  "https://static.recipesage.com/desktop/prod-versions.json";

export async function fetchVersionManifest(): Promise<unknown> {
  try {
    const response = await net.fetch(VERSION_MANIFEST_URL);
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}
