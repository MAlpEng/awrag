#!/usr/bin/env node
/**
 * generate-notice.mjs — erzeugt NOTICE aus den Lockfiles.
 *
 * Kein Raten: jede Zeile stammt aus `package-lock.json` (npm schreibt dort
 * `version` und `license` je Paket). Erzeugt fuer Root-App und Browser-Extension
 * je eine Liste der Laufzeit-Pakete; devDependencies bleiben draussen, weil sie
 * nicht mit ausgeliefert werden.
 *
 * Aufruf: node scripts/generate-notice.mjs
 * Schreibt NOTICE im Repo-Root. Nach Aenderungen an package.json erneut laufen
 * lassen.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..');

const TARGETS = [
  { label: 'awRAG application (Next.js app, root package)', dir: '.' },
  { label: 'awRAG browser extension (chrome-extension/)', dir: 'chrome-extension' },
];

/** Laufzeit-Pakete aus einem Lockfile (alles ohne `dev: true`). */
function runtimePackages(dir) {
  const lock = JSON.parse(readFileSync(join(repo, dir, 'package-lock.json'), 'utf8'));
  const pkgs = lock.packages ?? {};
  const out = [];
  for (const [key, meta] of Object.entries(pkgs)) {
    if (!key.startsWith('node_modules/') && !key.includes('/node_modules/')) continue;
    if (meta.dev === true) continue;
    if (meta.link === true) continue;
    const name = key.slice(key.lastIndexOf('node_modules/') + 'node_modules/'.length);
    out.push({
      name,
      version: meta.version ?? 'unknown',
      license: meta.license ?? 'not declared in lockfile',
    });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));
}

/** Direkte Abhaengigkeiten mit aufgeloester Version/Lizenz. */
function directPackages(dir, packages) {
  const pkg = JSON.parse(readFileSync(join(repo, dir, 'package.json'), 'utf8'));
  const byName = new Map();
  for (const p of packages) if (!byName.has(p.name)) byName.set(p.name, p);
  return Object.keys(pkg.dependencies ?? {})
    .sort()
    .map((name) => byName.get(name) ?? { name, version: 'not in lockfile', license: 'not declared in lockfile' });
}

function licenseSummary(packages) {
  const counts = new Map();
  for (const p of packages) counts.set(p.license, (counts.get(p.license) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

const lines = [];
lines.push('awRAG.io open-source distribution');
lines.push('===============================');
lines.push('');
lines.push('Copyright (c) 2026 Muhammed Alp.');
lines.push('');
lines.push('The code of this distribution is licensed under the GNU Affero General');
lines.push('Public License, version 3 only (AGPL-3.0-only). The full license text is');
lines.push('in LICENSE. The name and logo are not covered by that license, see');
lines.push('TRADEMARK.md.');
lines.push('');
lines.push('This NOTICE lists third-party software shipped with or required by this');
lines.push('distribution. Every entry below is generated from the npm lockfiles');
lines.push('(package-lock.json, field "license"), not written by hand. Package');
lines.push('names, versions and license identifiers are SPDX identifiers where the');
lines.push('package declares them. The full license texts of these packages are not');
lines.push('duplicated here; they come with the packages in node_modules/ and are');
lines.push('reproducible with `npm ci` followed by `npm run notice` in each package');
lines.push('directory. Nothing in this file changes the terms of those licenses.');
lines.push('');

for (const target of TARGETS) {
  const packages = runtimePackages(target.dir);
  const direct = directPackages(target.dir, packages);
  lines.push('---------------------------------------------------------------------------');
  lines.push(target.label);
  lines.push(`runtime packages: ${packages.length}`);
  lines.push('---------------------------------------------------------------------------');
  lines.push('');
  lines.push('Direct dependencies');
  lines.push('');
  lines.push('| Package | Version | License |');
  lines.push('|---|---|---|');
  for (const p of direct) lines.push(`| ${p.name} | ${p.version} | ${p.license} |`);
  lines.push('');
  lines.push('License distribution over all runtime packages');
  lines.push('');
  lines.push('| License | Packages |');
  lines.push('|---|---|');
  for (const [license, count] of licenseSummary(packages)) lines.push(`| ${license} | ${count} |`);
  lines.push('');
  lines.push('All runtime packages');
  lines.push('');
  for (const p of packages) lines.push(`${p.name}@${p.version} — ${p.license}`);
  lines.push('');
}

lines.push('---------------------------------------------------------------------------');
lines.push('Python sidecar (services/pdf_converter/requirements.txt)');
lines.push('---------------------------------------------------------------------------');
lines.push('');
lines.push('The PDF converter sidecar is installed with pip from requirements.txt, so');
lines.push('there is no lockfile to read licenses from. The packages it installs are:');
lines.push('');
lines.push('pymupdf4llm, fastapi, uvicorn[standard], python-multipart, PyMuPDF');
lines.push('');
lines.push('Their license terms are those published for the versions pip resolves.');
lines.push('PyMuPDF declares dual licensing on its PyPI project page: "Dual Licensed');
lines.push('- GNU AFFERO GPL 3.0 or Artifex Commercial License" (read 2026-12-22).');
lines.push('The other sidecar packages do not publish a license field in their PyPI');
lines.push('JSON metadata, so no identifier is asserted here; consult the installed');
lines.push('package metadata (`pip show <package>`, `License:` field) in your own');
lines.push('environment for the exact terms you received.');
lines.push('');
lines.push('---------------------------------------------------------------------------');
lines.push('');
lines.push(`Generated: ${new Date().toISOString().slice(0, 10)} by scripts/generate-notice.mjs`);
lines.push('');

writeFileSync(join(repo, 'NOTICE'), lines.join('\n'), 'utf8');
console.log(`NOTICE geschrieben: ${lines.length} Zeilen`);
