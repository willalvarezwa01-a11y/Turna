import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compareSemver,
  parseGithubReleaseUpdate,
  parseGithubRepoSlug,
  parseServerVersionResponse,
} from './updateLogic.ts';

test('compareSemver accurately detects newer, equal, and older versions', () => {
  assert.equal(compareSemver('1.2.0', '1.2.1'), 1);
  assert.equal(compareSemver('1.2.0', 'v1.3.0'), 1);
  assert.equal(compareSemver('1.2.0', '2.0.0'), 1);
  assert.equal(compareSemver('1.2.0', 'v1.2.0'), 0);
  assert.equal(compareSemver('1.2.1', '1.2.0'), -1);
});

test('parseGithubRepoSlug normalizes owner/repo strings and GitHub URLs safely', () => {
  assert.equal(parseGithubRepoSlug('dmurat/turna-citas'), 'dmurat/turna-citas');
  assert.equal(parseGithubRepoSlug('https://github.com/dmurat/turna-citas'), 'dmurat/turna-citas');
  assert.equal(parseGithubRepoSlug('https://github.com/dmurat/turna-citas.git'), 'dmurat/turna-citas');
  assert.equal(parseGithubRepoSlug('https://github.com/dmurat/turna-citas/releases'), 'dmurat/turna-citas');
  assert.equal(parseGithubRepoSlug('not a repo'), null);
  assert.equal(parseGithubRepoSlug('javascript:alert(1)'), null);
});

test('parseGithubReleaseUpdate extracts APK asset URL and detects newer version', () => {
  const parsed = parseGithubReleaseUpdate('1.2.0', {
    tag_name: 'v1.3.0',
    html_url: 'https://github.com/dmurat/turna/releases/tag/v1.3.0',
    body: 'Mejoras de notificaciones en Android.',
    assets: [
      {
        name: 'Turna.apk',
        browser_download_url: 'https://github.com/dmurat/turna/releases/download/v1.3.0/Turna.apk',
      },
    ],
  });

  assert.ok(parsed);
  assert.equal(parsed.latestVersion, '1.3.0');
  assert.equal(parsed.hasUpdate, true);
  assert.equal(parsed.downloadUrl, 'https://github.com/dmurat/turna/releases/download/v1.3.0/Turna.apk');
  assert.equal(parsed.notes, 'Mejoras de notificaciones en Android.');
});

test('parseServerVersionResponse rejects unsafe URLs and compares versions', () => {
  const parsed = parseServerVersionResponse('1.2.0', {
    version: '1.4.0',
    apkUrl: 'https://cdn.turna.app/Turna-1.4.0.apk',
    notes: 'Actualización rápida.',
  });
  assert.ok(parsed);
  assert.equal(parsed.hasUpdate, true);
  assert.equal(parsed.apkUrl, 'https://cdn.turna.app/Turna-1.4.0.apk');

  const unsafe = parseServerVersionResponse('1.2.0', {
    version: '1.2.0',
    apkUrl: 'javascript:alert(1)',
  });
  assert.ok(unsafe);
  assert.equal(unsafe.hasUpdate, false);
  assert.equal(unsafe.apkUrl, '');
});
