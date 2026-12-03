# Tooling: Husky, lint-staged, commitlint, ESLint, Prettier, CI (Next.js)

## package.json scripts (standardize these names)

```jsonc
{
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "typecheck": "next typegen && tsc --noEmit",
    "lint": "eslint . --max-warnings=0",
    "lint:fix": "eslint . --fix",
    "format": "prettier --write .",
    "format:check": "prettier --check .",
    "test": "vitest",
    "test:coverage": "vitest run --coverage",
    "test:e2e": "playwright test",
    "check": "npm run typecheck && npm run lint && npm run test -- --run",
    "prepare": "husky"
  }
}
```

Agents run `npm run check` before reporting done.

## Husky (v9) + lint-staged + commitlint

```bash
npm i -D husky lint-staged @commitlint/cli @commitlint/config-conventional
npx husky init          # creates .husky/pre-commit and adds "prepare": "husky"
```

`.husky/pre-commit`, fast and limited to staged files:

```sh
npx lint-staged
```

`.husky/commit-msg`:

```sh
npx --no -- commitlint --edit "$1"
```

`.husky/pre-push`, whole-project checks:

```sh
npm run typecheck && npm run test -- --run
```

`lint-staged.config.mjs`:

```js
export default {
  '*.{ts,tsx,js,mjs}': ['eslint --fix --max-warnings=0', 'prettier --write'],
  '*.{json,md,css,yml,yaml}': 'prettier --write',
};
```

`commitlint.config.mjs`:

```js
export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'scope-enum': [1, 'always', ['users', 'orders', 'auth', 'shared', 'bff', 'deps', 'ci']], // features + infrastructure
    'subject-case': [2, 'never', ['start-case', 'pascal-case', 'upper-case']],
  },
};
```

Commit format: `type(scope): subject`, for example `feat(users): allow admins to change roles`. Types: `feat`, `fix`, `refactor`, `perf`, `test`, `docs`, `build`, `ci`, `chore`, `revert`.

**Agent rules**

- Never `git commit --no-verify` or `HUSKY=0`. If a hook fails, fix the code.
- Don't run type checking in `pre-commit` (it's whole-project and slow). It belongs in `pre-push` and CI.
- When committing on the user's behalf, write a conventional commit message scoped to the feature.

## ESLint (flat config)

```js
// eslint.config.mjs
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import pluginQuery from '@tanstack/eslint-plugin-query';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import nextPlugin from '@next/eslint-plugin-next';

const FRAMEWORK = ['react', 'react-dom', 'react/*', 'next', 'next/*', '@tanstack/*', 'nuqs', 'nuqs/*'];

export default tseslint.config(
  { ignores: ['*.mjs', 'next.config.ts', 'vitest.config.ts', '.next', 'coverage', 'playwright-report', 'next-env.d.ts'] },
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  { languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } } },
  reactHooks.configs.flat.recommended,          // v7; older versions: reactHooks.configs['recommended-latest']
  pluginQuery.configs['flat/recommended'],
  jsxA11y.flatConfigs.recommended,
  nextPlugin.configs['core-web-vitals'],
  {
    rules: {
      '@typescript-eslint/consistent-type-definitions': 'off', // convention: interface for ports, type for data
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      '@typescript-eslint/no-misused-promises': ['error', { checksVoidReturn: { attributes: false } }],
      'no-restricted-syntax': [
        'error',
        { selector: 'TSEnumDeclaration', message: 'Use an `as const` array/object + union type.' },
        // \x2F is "/": esquery regexes cannot contain a literal slash.
        ...['ImportDeclaration', 'ExportNamedDeclaration', 'ExportAllDeclaration', 'ImportExpression'].map((node) => ({
          selector: `${node}[source.value=/^\\.\\.?\\x2F/]`,
          message: "Use '@/…' alias imports (e.g. @/features/users/domain/entities/user.entity), never relative paths.",
        })),
      ],
    },
  },

  // ---- Architecture boundaries (the skill's check-architecture.mjs covers cross-feature and server-only rules too)
  {
    files: ['src/features/*/domain/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [
        { group: FRAMEWORK, message: 'domain/ is framework-free.' },
        { group: ['**/application/**', '**/infrastructure/**', '**/presentation/**', '**/composition*'], message: 'domain/ is the innermost layer.' },
      ] }],
    },
  },
  {
    files: ['src/features/*/application/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [
        { group: FRAMEWORK, message: 'application/ is framework-free.' },
        { group: ['**/infrastructure/**', '**/presentation/**', '**/composition*'], message: 'application/ depends on ports, not adapters or UI.' },
      ] }],
    },
  },
  {
    files: ['src/features/*/infrastructure/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [
        { group: ['react', 'react-dom', 'react/*', '**/presentation/**'], message: 'infrastructure/ must not know about UI.' },
      ] }],
    },
  },
  {
    files: ['src/features/*/presentation/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [
        { group: ['**/infrastructure/**', '@/server/*', '**/composition.server'], message: 'presentation/ gets adapters through composition.ts.' },
      ] }],
    },
  },
  {
    files: ['src/app/**', 'src/shared/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [
        { group: ['@/features/*/*', '!@/features/*/server'], message: 'Import features through their public API (index.ts / server.ts).' },
      ] }],
    },
  },
  {
    files: ['**/*.test.{ts,tsx}', '**/testing/**'],
    rules: { 'no-restricted-imports': 'off', '@typescript-eslint/no-non-null-assertion': 'off' },
  },
);
```

Plugin flat-config names change between majors. If one fails to load, check that plugin's README for the installed version rather than deleting it.

## Prettier

```json
{ "singleQuote": true, "trailingComma": "all", "printWidth": 100, "plugins": ["prettier-plugin-tailwindcss"] }
```

## CI pipeline (GitHub Actions outline)

```yaml
jobs:
  verify:
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version-file: '.nvmrc', cache: 'npm' }
      - run: npm ci
      - run: npm run format:check
      - run: npm run typecheck
      - run: npm run lint
      - run: node .claude/skills/react-architect/scripts/check-architecture.mjs src
      - run: npm run test:coverage
      - run: npm run build
  e2e:
    needs: verify
    steps:
      - run: npx playwright install --with-deps chromium
      - run: npm run test:e2e
```

## Other project hygiene

- Pin Node with `.nvmrc` and `"engines"`. Commit the lockfile. Use `npm ci` in CI.
- `.env.example` lists every variable with a comment. Real `.env*` files are gitignored.
- Keep dependencies current with Renovate or Dependabot, grouped by ecosystem (`@tanstack/*`, `@radix-ui/*`).
- Run bundle analysis (`@next/bundle-analyzer`) before adding a large dependency.
