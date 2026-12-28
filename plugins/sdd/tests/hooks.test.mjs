import test from 'node:test';
import assert from 'node:assert/strict';
import { project, req, PURPOSE, TASK, LIVE, change, deliver } from './ajuda.mjs';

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

test('memória: arquivo entregue lembra os requisitos vivos ao ser editado', () => {
  const p = project('off');
  change(p, 'login', PURPOSE + '## ADDED\n\n' + req('AUTH-001'), TASK('AUTH-001'));
  deliver(p, 'login');
  assert.equal(p.edit('guard', 'src/a.js'), null);
  p.ok('mark-verified', 'login', '--accept-gaps', 't');
  p.ok('archive', 'login');
  assert.match(p.edit('guard', 'src/a.js').additionalContext, /AUTH-001 Título AUTH-001: QUANDO algo ocorre/);
  assert.equal(p.edit('guard', 'src/a.js'), null);
  // Na leitura vem primeiro, e a edição seguinte não repete.
  const outra = { session_id: 'outra' + p.root, tool_input: { file_path: p.root + '/src/a.js' } };
  assert.match(p.hook('read', outra).additionalContext, /AUTH-001[\s\S]*ANTES de editar/);
  assert.equal(p.hook('guard', outra), null);
  p.hook('session-start', { source: 'compact' });
  assert.match(p.edit('guard', 'src/a.js').additionalContext, /AUTH-001/);
  assert.equal(p.edit('guard', 'src/b.js'), null);
  p.put('test/b.test.js', '// AUTH-001.1');
  assert.match(p.edit('guard', 'test/b.test.js').additionalContext, /Não enfraqueça a prova/);
  assert.match(p.ok('why'), /src\/a\.js +AUTH-001 +\(NÃO EXISTE MAIS/);
  p.put('sdd/specs/auth/spec.md', p.get('sdd/specs/auth/spec.md') + '\n## Código\n\n- `lib/`: AUTH-001\n');
  assert.match(p.ok('validate'), /^0 erro/);
  assert.match(p.ok('why', 'lib/novo.js'), /AUTH-001/);
  change(p, 'troca', '## MODIFIED\n\n' + req('AUTH-001', ' ok'), TASK('AUTH-001'));
  assert.match(p.ok('why', 'src/a.js'), /em alteração: troca/);
  p.config({ memory: false });
  assert.equal(p.edit('guard', 'lib/z.js'), null);
});

test('memória acompanha a guarda sem repetir nem atrapalhar o bloqueio', () => {
  for (const [mode, has] of [['warn', true], ['ask', true], ['deny', false]]) {
    const p = project(mode);
    p.put('sdd/specs/auth/spec.md', LIVE('AUTH-001') + '\n## Código\n\n- src/a.js: AUTH-001\n');
    const r = p.edit('guard', 'src/a.js');
    assert.equal(/sustenta/.test(r.additionalContext ?? ''), has, mode);
    if (mode !== 'warn') assert.equal(r.permissionDecision, mode);
  }
});
