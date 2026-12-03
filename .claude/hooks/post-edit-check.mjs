#!/usr/bin/env node
// PostToolUse (Edit|Write|MultiEdit): after Claude edits a TS/TSX file inside a React or Next.js
// project's src/, run the architecture check and ESLint on it. Problems are fed back to Claude
// (exit 2) so it fixes them right away. Also records the project for the Stop hook.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ARCH_CHECK, blockWith, findReactProject, readHookInput, sessionFile } from './lib.mjs';

const input = await readHookInput();
const file = input.tool_input?.file_path ?? input.tool_response?.filePath;
if (!file || !/\.(ts|tsx|mts|cts)$/.test(file) || file.endsWith('.d.ts')) process.exit(0);

const project = findReactProject(path.dirname(path.resolve(file)));
if (!project) process.exit(0);
const srcDir = path.join(project.root, 'src');
const relToSrc = path.relative(srcDir, path.resolve(file));
if (relToSrc.startsWith('..') || path.isAbsolute(relToSrc)) process.exit(0); // not under src/

// Remember the project so the Stop hook can type-check and test it once at the end of the turn.
try {
  const store = sessionFile(input.session_id);
  const roots = new Set(existsSync(store) ? JSON.parse(readFileSync(store, 'utf8')) : []);
  roots.add(project.root);
  writeFileSync(store, JSON.stringify([...roots]));
} catch {
  // best effort
}

const problems = [];

// 1. Architecture: only report violations in the edited file, so old debt doesn't drown the signal.
if (existsSync(ARCH_CHECK)) {
  const arch = spawnSync(process.execPath, [ARCH_CHECK, srcDir], { encoding: 'utf8', timeout: 30_000 });
  const mine = (arch.stdout ?? '')
    .split('\n')
    .filter((line) => line.startsWith(`${relToSrc.split(path.sep).join('/')}:`));
  if (mine.length > 0) problems.push(`Architecture (react-architect skill):\n${mine.join('\n')}`);
}

// 2. ESLint on the edited file, when the project has it installed.
const eslintBin = path.join(project.root, 'node_modules', '.bin', 'eslint');
if (existsSync(eslintBin)) {
  const lint = spawnSync(eslintBin, ['--max-warnings=0', '--no-warn-ignored', file], {
    cwd: project.root,
    encoding: 'utf8',
    timeout: 60_000,
  });
  if (lint.status !== 0 && lint.status !== null) {
    problems.push(`ESLint:\n${(lint.stdout || lint.stderr).trim()}`);
  }
}

if (problems.length > 0) {
  blockWith(
    `${path.relative(project.root, file)} breaks project rules. Fix these before continuing ` +
      `(never disable a rule to silence it):\n\n${problems.join('\n\n')}`,
  );
}
