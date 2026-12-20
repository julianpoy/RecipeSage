const VERSION_PATTERN = /^v?(\d+)\.(\d+)\.(\d+)(-.*)?$/;

function parseVersion(version: string): number[] | null {
  const match = VERSION_PATTERN.exec(version);
  if (!match) return null;

  const [, major, minor, patch, preReleaseSuffix] = match;
  const finalReleaseRank = preReleaseSuffix ? 0 : 1;
  return [Number(major), Number(minor), Number(patch), finalReleaseRank];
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
