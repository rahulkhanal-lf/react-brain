#!/usr/bin/env node
// Stop: before Claude finishes a turn in which it edited React/Next.js source, run the project's
// type check and unit tests once. On failure Claude keeps working (exit 2) instead of reporting done.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { blockWith, readHookInput, sessionFile } from './lib.mjs';

const input = await readHookInput();
const store = sessionFile(input.session_id);
if (!existsSync(store)) process.exit(0);

// Second stop in a row: Claude already saw the failures once; don't loop forever.
if (input.stop_hook_active) {
  rmSync(store, { force: true });
  process.exit(0);
}

let roots = [];
try {
  roots = JSON.parse(readFileSync(store, 'utf8'));
} catch {
  rmSync(store, { force: true });
  process.exit(0);
}

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const tail = (text, lines = 40) => text.trim().split('\n').slice(-lines).join('\n');
const failures = [];

for (const root of roots) {
  const pkgPath = path.join(root, 'package.json');
  if (!existsSync(pkgPath) || !existsSync(path.join(root, 'node_modules'))) continue; // not installed: nothing to run
  const scripts = JSON.parse(readFileSync(pkgPath, 'utf8')).scripts ?? {};
  const steps = [
    scripts.typecheck && { name: 'typecheck', args: ['run', 'typecheck'] },
    scripts.test && { name: 'tests', args: ['run', 'test', '--', '--run'] },
  ].filter(Boolean);
  for (const step of steps) {
    const result = spawnSync(npm, step.args, { cwd: root, encoding: 'utf8', timeout: 300_000 });
    if (result.status !== 0) {
      failures.push(`${path.basename(root)} → npm ${step.args.join(' ')} failed:\n${tail(`${result.stdout}\n${result.stderr}`)}`);
      break; // tests are noise while types are broken
    }
  }
}

rmSync(store, { force: true });
if (failures.length > 0) {
  blockWith(`Verification gate failed. Fix this before reporting done:\n\n${failures.join('\n\n')}`);
}
