import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { FILES, plugin, root } from '../scripts/build-plugin.mjs';

const json = file => JSON.parse(readFileSync(path.join(root, file), 'utf8'));

test('the plugin carries the current command and guide (npm run build:plugin)', () => {
  for (const file of FILES) assert.equal(readFileSync(path.join(plugin, file), 'utf8'), readFileSync(path.join(root, file), 'utf8'), file);
  const claude = json('plugins/fretflow/.claude-plugin/plugin.json'), codex = json('plugins/fretflow/.codex-plugin/plugin.json');
  for (const field of ['name', 'version', 'description']) assert.equal(claude[field], codex[field], field);
  for (const file of ['.claude-plugin/marketplace.json', '.agents/plugins/marketplace.json']) assert.equal(json(file).plugins[0].name, claude.name, file);
});

test('installed on its own, the command writes a song into the home folder and sends it to the site', () => {
  const folder = mkdtempSync(path.join(tmpdir(), 'fretflow plugin '));
  try {
    const installed = path.join(folder, 'cache'), home = path.join(folder, 'home');
    cpSync(plugin, installed, { recursive: true });
    const run = (...args) => spawnSync(process.execPath, [path.join(installed, 'cli/fretflow.mjs'), ...args], { cwd: folder, encoding: 'utf8', env: { ...process.env, FRETFLOW_HOME: home, FRETFLOW_SITE: 'https://site.test/' } });
    const made = run('new', 'A & B', '--capo', '2');
    assert.equal(made.status, 0, made.stderr);
    assert.ok(existsSync(path.join(home, 'songs/a-b.json')));
    assert.ok(!existsSync(path.join(installed, 'songs')));
    assert.match(run('list').stdout, /^a-b\namazing-grace {2}\(example\)/);
    assert.match(run('check', 'a-b').stdout, /^Playable: 4 bars/m);
    const sent = run('send', 'a-b', '--no-browser');
    assert.equal(sent.status, 0, sent.stderr);
    const address = new URL(/^https:\S+$/m.exec(sent.stdout)[0]), given = new URLSearchParams(address.hash.slice(1));
    assert.equal(address.origin + address.pathname + address.search, 'https://site.test/classroom');
    assert.equal(given.get('title'), 'A & B');
    assert.match(inflateRawSync(Buffer.from(given.get('song'), 'base64url')).toString(), /^\\title "A & B"[^]*\\capo 2\n[^]*3\.6/);
    assert.ok(readFileSync(path.join(home, '.fretflow/a-b.html'), 'utf8').includes(address.href));
    assert.match(run('open', 'a-b').stderr, /send a-b/);
  } finally { rmSync(folder, { recursive: true, force: true }); }
});
