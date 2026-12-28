export const CURRENT_APP_VERSION = '1.2.0';

export interface ParsedReleaseUpdate {
  latestVersion: string;
  hasUpdate: boolean;
  downloadUrl: string;
  releasePageUrl: string;
  notes: string;
}

export interface ParsedServerVersion {
  latestVersion: string;
  hasUpdate: boolean;
  apkUrl: string;
  notes: string;
}

export function parseSemverParts(raw: string): [number, number, number] {
  const cleaned = String(raw || '')
    .trim()
    .replace(/^v/i, '')
    .split('-')[0];
  const parts = cleaned.split('.').map((p) => {
    const n = parseInt(p.replace(/[^\d]/g, ''), 10);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  });
  return [parts[0] || 0, parts[1] || 0, parts[2] || 0];
}

/** Returns 1 when candidate > current, -1 when candidate < current, 0 when equal */
export function compareSemver(current: string, candidate: string): number {
  const a = parseSemverParts(current);
  const b = parseSemverParts(candidate);
  for (let i = 0; i < 3; i += 1) {
    if (b[i] > a[i]) return 1;
    if (b[i] < a[i]) return -1;
  }
  return 0;
}

export function parseGithubRepoSlug(raw: string): string | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;

  const urlMatch = trimmed.match(/^https?:\/\/(?:www\.)?github\.com\/([a-zA-Z0-9._-]+)\/([a-zA-Z0-9._-]+?)(?:\.git|\/.*)?$/i);
  if (urlMatch) {
    return `${urlMatch[1]}/${urlMatch[2]}`;
  }

  const slugMatch = trimmed.match(/^([a-zA-Z0-9._-]+)\/([a-zA-Z0-9._-]+)$/);
  if (slugMatch) {
    return `${slugMatch[1]}/${slugMatch[2]}`;
  }

  return null;
}

export function parseGithubReleaseUpdate(
  currentVersion: string,
  releaseJson: unknown,
): ParsedReleaseUpdate | null {
  if (!releaseJson || typeof releaseJson !== 'object') return null;
  const obj = releaseJson as {
    tag_name?: unknown;
    name?: unknown;
    html_url?: unknown;
    body?: unknown;
    assets?: Array<{ name?: unknown; browser_download_url?: unknown }>;
  };

  const tagRaw = typeof obj.tag_name === 'string' && obj.tag_name.trim()
    ? obj.tag_name.trim()
    : typeof obj.name === 'string'
      ? obj.name.trim()
      : '';
  if (!tagRaw) return null;

  const latestVersion = tagRaw.replace(/^v/i, '');
  const hasUpdate = compareSemver(currentVersion, latestVersion) > 0;
  const releasePageUrl = typeof obj.html_url === 'string' && /^https:\/\//i.test(obj.html_url)
    ? obj.html_url
    : '';

  const assets = Array.isArray(obj.assets) ? obj.assets : [];
  const apkAsset = assets.find(
    (a) =>
      typeof a?.name === 'string' &&
      a.name.toLowerCase().endsWith('.apk') &&
      typeof a.browser_download_url === 'string' &&
      /^https:\/\//i.test(a.browser_download_url),
  );

  const downloadUrl =
    (apkAsset?.browser_download_url as string | undefined) || releasePageUrl;
  const notes = typeof obj.body === 'string' ? obj.body.trim().slice(0, 280) : '';

  return {
    latestVersion,
    hasUpdate,
    downloadUrl,
    releasePageUrl,
    notes,
  };
}

export function parseServerVersionResponse(
  currentVersion: string,
  payload: unknown,
): ParsedServerVersion | null {
  if (!payload || typeof payload !== 'object') return null;
  const obj = payload as {
    version?: unknown;
    apkUrl?: unknown;
    notes?: unknown;
  };
  if (typeof obj.version !== 'string' || !obj.version.trim()) return null;

  const latestVersion = obj.version.trim().replace(/^v/i, '');
  const hasUpdate = compareSemver(currentVersion, latestVersion) > 0;
  const apkUrl =
    typeof obj.apkUrl === 'string' && /^https?:\/\//i.test(obj.apkUrl.trim())
      ? obj.apkUrl.trim()
      : '';
  const notes = typeof obj.notes === 'string' ? obj.notes.trim().slice(0, 280) : '';

  return {
    latestVersion,
    hasUpdate,
    apkUrl,
    notes,
  };
}
