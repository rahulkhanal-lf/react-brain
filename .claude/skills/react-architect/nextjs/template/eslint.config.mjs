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
