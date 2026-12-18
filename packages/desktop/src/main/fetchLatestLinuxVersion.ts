import { net } from "electron";

const LATEST_LINUX_VERSION_URL =
  "https://static.recipesage.com/desktop/prod/linux/latest-version.json";
const OLD_DOWNLOADS_CACHE_LIFETIME = 2 * 60 * 60 * 1000;

export async function fetchLatestLinuxVersion(): Promise<string | null> {
  if (process.platform !== "linux") return null;

  try {
    const response = await net.fetch(LATEST_LINUX_VERSION_URL);
    if (!response.ok) return null;

    const releasedAt = Date.parse(response.headers.get("last-modified") ?? "");
    if (Date.now() - releasedAt < OLD_DOWNLOADS_CACHE_LIFETIME) return null;

    const latestRelease: unknown = await response.json();
    if (typeof latestRelease !== "object" || latestRelease === null) {
      return null;
    }
    if (!("version" in latestRelease)) return null;

    const { version } = latestRelease;
    return typeof version === "string" ? version : null;
  } catch {
    return null;
  }
}
