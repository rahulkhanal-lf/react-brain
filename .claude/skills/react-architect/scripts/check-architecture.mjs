#!/usr/bin/env node
// Enforces the react-architect layer rules on a src/ tree:
// role sub-folders per layer, alias-rooted imports only, inward layer dependencies,
// public-API-only cross-feature imports, no server-only code in client modules, and no code
// from the other platform (a React SPA has no Next.js files; a Next.js app has no React Router/Vite code).
// The platform is read from the nearest package.json ("next" dependency => nextjs, otherwise react).
// Usage: node check-architecture.mjs [srcDir=src] [--alias=@] [--platform=react|nextjs]
// Exit code 1 when violations are found.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const srcDir = path.resolve(args.find((a) => !a.startsWith('--')) ?? 'src');
const alias = (args.find((a) => a.startsWith('--alias='))?.split('=')[1] ?? '@').replace(/\/$/, '');

function detectPlatform() {
  const flag = args.find((a) => a.startsWith('--platform='))?.split('=')[1];
  if (flag === 'react' || flag === 'nextjs') return flag;
  for (let dir = path.dirname(srcDir); ; dir = path.dirname(dir)) {
    const pkgPath = path.join(dir, 'package.json');
    if (existsSync(pkgPath)) {
      const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
      const deps = { ...pkg.dependencies, ...pkg.devDependencies };
      return 'next' in deps ? 'nextjs' : 'react';
    }
    if (path.dirname(dir) === dir) return null;
  }
}
const platform = detectPlatform();
const NEXT_ONLY_IMPORT = [/^next($|\/)/, /^server-only$/, /^nuqs\/adapters\/next/, /^@next\//];
const SPA_ONLY_IMPORT = [/^react-router($|-dom|\/)/, /^nuqs\/adapters\/react-router/, /^@tanstack\/react-router/, /^vite($|\/)/];

const FRAMEWORK = [/^react($|\/)/, /^react-dom($|\/)/, /^next($|\/)/, /^@tanstack\//, /^nuqs($|\/)/, /^zustand($|\/)/, /^@reduxjs\//, /^react-redux$/];
const UI_ONLY = [/^react($|\/)/, /^react-dom($|\/)/];
const LAYERS = ['domain', 'application', 'infrastructure', 'presentation'];
const ROLE_HINT = {
  domain: 'entities|rules|events|value-objects',
  application: 'ports|use-cases',
  infrastructure: 'dtos|mappers|repositories|realtime',
  presentation: 'components|hooks|queries|search-params|stores|forms',
  testing: 'factories|fakes|handlers',
};

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (name === 'node_modules' || name.startsWith('.')) return [];
    if (statSync(full).isDirectory()) return walk(full);
    return /\.(ts|tsx|mts|cts)$/.test(name) && !name.endsWith('.d.ts') ? [full] : [];
  });
}

/** Classifies a file (relative to src) into { area, feature, layer, kind }. */
function classify(rel) {
  const parts = rel.split('/');
  if (parts[0] === 'features' && parts.length === 2) return { area: 'feature', feature: parts[1], layer: 'public' };
  if (parts[0] === 'features' && parts.length >= 3) {
    const feature = parts[1];
    const second = parts[2];
    if (LAYERS.includes(second)) return { area: 'feature', feature, layer: second };
    if (second === 'testing') return { area: 'feature', feature, layer: 'testing' };
    if (/^composition\.server(\.tsx?)?$/.test(second)) return { area: 'feature', feature, layer: 'composition-server' };
    if (/^composition(\.tsx?)?$/.test(second)) return { area: 'feature', feature, layer: 'composition' };
    if (/^index(\.tsx?)?$/.test(second)) return { area: 'feature', feature, layer: 'public' };
    if (/^server(\.tsx?)?$/.test(second)) return { area: 'feature', feature, layer: 'public-server' };
    return { area: 'feature', feature, layer: 'unknown' };
  }
  if (parts[0] === 'shared') return { area: 'shared', layer: parts.length > 2 ? parts[1] : 'root' };
  if (parts[0] === 'server') return { area: 'server' };
  if (parts[0] === 'app') return { area: 'app' };
  return { area: 'other' };
}

const IMPORT_RE =
  /(?:^|[\s;])(?:import|export)\s+(?:type\s+)?(?:[\w*{}\s,]+?\s+from\s+)?['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)|vi\.mock\(\s*['"]([^'"]+)['"]/g;

function importsOf(source) {
  const results = [];
  const lines = source.split('\n');
  let offset = 0;
  const lineStarts = lines.map((line) => {
    const start = offset;
    offset += line.length + 1;
    return start;
  });
  for (const match of source.matchAll(IMPORT_RE)) {
    const spec = match[1] ?? match[2] ?? match[3];
    if (!spec) continue;
    const index = match.index ?? 0;
    let line = lineStarts.findIndex((start, i) => index >= start && (lineStarts[i + 1] ?? Infinity) > index);
    results.push({ spec, line: line + 1 });
  }
  return results;
}

/** Returns a src-relative path for internal imports, or null for packages. */
function resolveInternal(spec, fromFile) {
  if (spec === alias || spec.startsWith(`${alias}/`)) return spec.slice(alias.length + 1);
  if (spec.startsWith('.')) return path.relative(srcDir, path.resolve(path.dirname(fromFile), spec)).split(path.sep).join('/');
  return null;
}

const isTestFile = (rel) => /\.(test|spec)\.tsx?$/.test(rel) || rel.split('/').includes('testing');

const violations = [];
const report = (file, line, rule, detail) => violations.push({ file, line, rule, detail });

for (const file of walk(srcDir)) {
  const rel = path.relative(srcDir, file).split(path.sep).join('/');
  const from = classify(rel);
  const source = readFileSync(file, 'utf8');
  const isServerOnlyFile = /^\s*import\s+['"]server-only['"]/m.test(source);
  const isClientFile = /^\s*['"]use client['"]/.test(source);
  const test = isTestFile(rel);

  // P. One project, one platform: nothing from the other track
  if (platform === 'react') {
    if (from.area === 'server' || ['composition-server', 'public-server'].includes(from.layer)) {
      report(rel, 1, 'platform-mismatch', 'Next.js-only file in a React (Vite) project; this project has no server code');
    }
    if (isClientFile) report(rel, 1, 'platform-mismatch', "'use client' is a Next.js directive; remove it in a React (Vite) project");
  }
  if (platform === 'nextjs' && /import\.meta\.env/.test(source)) {
    report(rel, 1, 'platform-mismatch', 'import.meta.env is Vite-only; use server/env.ts or shared/infrastructure/env/client-env.ts');
  }

  // 0. Layers are organized in role sub-folders: features/x/<layer>/<role>/file.ts
  const depth = rel.split('/').length;
  if (from.area === 'feature' && (LAYERS.includes(from.layer) || from.layer === 'testing') && depth === 4) {
    report(rel, 1, 'layer-subfolder', `put this file in a role folder, e.g. ${from.layer}/${ROLE_HINT[from.layer]}/`);
  }

  for (const { spec, line } of importsOf(source)) {
    // 0b. Every internal import is rooted at the alias, never relative
    if (spec.startsWith('.')) {
      const resolved = resolveInternal(spec, file);
      report(rel, line, 'relative-import', `use '${alias}/${resolved?.replace(/\.(tsx?)$/, '')}' instead of '${spec}'`);
    }

    if (platform === 'react' && NEXT_ONLY_IMPORT.some((re) => re.test(spec))) {
      report(rel, line, 'platform-mismatch', `${spec} is Next.js-only; this is a React (Vite) project`);
    }
    if (platform === 'nextjs' && SPA_ONLY_IMPORT.some((re) => re.test(spec))) {
      report(rel, line, 'platform-mismatch', `${spec} belongs to the React (Vite) track; use Next.js routing`);
    }

    const targetRel = resolveInternal(spec, file);
    const to = targetRel === null ? null : classify(targetRel);
    const isPackage = to === null;

    // 1. shared never depends on features
    if (from.area === 'shared' && !test && to?.area === 'feature') {
      report(rel, line, 'shared-imports-feature', `shared/ must not import features (${spec})`);
    }

    // Tests may use any feature's testing/ helpers (factories, fakes, MSW handlers).
    const testHelper = test && to?.area === 'feature' && to.layer === 'testing';

    // 2. Cross-feature imports only through the public API
    if (to?.area === 'feature' && from.feature !== to.feature && !testHelper) {
      const publicApi = to.layer === 'public' || to.layer === 'public-server' || targetRel === `features/${to.feature}`;
      if (!publicApi) report(rel, line, 'deep-feature-import', `import ${spec} via @/features/${to.feature} (public API) instead`);
      if (from.area === 'feature' && (from.layer === 'domain' || from.layer === 'application')) {
        report(rel, line, 'cross-feature-core', `${from.layer}/ must not depend on another feature; move shared concepts to shared/domain`);
      }
    }

    // 3. app/ and server/ use features only through their public API
    if ((from.area === 'app' || from.area === 'server') && to?.area === 'feature' && !testHelper) {
      const publicApi = to.layer === 'public' || to.layer === 'public-server' || targetRel === `features/${to.feature}`;
      if (!publicApi) report(rel, line, 'deep-feature-import', `import ${spec} via @/features/${to.feature} or @/features/${to.feature}/server`);
    }

    // 4. Server-only code never reaches client code
    const targetIsServer = to?.area === 'server' || to?.layer === 'composition-server' || to?.layer === 'public-server';
    const fromAllowsServer =
      test ||
      from.area === 'server' ||
      from.area === 'app' ||
      from.layer === 'composition-server' ||
      from.layer === 'public-server' ||
      (from.layer === 'infrastructure' && isServerOnlyFile);
    if (targetIsServer && !fromAllowsServer) {
      report(rel, line, 'server-leak', `${spec} is server-only; it cannot be imported from ${rel}`);
    }
    if (isClientFile && (targetIsServer || spec === 'server-only')) {
      report(rel, line, 'server-leak', `'use client' module imports server-only code (${spec})`);
    }

    if (from.area !== 'feature' || test) continue;
    const sameFeature = to?.area === 'feature' && to.feature === from.feature;

    // 5. Layer rules inside a feature
    switch (from.layer) {
      case 'domain':
        if (isPackage && FRAMEWORK.some((re) => re.test(spec))) report(rel, line, 'domain-framework', `domain/ must be framework-free (${spec})`);
        if (sameFeature && to.layer !== 'domain') report(rel, line, 'layer-direction', `domain/ must not import ${to.layer}/`);
        if (to && to.area === 'shared' && to.layer !== 'domain') report(rel, line, 'layer-direction', `domain/ may only use shared/domain (${spec})`);
        break;
      case 'application':
        if (isPackage && FRAMEWORK.some((re) => re.test(spec))) report(rel, line, 'application-framework', `application/ must be framework-free (${spec})`);
        if (sameFeature && !['domain', 'application'].includes(to.layer)) report(rel, line, 'layer-direction', `application/ must not import ${to.layer}/`);
        if (to && to.area === 'shared' && to.layer !== 'domain') report(rel, line, 'layer-direction', `application/ may only use shared/domain (${spec})`);
        break;
      case 'infrastructure':
        if (isPackage && UI_ONLY.some((re) => re.test(spec))) report(rel, line, 'infrastructure-ui', `infrastructure/ must not import React (${spec})`);
        if (sameFeature && ['presentation', 'composition', 'composition-server', 'public', 'public-server'].includes(to.layer)) {
          report(rel, line, 'layer-direction', `infrastructure/ must not import ${to.layer}`);
        }
        if (to && to.area === 'shared' && ['ui', 'hooks'].includes(to.layer)) report(rel, line, 'layer-direction', `infrastructure/ must not import shared/${to.layer}`);
        break;
      case 'presentation':
        if (to && to.layer === 'infrastructure') report(rel, line, 'presentation-infrastructure', `presentation/ must get adapters through composition.ts, not ${spec}`);
        if (sameFeature && ['composition-server', 'public', 'public-server'].includes(to.layer)) {
          report(rel, line, 'layer-direction', `presentation/ must not import ${to.layer} of its own feature`);
        }
        break;
      case 'unknown':
        report(rel, line, 'unknown-location', `files in features/${from.feature}/ belong in a layer folder`);
        break;
      default:
        break;
    }
  }
}

const unique = [...new Map(violations.map((v) => [`${v.file}:${v.line}:${v.rule}:${v.detail}`, v])).values()];
if (unique.length === 0) {
  console.log(`✓ architecture (${platform ?? 'unknown platform'}): no violations in ${path.relative(process.cwd(), srcDir) || '.'}`);
  process.exit(0);
}
for (const v of unique) console.log(`${v.file}:${v.line}  [${v.rule}] ${v.detail}`);
console.log(`\n✗ architecture: ${unique.length} violation(s)`);
process.exit(1);
