import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseSpec } from '../scripts/lib.mjs';

const S = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts');
function project(guard = 'warn') {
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
    edit: (ev, f) => p.hook(ev, { tool_name: 'Edit', tool_input: { file_path: path.join(root, f) } }),
  };
  if (guard) p.ok('init', '--guard', guard);
  return p;
}
const req = (id, extra = '', n = 1) => `### ${id}: Título ${id}\n\nQUANDO algo ocorre, o sistema DEVE responder 200${extra}.\n\n` +
  Array.from({ length: n }, (_, i) => `#### ${id}.${i + 1}: Cenário ${i + 1}\n\n- QUANDO ocorre\n- ENTÃO responde 200${extra}\n`).join('\n');
const PURPOSE = '## Propósito\n\nAutenticar pessoas.\n\n';
const TASK = (id, n = '001', x = ' ') => `- [${x}] T${n} [${id}] Fazer\n  - Arquivos: src/a.js\n  - Verificar: npm test\n`;
function change(p, slug, delta, tasks, { track = 'quick', cap = 'auth' } = {}) {
  p.ok('new', slug, '--track', track);
  p.put(`sdd/changes/${slug}/${track === 'bugfix' ? 'bug' : 'proposal'}.md`, '# X\n\n## Problema\n\nY\n');
  p.put(`sdd/changes/${slug}/specs/${cap}/spec.md`, delta);
  if (tasks) p.put(`sdd/changes/${slug}/tasks.md`, tasks);
}
function deliver(p, slug) {
  p.ok('approve', slug, 'all');
  const f = `sdd/changes/${slug}/tasks.md`;
  p.put(f, p.get(f).replaceAll('- [ ]', '- [x]'));
}

test('ciclo completo na trilha quick até a spec viva', () => {
  const p = project();
  change(p, 'login', PURPOSE + '## ADDED\n\n' + req('AUTH-001', '', 2), TASK('AUTH-001'));
  p.fail(/Fase atual: "spec"/, 'archive', 'login');
  deliver(p, 'login');
  assert.match(p.ok('status', 'login'), /fase: verify/);
  p.fail(/AUTH-001\.1, AUTH-001\.2/, 'mark-verified', 'login');
  p.put('tests/login.test.js', '// AUTH-001.1\nfunction test_AUTH_001_2(){}\n');
  p.ok('mark-verified', 'login');
  assert.match(p.ok('archive', 'login', '--dry-run'), /AUTH-001/);
  assert.ok(p.has('sdd/changes/login'));
  p.ok('archive', 'login');
  assert.ok(!p.has('sdd/changes/login'));
  assert.match(p.get('sdd/specs/auth/spec.md'), /## Propósito\n\nAutenticar pessoas\.\n\n## Requisitos\n\n### AUTH-001/);
  assert.match(p.ok('validate'), /^0 erro/);
  assert.equal(p.ok('next-id', 'AUTH').trim(), 'AUTH-002');
});

test('trilha full exige gates em ordem e vence aprovações em cascata', () => {
  const p = project();
  change(p, 'login', PURPOSE + '## ADDED\n\n' + req('AUTH-001'), TASK('AUTH-001'), { track: 'full' });
  p.put('sdd/changes/login/design.md', '# D\n');
  p.fail(/separadamente/, 'approve', 'login', 'all');
  p.fail(/Aprove "spec"/, 'approve', 'login', 'design');
  for (const g of ['spec', 'design', 'tasks']) p.ok('approve', 'login', g);
  assert.match(p.ok('status', 'login'), /fase: implement[\s\S]*próxima: T001/);
  const f = 'sdd/changes/login/proposal.md';
  p.put(f, p.get(f) + '\nmais escopo\n');
  assert.equal((p.ok('status', 'login').match(/VENCIDO/g) ?? []).length, 3);
  p.ok('approve', 'login', 'spec');
  assert.match(p.ok('status', 'login'), /spec +aprovado\n +design +VENCIDO/);
});

test('MODIFIED, REMOVED e ADDED preservam o resto da spec viva', () => {
  const p = project();
  p.put('sdd/specs/auth/spec.md', `# Auth\n\n${PURPOSE}## Requisitos\n\n${req('AUTH-001')}\n${req('AUTH-002')}\n${req('AUTH-003')}\n## Notas\n\nManter isto.\n`);
  change(p, 'troca', `## ADDED\n\n${req('AUTH-004')}\n## MODIFIED\n\n${req('AUTH-001', ' em 1s')}\n## REMOVED\n\n### AUTH-002: Título\n\nMotivo: obsoleto.\n`,
    ['AUTH-001', 'AUTH-002', 'AUTH-004'].map((x, i) => TASK(x, `00${i + 1}`)).join(''));
  deliver(p, 'troca');
  p.ok('mark-verified', 'troca', '--accept-gaps', 'teste');
  p.ok('archive', 'troca');
  const s = p.get('sdd/specs/auth/spec.md');
  assert.deepEqual(parseSpec(s).reqs.map((r) => r.id), ['AUTH-001', 'AUTH-003', 'AUTH-004']);
  assert.match(s, /200 em 1s/);
  assert.match(s, /## Notas\n\nManter isto\./);
  assert.match(p.ok('validate'), /^0 erro/);
  assert.equal(p.ok('next-id', 'AUTH').trim(), 'AUTH-005');
});

test('conflito entre mudanças paralelas bloqueia o arquivamento', () => {
  const p = project();
  p.put('sdd/specs/auth/spec.md', `# Auth\n\n${PURPOSE}## Requisitos\n\n${req('AUTH-001')}`);
  for (const s of ['um', 'dois']) {
    change(p, s, `## MODIFIED\n\n${req('AUTH-001', ` via ${s}`)}`, TASK('AUTH-001'));
    deliver(p, s);
    p.ok('mark-verified', s, '--accept-gaps', 'teste');
  }
  assert.match(p.ok('validate', 'um'), /AVISO.*dois/);
  p.ok('archive', 'um');
  p.fail(/Conflito: AUTH-001/, 'archive', 'dois');
  assert.match(p.get('sdd/specs/auth/spec.md'), /via um/);
});

test('remover o último requisito remove a spec', () => {
  const p = project();
  p.put('sdd/specs/auth/spec.md', `# Auth\n\n${PURPOSE}## Requisitos\n\n${req('AUTH-001')}`);
  change(p, 'fim', '## REMOVED\n\n### AUTH-001: T\n\nMotivo: saiu.\n', TASK('AUTH-001'));
  deliver(p, 'fim');
  p.ok('mark-verified', 'fim');
  p.ok('archive', 'fim');
  assert.ok(!p.has('sdd/specs/auth/spec.md'));
  assert.equal(p.ok('next-id', 'AUTH').trim(), 'AUTH-002');
});

test('validação aponta os defeitos de spec e tarefas', () => {
  const p = project();
  change(p, 'ruim', '## ADDED\n\n### AUTH-001: A\n\nO sistema é rápido. [ESCLARECER: quanto?]\n\n### Sem id\n\n### AUTH-002: B\n\nO sistema DEVE x.\n\n#### AUTH-001.1: errado\n\n- QUANDO x\n\n## MODIFIED\n\n' + req('AUTH-009'),
    '- [ ] T001 sem requisito\n- [ ] T002 [AUTH-777] x (depende: T005)\n- [ ] solto\n');
  const { code, out } = p.run('validate', 'ruim');
  assert.equal(code, 1);
  for (const re of [/Propósito/, /falta a frase normativa/, /termo vago "rápido"/, /AUTH-001: nenhum cenário/, /Dúvida em aberto/, /Título fora do padrão/, /AUTH-001\.1 está dentro de AUTH-002/, /precisa de QUANDO e ENTÃO/, /AUTH-009 não existe/, /T001 não cita/, /AUTH-777, que não existe/, /depende de T005/, /Item fora do padrão/, /sem linha "- Verificar/, /AUTH-002 \(ADDED\) não tem nenhuma tarefa/]) assert.match(out, re);
  p.fail(/Não dá para aprovar/, 'approve', 'ruim', 'all');
});

test('templates intactos não podem ser aprovados', () => {
  const p = project();
  p.ok('new', 'cru', '--track', 'quick');
  p.fail(/Campo do template não preenchido/, 'approve', 'cru', 'spec');
});

test('bugfix sem delta cita requisito existente', () => {
  const p = project();
  p.put('sdd/specs/auth/spec.md', `# Auth\n\n${PURPOSE}## Requisitos\n\n${req('AUTH-001')}`);
  p.ok('new', 'bug', '--track', 'bugfix', '--no-delta');
  p.put('sdd/changes/bug/bug.md', '# Bug\n\ntexto\n');
  p.put('sdd/changes/bug/tasks.md', TASK('INFRA'));
  p.fail(/ao menos uma tarefa deve citar/, 'approve', 'bug', 'all');
  p.put('sdd/changes/bug/tasks.md', TASK('AUTH-001'));
  deliver(p, 'bug');
  p.fail(/AUTH-001\.1/, 'mark-verified', 'bug');
  p.put('src/a.spec.ts', 'it("AUTH-001.1 ok")');
  p.ok('mark-verified', 'bug');
  p.ok('archive', 'bug');
});

test('rastreio não confunde IDs parecidos nem conta arquivos que não são teste', () => {
  const p = project();
  p.put('sdd/specs/auth/spec.md', `# Auth\n\n${PURPOSE}## Requisitos\n\n${req('AUTH-001', '', 2)}`);
  p.put('tests/a.test.js', '// OAUTH-001.1 AUTH-001.10 AUTH-0012.1\n// AUTH-001.2\n');
  p.put('src/a.js', '// AUTH-001.1\n');
  assert.deepEqual(JSON.parse(p.ok('trace', '--json')).missing, ['AUTH-001.1']);
});

test('CRLF: aprovação sobrevive e o arquivo mantém o fim de linha', () => {
  const p = project();
  const crlf = (s) => s.replace(/\n/g, '\r\n');
  p.put('sdd/specs/auth/spec.md', crlf(`# Auth\n\n${PURPOSE}## Requisitos\n\n${req('AUTH-001')}`));
  change(p, 'x', '## MODIFIED\n\n' + req('AUTH-001', ' ok'), TASK('AUTH-001'));
  deliver(p, 'x');
  for (const f of ['tasks.md', 'specs/auth/spec.md']) p.put(`sdd/changes/x/${f}`, crlf(p.get(`sdd/changes/x/${f}`)));
  p.ok('mark-verified', 'x', '--accept-gaps', 'teste');
  p.ok('archive', 'x');
  const s = p.get('sdd/specs/auth/spec.md');
  assert.ok(s.includes('200 ok') && !/[^\r]\n/.test(s));
});

test('exemplos em blocos de código e comentários são ignorados', () => {
  const s = parseSpec('## ADDED\n<!--\n### AUTH-008: c\n-->\n```md\n### AUTH-009: x\n```\n' + req('AUTH-001'));
  assert.deepEqual(s.reqs.map((r) => [r.id, r.line]), [['AUTH-001', 8]]);
});

test('entradas inválidas dão mensagem clara', () => {
  const p = project();
  p.fail(/kebab-case/, 'new', '../fora');
  p.fail(/Trilha inválida/, 'new', 'x', '--track', 'gigante');
  p.fail(/Opção desconhecida/, 'status', '--foo');
  p.fail(/não existe/, 'status', 'nada');
  p.fail(/já tem/, 'init');
  p.fail(/Prefixo inválido/, 'next-id', 'auth');
  p.put('sdd/config.json', '{');
  p.fail(/JSON inválido/, 'status');
  const q = project(null);
  q.fail(/Projeto sem SDD/, 'status');
});

test('hooks: silêncio fora de projetos SDD', () => {
  const p = project(null);
  assert.equal(p.hook('session-start', {}), null);
  assert.equal(p.edit('guard', 'src/a.js'), null);
  assert.equal(p.edit('post-edit', 'README.md'), null);
});

test('hook guard: avisa uma vez, respeita modos e libera com plano aprovado', () => {
  const w = project('warn');
  assert.match(w.edit('guard', 'src/a.js').additionalContext, /src\/a\.js/);
  assert.equal(w.edit('guard', 'src/a.js'), null);
  const p = project('deny');
  assert.equal(p.edit('guard', 'src/a.js').permissionDecision, 'deny');
  for (const f of ['sdd/x.md', 'docs/a.md', '.github/workflows/ci.yml', 'tests/a.test.js']) assert.equal(p.edit('guard', f), null);
  change(p, 'login', PURPOSE + '## ADDED\n\n' + req('AUTH-001'), TASK('AUTH-001'));
  assert.equal(p.edit('guard', 'src/a.js').permissionDecision, 'deny');
  p.ok('approve', 'login', 'all');
  assert.equal(p.edit('guard', 'src/a.js'), null);
  assert.equal(project('ask').edit('guard', 'a.js').permissionDecision, 'ask');
  assert.equal(project('off').edit('guard', 'a.js'), null);
});

test('hooks: contexto inicial e validação só do arquivo editado', () => {
  const p = project();
  change(p, 'login', '## ADDED\n\n### AUTH-001: A\n\nSem norma. [ESCLARECER: x]\n');
  assert.match(p.hook('session-start', {}).additionalContext, /login: fase spec/);
  const c = p.edit('post-edit', 'sdd/changes/login/specs/auth/spec.md').additionalContext;
  assert.match(c, /falta a frase normativa/);
  assert.doesNotMatch(c, /Dúvida em aberto|tasks\.md/);
  assert.equal(p.edit('post-edit', 'sdd/changes/login/proposal.md'), null);
});

test('doc serve guias e respeita templates do projeto', () => {
  const p = project();
  assert.match(p.ok('doc', 'fluxo'), /Escolha da trilha/);
  assert.match(p.ok('doc', 'specs'), /EARS/);
  assert.match(p.ok('doc', 'design'), /Abordagem/);
  p.put('sdd/templates/design.md', '# Nosso modelo\n');
  assert.match(p.ok('doc', 'design'), /Nosso modelo/);
  p.fail(/desconhecido/, 'doc', '../x');
});

test('status aponta para tasks quando a spec rápida está pronta', () => {
  const p = project();
  change(p, 'login', PURPOSE + '## ADDED\n\n' + req('AUTH-001'));
  assert.match(p.ok('status', 'login'), /próximo: \/sdd:tasks login/);
});
