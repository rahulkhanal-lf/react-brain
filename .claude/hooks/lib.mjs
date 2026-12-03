// Shared helpers for the react-architect hooks. No dependencies beyond Node.
import { existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const HOOKS_DIR = path.dirname(fileURLToPath(import.meta.url));
export const ARCH_CHECK = path.resolve(HOOKS_DIR, '../skills/react-architect/scripts/check-architecture.mjs');

export async function readHookInput() {
  let raw = '';
  for await (const chunk of process.stdin) raw += chunk;
  try {
    return JSON.parse(raw || '{}');
  } catch {
    return {};
  }
}

/** Nearest directory at or above `start` that has a package.json depending on react. */
export function findReactProject(start) {
  for (let dir = start; ; dir = path.dirname(dir)) {
    const pkgPath = path.join(dir, 'package.json');
    if (existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
        const deps = { ...pkg.dependencies, ...pkg.devDependencies };
        if ('react' in deps) return { root: dir, pkg };
      } catch {
        return null;
      }
      return null;
    }
    if (path.dirname(dir) === dir) return null;
  }
}

/** File that remembers which projects were edited in this session, for the Stop hook. */
export const sessionFile = (sessionId) =>
  path.join(tmpdir(), `react-architect-${String(sessionId ?? 'unknown').replace(/[^\w-]/g, '')}.json`);

/** Feed a message back to Claude: exit code 2 + stderr. */
export function blockWith(message) {
  process.stderr.write(message.endsWith('\n') ? message : `${message}\n`);
  process.exit(2);
}
