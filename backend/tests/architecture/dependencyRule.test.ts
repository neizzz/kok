import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const srcRoot = path.resolve(currentDir, '../../src');

function collectTsFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      results.push(...collectTsFiles(full));
    } else if (full.endsWith('.ts')) {
      results.push(full);
    }
  }
  return results;
}

function extractImports(filePath: string): string[] {
  const content = readFileSync(filePath, 'utf-8');
  const specs: string[] = [];
  const regex = /(?:import|export)\s+(?:type\s+)?[\s\S]*?\s+from\s+['"]([^'"]+)['"]/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(content)) !== null) {
    if (match[1]) specs.push(match[1]);
  }
  return specs;
}

function layerOf(filePath: string): string {
  const rel = path.relative(srcRoot, filePath).replaceAll('\\', '/');
  return rel.split('/')[0] ?? '';
}

function resolveRelativeTarget(fromFile: string, spec: string): string | null {
  if (!spec.startsWith('.')) return null;
  const withoutJs = spec.replace(/\.js$/, '.ts');
  return path.resolve(path.dirname(fromFile), withoutJs);
}

describe('Clean Architecture Dependency Rule & ADP Enforcement', () => {
  const files = collectTsFiles(srcRoot);

  it('domain layer has zero outward or framework dependencies', () => {
    const violations: string[] = [];
    for (const file of files.filter((f) => layerOf(f) === 'domain')) {
      for (const spec of extractImports(file)) {
        const target = resolveRelativeTarget(file, spec);
        if (!target) {
          violations.push(`${path.relative(srcRoot, file)} imports external package '${spec}'`);
        } else if (layerOf(target) !== 'domain') {
          violations.push(`${path.relative(srcRoot, file)} imports outer layer '${spec}'`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('application layer depends only on domain and application (no frameworks/adapters/infra)', () => {
    const violations: string[] = [];
    for (const file of files.filter((f) => layerOf(f) === 'application')) {
      for (const spec of extractImports(file)) {
        const target = resolveRelativeTarget(file, spec);
        if (!target) {
          violations.push(`${path.relative(srcRoot, file)} imports external package '${spec}'`);
        } else {
          const targetLayer = layerOf(target);
          if (targetLayer !== 'domain' && targetLayer !== 'application') {
            violations.push(`${path.relative(srcRoot, file)} imports outer layer '${spec}'`);
          }
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('adapters layer does not depend on infrastructure or mongodb', () => {
    const violations: string[] = [];
    for (const file of files.filter((f) => layerOf(f) === 'adapters')) {
      for (const spec of extractImports(file)) {
        if (spec === 'mongodb' || spec.startsWith('mongodb/')) {
          violations.push(`${path.relative(srcRoot, file)} imports '${spec}'`);
        }
        const target = resolveRelativeTarget(file, spec);
        if (target && layerOf(target) === 'infrastructure') {
          violations.push(`${path.relative(srcRoot, file)} imports infrastructure '${spec}'`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('module dependency graph is strictly acyclic (ADP)', () => {
    const adj = new Map<string, string[]>();
    for (const file of files) {
      const deps: string[] = [];
      for (const spec of extractImports(file)) {
        const target = resolveRelativeTarget(file, spec);
        if (target && files.includes(target)) {
          deps.push(target);
        }
      }
      adj.set(file, deps);
    }

    const visited = new Set<string>();
    const stack = new Set<string>();
    const cycles: string[] = [];

    function dfs(node: string, trail: string[]): void {
      visited.add(node);
      stack.add(node);
      for (const next of adj.get(node) ?? []) {
        if (stack.has(next)) {
          cycles.push([...trail, next].map((p) => path.relative(srcRoot, p)).join(' -> '));
        } else if (!visited.has(next)) {
          dfs(next, [...trail, next]);
        }
      }
      stack.delete(node);
    }

    for (const file of files) {
      if (!visited.has(file)) {
        dfs(file, [file]);
      }
    }

    expect(cycles).toEqual([]);
  });
});
