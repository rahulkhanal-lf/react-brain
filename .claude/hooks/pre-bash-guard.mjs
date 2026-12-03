#!/usr/bin/env node
// PreToolUse (Bash): refuse commands that skip git hooks (Husky) or quality gates.
import { blockWith, readHookInput } from './lib.mjs';

const input = await readHookInput();
const command = String(input.tool_input?.command ?? '');

const RULES = [
  { re: /--no-verify\b/, why: '`--no-verify` skips the Husky hooks' },
  { re: /\bgit\s+(?:-\S+\s+)*commit\b[^|;&]*\s-[a-zA-Z]*n[a-zA-Z]*\b/, why: '`git commit -n` skips the Husky hooks' },
  { re: /\bHUSKY=0\b/, why: '`HUSKY=0` disables the Husky hooks' },
  { re: /\bcore\.hooksPath\b/, why: 'changing `core.hooksPath` bypasses the Husky hooks' },
  { re: /\beslint\b[^|;&]*--no-eslintrc|\beslint\b[^|;&]*--no-config-lookup/, why: 'running ESLint without the project config' },
];

const hit = RULES.find((rule) => rule.re.test(command));
if (hit) {
  blockWith(
    `Blocked: ${hit.why}. Project rule: never bypass git hooks or quality gates. ` +
      'Run the failing check, fix the cause, and try again without the bypass.',
  );
}
