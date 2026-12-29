import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Sem isto, um "node --test" chamado por um teste acha que é subteste e não roda nada.
delete process.env.NODE_TEST_CONTEXT;
const S = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts');
export function project(guard = 'warn', lang = null) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sdd com espaço '));
  const p = {
    root,
    put: (f, t) => { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), t); },
    get: (f) => fs.readFileSync(path.join(root, f), 'utf8'),
    has: (f) => fs.existsSync(path.join(root, f)),
    run: (...a) => { const r = spawnSync('node', [path.join(S, 'sdd.mjs'), ...a], { cwd: root, encoding: 'utf8' }); return { code: r.status, out: r.stdout + r.stderr }; },
    ok: (...a) => { const r = p.run(...a); assert.equal(r.code, 0, r.out); return r.out; },
    fail: (re, ...a) => { const r = p.run(...a); assert.equal(r.code, 1, r.out); assert.match(r.out, re); assert.doesNotMatch(r.out, /at .*\.mjs/); },
    hook: (ev, input) => {
      const r = spawnSync('node', [path.join(S, 'hook.mjs'), ev], { cwd: root, encoding: 'utf8', input: JSON.stringify({ cwd: root, session_id: path.basename(root), ...input }), env: { ...process.env, CLAUDE_PROJECT_DIR: root } });
      assert.equal(r.status, 0, r.stderr);
      return r.stdout ? JSON.parse(r.stdout).hookSpecificOutput : null;
    },
    config: (o) => p.put('sdd/config.json', JSON.stringify({ ...JSON.parse(p.get('sdd/config.json')), ...o })),
    // Executor de mentira: gera o JUnit com os resultados pedidos.
    prove: (slug, results, ...args) => {
      p.put('sdd/.cache/fake.cjs', `const fs=require('fs');const r=${JSON.stringify(results)};fs.writeFileSync('sdd/.cache/junit.xml','<testsuites>'+Object.entries(r).map(([n,s])=>'<testcase name="'+n+'">'+({fail:'<failure message="esperado 200"/>',skip:'<skipped/>',pass:''})[s]+'</testcase>').join('')+'</testsuites>');process.exit(Object.values(r).includes('fail')?1:0)`);
      p.config({ testCommand: 'node sdd/.cache/fake.cjs' });
      return p.ok('prove', slug, ...args);
    },
    edit: (ev, f) => p.hook(ev, { tool_name: 'Edit', tool_input: { file_path: path.join(root, f) } }),
  };
  if (guard) p.ok('init', '--guard', guard, ...(lang ? ['--lang', lang] : []));
  return p;
}
export const req = (id, extra = '', n = 1) => `### ${id}: Título ${id}\n\nQUANDO algo ocorre, o sistema DEVE responder 200${extra}.\n\n` +
  Array.from({ length: n }, (_, i) => `#### ${id}.${i + 1}: Cenário ${i + 1}\n\n- QUANDO ocorre\n- ENTÃO responde 200${extra}\n`).join('\n');
export const PURPOSE = '## Propósito\n\nAutenticar pessoas.\n\n';
export const TASK = (id, n = '001', x = ' ') => `- [${x}] T${n} [${id}] Fazer\n  - Arquivos: src/a.js\n  - Verificar: npm test\n`;
export function change(p, slug, delta, tasks, { track = 'quick', cap = 'auth' } = {}) {
  p.ok('new', slug, '--track', track);
  p.put(`sdd/changes/${slug}/${track === 'bugfix' ? 'bug' : 'proposal'}.md`, '# X\n\n## Problema\n\nY\n');
  p.put(`sdd/changes/${slug}/specs/${cap}/spec.md`, delta);
  if (tasks) p.put(`sdd/changes/${slug}/tasks.md`, tasks);
}
export function deliver(p, slug) {
  p.ok('approve', slug, 'all');
  const f = `sdd/changes/${slug}/tasks.md`;
  p.put(f, p.get(f).replaceAll('- [ ]', '- [x]'));
}

export const LIVE = (...ids) => `# Auth\n\n${PURPOSE}## Requisitos\n\n${ids.map((i) => req(i)).join('\n')}`;
