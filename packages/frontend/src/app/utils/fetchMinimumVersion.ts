import { getElectronAPI } from "./electron";

const VERSION_MANIFEST_URL =
  "https://static.recipesage.com/desktop/prod-versions.json";

async function fetchVersionManifest(): Promise<unknown> {
  const electronAPI = getElectronAPI();
  if (electronAPI) return electronAPI.fetchVersionManifest();

  const response = await fetch(VERSION_MANIFEST_URL);
  if (!response.ok) return null;
  return response.json();
}

export async function fetchMinimumVersion(): Promise<string | null> {
  const manifest = await fetchVersionManifest();
  if (typeof manifest !== "object" || manifest === null) return null;
  if (!("minimumVersion" in manifest)) return null;

  const { minimumVersion } = manifest;
  return typeof minimumVersion === "string" ? minimumVersion : null;
}
