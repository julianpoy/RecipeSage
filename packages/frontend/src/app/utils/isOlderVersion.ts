const VERSION_PATTERN = /^v?(\d+)\.(\d+)\.(\d+)(-.*)?$/;

function parseVersion(version: string): number[] | null {
  const match = VERSION_PATTERN.exec(version);
  return match ? match.slice(1, 4).map(Number) : null;
}

export function isOlderVersion(
  version: string,
  minimumVersion: string,
): boolean {
  const versionParts = parseVersion(version);
  const minimumParts = parseVersion(minimumVersion);
  if (!versionParts || !minimumParts) return false;

  const firstDifferentPartIndex = versionParts.findIndex(
    (part, index) => part !== minimumParts[index],
  );
  if (firstDifferentPartIndex === -1) return false;
  return (
    versionParts[firstDifferentPartIndex] <
    minimumParts[firstDifferentPartIndex]
  );
}
