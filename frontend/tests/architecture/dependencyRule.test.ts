import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const srcRoot = path.resolve(currentDir, '../../src');

function collectSourceFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      results.push(...collectSourceFiles(full));
    } else if (full.endsWith('.ts') || full.endsWith('.tsx')) {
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

function resolveRelativeTarget(fromFile: string, spec: string, allFiles: Set<string>): string | null {
  if (!spec.startsWith('.')) return null;
  const base = path.resolve(path.dirname(fromFile), spec);
  if (allFiles.has(base)) return base;
  for (const ext of ['.ts', '.tsx']) {
    if (allFiles.has(`${base}${ext}`)) return `${base}${ext}`;
  }
  return base;
}

describe('Frontend Clean Architecture Dependency Rule & ADP Enforcement', () => {
  const files = collectSourceFiles(srcRoot);
  const fileSet = new Set(files);

  it('domain layer has zero outward or external dependencies', () => {
    const violations: string[] = [];
    for (const file of files.filter((f) => layerOf(f) === 'domain')) {
      for (const spec of extractImports(file)) {
        const target = resolveRelativeTarget(file, spec, fileSet);
        if (!target) {
          violations.push(`${path.relative(srcRoot, file)} imports external package '${spec}'`);
        } else if (layerOf(target) !== 'domain') {
          violations.push(`${path.relative(srcRoot, file)} imports outer layer '${spec}'`);
        }
      }
    }
    assert.deepEqual(violations, []);
  });

  it('application layer depends only on domain and application (zero frameworks/adapters/infra/ui)', () => {
    const violations: string[] = [];
    for (const file of files.filter((f) => layerOf(f) === 'application')) {
      for (const spec of extractImports(file)) {
        const target = resolveRelativeTarget(file, spec, fileSet);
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
    assert.deepEqual(violations, []);
  });

  it('adapters layer does not depend on infrastructure, ui, or React', () => {
    const violations: string[] = [];
    for (const file of files.filter((f) => layerOf(f) === 'adapters')) {
      for (const spec of extractImports(file)) {
        if (spec === 'react' || spec.startsWith('react-') || spec.startsWith('@tanstack/')) {
          violations.push(`${path.relative(srcRoot, file)} imports UI package '${spec}'`);
        }
        const target = resolveRelativeTarget(file, spec, fileSet);
        if (target) {
          const targetLayer = layerOf(target);
          if (targetLayer === 'infrastructure' || targetLayer === 'ui' || targetLayer === 'container.ts') {
            violations.push(`${path.relative(srcRoot, file)} imports disallowed layer '${spec}'`);
          }
        }
      }
    }
    assert.deepEqual(violations, []);
  });

  it('ui layer depends only inward on domain/application/ui (never adapters, infrastructure, or container)', () => {
    const violations: string[] = [];
    for (const file of files.filter((f) => layerOf(f) === 'ui')) {
      for (const spec of extractImports(file)) {
        const target = resolveRelativeTarget(file, spec, fileSet);
        if (target) {
          const targetLayer = layerOf(target);
          if (
            targetLayer === 'adapters' ||
            targetLayer === 'infrastructure' ||
            targetLayer === 'container.ts'
          ) {
            violations.push(`${path.relative(srcRoot, file)} imports concrete layer '${spec}'`);
          }
        }
      }
    }
    assert.deepEqual(violations, []);
  });

  it('module dependency graph is strictly acyclic (ADP)', () => {
    const adj = new Map<string, string[]>();
    for (const file of files) {
      const deps: string[] = [];
      for (const spec of extractImports(file)) {
        const target = resolveRelativeTarget(file, spec, fileSet);
        if (target && fileSet.has(target)) {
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

    assert.deepEqual(cycles, []);
  });
});
