import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { copyCodex, mergeManifests, PUCES, verifyCodex, wrongBinaries, type Puce } from './puces.ts';

// Le vrai code des Macs installés : c'est lui qui lira le fichier et choisira l'archive.
const require = createRequire(import.meta.url);
const { MacUpdater } = require('electron-updater/out/MacUpdater') as { MacUpdater: { filterFilesForArch(files: unknown[], apple: boolean): { url: URL }[] } };
const { parseUpdateInfo, resolveFiles } = require('electron-updater/out/providers/Provider') as {
  parseUpdateInfo(text: string, name: string, url: URL): { version: string; path: string };
  resolveFiles(info: unknown, base: URL): { url: URL }[];
};

const manifest = (puce: Puce, version = '0.5.2') => `version: ${version}
files:
  - url: Bureau-${version}-${puce}.zip
    sha512: ${puce}zip+/$&==
    size: 384114599
  - url: Bureau-${version}-${puce}.dmg
    sha512: ${puce}dmg+/==
    size: 392017483
path: Bureau-${version}-${puce}.zip
sha512: ${puce}zip+/$&==
releaseDate: '2026-12-23T10:08:37.910Z'
`;

test('chaque Mac installé reçoit l’archive de sa puce', () => {
  const base = new URL('https://exemple.test/');
  const info = parseUpdateInfo(mergeManifests(manifest('x64'), manifest('arm64')), 'latest-mac.yml', base);
  const files = resolveFiles(info, base);
  const names = (apple: boolean) => MacUpdater.filterFilesForArch(files, apple).map((f) => f.url.pathname);
  assert.equal(info.version, '0.5.2');
  assert.equal(info.path, 'Bureau-0.5.2-x64.zip');
  assert.equal(files.length, 4);
  assert.deepEqual(names(false), ['/Bureau-0.5.2-x64.zip', '/Bureau-0.5.2-x64.dmg']);
  assert.deepEqual(names(true), ['/Bureau-0.5.2-arm64.zip', '/Bureau-0.5.2-arm64.dmg']);
});

test('deux versions différentes ou deux fois la même puce ne se réunissent pas', () => {
  assert.throws(() => mergeManifests(manifest('x64'), manifest('arm64', '0.5.3')), /différentes/);
  assert.throws(() => mergeManifests(manifest('x64'), manifest('x64')), /inattendu/);
});

test('Codex, son lanceur et son hôte d’outils sont exécutables sur les deux Mac', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bureau-codex-app-'));
  try {
    const wrapper = join(dir, 'lanceur.sh');
    writeFileSync(wrapper, '#!/bin/sh\n', { mode: 0o755 });
    for (const arch of PUCES) {
      const triple = arch === 'x64' ? 'x86_64-apple-darwin' : 'aarch64-apple-darwin';
      const source = join(dir, 'node_modules/@openai/codex-darwin-' + arch, 'vendor', triple);
      mkdirSync(join(source, 'bin'), { recursive: true });
      writeFileSync(join(source, 'codex-package.json'), '{}');
      for (const bin of ['codex', 'codex-code-mode-host']) writeFileSync(join(source, 'bin', bin), arch, { mode: 0o755 });
      const app = join(dir, arch);
      copyCodex(dir, app, arch, wrapper);
      verifyCodex(app);
      assert.equal(readFileSync(join(app, 'server/codex/bin/codex'), 'utf8'), arch);
      rmSync(join(app, 'server/codex/bin/codex-code-mode-host'));
      assert.throws(() => verifyCodex(app));
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('un programme de l’autre puce est repéré, un programme universel passe', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bureau-puces-'));
  const thin = (cpu: number) => {
    const b = Buffer.alloc(64);
    b.writeUInt32BE(0xcffaedfe, 0);
    b.writeUInt32LE(cpu, 4);
    return b;
  };
  const fat = Buffer.alloc(64);
  fat.writeUInt32BE(0xcafebabe, 0);
  fat.writeUInt32BE(2, 4);
  fat.writeUInt32BE(0x01000007, 8);
  fat.writeUInt32BE(0x0100000c, 28);
  writeFileSync(join(dir, 'intel'), thin(0x01000007));
  writeFileSync(join(dir, 'apple'), thin(0x0100000c));
  writeFileSync(join(dir, 'universel'), fat);
  writeFileSync(join(dir, 'texte'), 'x'.repeat(64));
  assert.deepEqual(wrongBinaries(dir, 'arm64'), [join(dir, 'intel')]);
  assert.deepEqual(wrongBinaries(dir, 'x64'), [join(dir, 'apple')]);
  rmSync(dir, { recursive: true });
});
